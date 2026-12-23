import fs from "node:fs";
import net from "node:net";
import yaml from "js-yaml";
import { env } from "../../config/env";

export type RouteDecision = "DIRECT" | "TUNNEL" | "BLACKHOLE";

export interface RouteVerdict {
  target: string;
  decision: RouteDecision;
  matched_rule: string;
  reason: string;
}

interface PolicyConfig {
  version: string;
  adblock_domains: string[];
  china_bypass_domains: string[];
  private_cidrs: string[];
  blocked_ports: number[];
  blocked_protocols: string[];
}

interface ParsedIpv4Cidr {
  cidr: string;
  networkInt: number;
  maskInt: number;
}

function ipv4ToUint32(ip: string): number | null {
  if (net.isIPv4(ip) === false) return null;
  const parts = ip.split(".").map(Number);
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function parseIpv4Cidr(cidr: string): ParsedIpv4Cidr | null {
  const [base, prefixStr] = cidr.split("/");
  const baseInt = ipv4ToUint32(base);
  const prefix = Number(prefixStr);
  if (baseInt === null || Number.isNaN(prefix) || prefix < 0 || prefix > 32) {
    return null;
  }
  const maskInt = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return { cidr, networkInt: (baseInt & maskInt) >>> 0, maskInt };
}

export class RutePintarEngine {
  readonly version: string;
  readonly adblockDomains: string[];
  readonly chinaBypassDomains: string[];
  readonly privateCidrs: string[];
  readonly parsedCidrs: ParsedIpv4Cidr[];
  readonly blockedPorts: Set<number>;
  readonly blockedProtocols: Set<string>;

  constructor(policyPath: string = env.rutePintarPolicyPath) {
    const raw = fs.readFileSync(policyPath, "utf-8");
    const data = JSON.parse(raw) as PolicyConfig;
    this.version = data.version;
    this.adblockDomains = [...data.adblock_domains];
    this.chinaBypassDomains = [...data.china_bypass_domains];
    this.privateCidrs = [...data.private_cidrs];
    this.parsedCidrs = this.privateCidrs
      .map(parseIpv4Cidr)
      .filter((item): item is ParsedIpv4Cidr => item !== null);
    this.blockedPorts = new Set(data.blocked_ports.map(Number));
    this.blockedProtocols = new Set(data.blocked_protocols.map((p) => String(p).toLowerCase()));
  }

  private extractHostAndPort(raw: string): { host: string; port: number | null } {
    const cleaned = raw.trim().toLowerCase();
    if (cleaned.includes("://")) {
      try {
        const parsed = new URL(cleaned);
        return {
          host: parsed.hostname.replace(/^\[|\]$/g, "") || cleaned,
          port: parsed.port ? Number(parsed.port) : null,
        };
      } catch {
        // fall through
      }
    }
    if (cleaned.includes(":") && !cleaned.startsWith("[")) {
      const lastColon = cleaned.lastIndexOf(":");
      const hostPart = cleaned.slice(0, lastColon).trim();
      const portPart = cleaned.slice(lastColon + 1).trim();
      if (/^\d+$/.test(portPart)) {
        return { host: hostPart, port: Number(portPart) };
      }
    }
    return { host: cleaned.split("/")[0].trim(), port: null };
  }

  private domainMatches(host: string, suffix: string): boolean {
    return host === suffix || host.endsWith(`.${suffix}`);
  }

  inspectTarget(rawTarget: string): RouteVerdict {
    const cleaned = rawTarget.trim().toLowerCase();
    if (!cleaned) {
      return {
        target: rawTarget,
        decision: "TUNNEL",
        matched_rule: "fallback:default",
        reason: "Masukkan domain, IP, atau nama layanan.",
      };
    }

    for (const proto of this.blockedProtocols) {
      if (cleaned.includes(proto) || cleaned.startsWith("magnet:")) {
        return {
          target: rawTarget,
          decision: "BLACKHOLE",
          matched_rule: `protocol:${proto}`,
          reason:
            "Protokol peer-to-peer/BitTorrent diblokir otomatis di level Xray untuk melindungi IP server.",
        };
      }
    }

    const { host, port } = this.extractHostAndPort(cleaned);
    if (port !== null && this.blockedPorts.has(port)) {
      return {
        target: rawTarget,
        decision: "BLACKHOLE",
        matched_rule: `port:${port}`,
        reason: `Port ${port} (SMTP) diblokir ke blackhole guna mencegah spam email dan suspend penyedia VPS.`,
      };
    }

    const ipType = net.isIP(host);
    if (ipType === 4) {
      const ipInt = ipv4ToUint32(host);
      if (ipInt !== null) {
        for (const parsed of this.parsedCidrs) {
          if (((ipInt & parsed.maskInt) >>> 0) === parsed.networkInt) {
            return {
              target: rawTarget,
              decision: "BLACKHOLE",
              matched_rule: `private:${parsed.cidr}`,
              reason:
                "Rentang IP lokal/privat diblokir keluar tunnel agar jaringan internal VPS tetap terisolasi.",
            };
          }
        }
      }
      return {
        target: rawTarget,
        decision: "TUNNEL",
        matched_rule: "geoip:overseas",
        reason:
          "Alamat IP publik non-China diarahkan melewati Entry Node terenkripsi (VLESS-Reality / Hysteria2).",
      };
    }

    if (ipType === 6) {
      if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
        return {
          target: rawTarget,
          decision: "BLACKHOLE",
          matched_rule: "private:ipv6",
          reason:
            "Rentang IP lokal/privat diblokir keluar tunnel agar jaringan internal VPS tetap terisolasi.",
        };
      }
      return {
        target: rawTarget,
        decision: "TUNNEL",
        matched_rule: "geoip:overseas",
        reason:
          "Alamat IP publik non-China diarahkan melewati Entry Node terenkripsi (VLESS-Reality / Hysteria2).",
      };
    }

    for (const suffix of this.adblockDomains) {
      if (this.domainMatches(host, suffix)) {
        return {
          target: rawTarget,
          decision: "BLACKHOLE",
          matched_rule: `adblock:${suffix}`,
          reason: "Domain pelacak dan iklan diblokir di sisi klien untuk menghemat kuota GB paketmu.",
        };
      }
    }

    for (const suffix of this.chinaBypassDomains) {
      if (this.domainMatches(host, suffix)) {
        return {
          target: rawTarget,
          decision: "DIRECT",
          matched_rule: `bypass-cn:${suffix}`,
          reason:
            "Layanan lokal China/kampus langsung keluar lewat ISP atau Wi-Fi kampus tanpa melewati VPN Indonesia.",
        };
      }
    }

    return {
      target: rawTarget,
      decision: "TUNNEL",
      matched_rule: "fallback:overseas-entry",
      reason:
        "Trafik global atau Indonesia diteruskan melalui Entry Node optimal agar aplikasi tetap lancar dan aman.",
    };
  }

  private parseVlessLinksForClash(rawLinks: string[]): Array<Record<string, unknown>> {
    const parsedNodes: Array<Record<string, unknown>> = [];
    rawLinks.forEach((uri, idx) => {
      if (!uri.startsWith("vless://")) return;
      let parsed: URL;
      try {
        parsed = new URL(uri);
      } catch {
        return;
      }
      const params = Object.fromEntries(parsed.searchParams.entries());
      const name = decodeURIComponent(parsed.hash.replace(/^#/, "")) || `AngryVPN-${idx + 1}`;
      const security = params.security || "";
      const netType = params.type || "tcp";

      const node: Record<string, unknown> = {
        name,
        type: "vless",
        server: parsed.hostname || "",
        port: Number(parsed.port || 443),
        uuid: parsed.username || "",
        tls: security === "tls" || security === "reality",
        udp: true,
        network: netType,
        servername: params.sni || parsed.hostname || "",
        "client-fingerprint": params.fp || "chrome",
      };
      if (params.flow) {
        node.flow = params.flow;
      }
      if (security === "reality") {
        node["reality-opts"] = {
          "public-key": params.pbk || "",
          "short-id": params.sid || "",
        };
      }
      if (netType === "ws") {
        node["ws-opts"] = {
          path: (params.path || "/").replace(/%2F/g, "/"),
          headers: { Host: params.host || parsed.hostname || "" },
        };
      }
      parsedNodes.push(node);
    });
    return parsedNodes;
  }

  renderClashYaml(params: {
    rawLinks: string[];
    serverHost: string;
    publicBaseUrl: string;
    token: string;
  }): string {
    let proxies = this.parseVlessLinksForClash(params.rawLinks);
    if (proxies.length === 0) {
      proxies = [
        {
          name: "AngryVPN-Placeholder",
          type: "vless",
          server: params.serverHost,
          port: 443,
          uuid: "00000000-0000-0000-0000-000000000000",
          tls: true,
          udp: true,
          network: "tcp",
        },
      ];
    }

    const proxyNames = proxies.map((p) => String(p.name));
    const nsPolicy: Record<string, string[]> = {
      [params.serverHost]: ["223.5.5.5", "119.29.29.29"],
    };
    for (const d of this.chinaBypassDomains) {
      nsPolicy[`+.${d}`] = ["223.5.5.5", "119.29.29.29"];
    }

    const fakeIpFilter = [
      "*.lan",
      "*.local",
      "localhost.ptlogin2.qq.com",
      params.serverHost,
      ...this.chinaBypassDomains.map((d) => `+.${d}`),
    ];

    const rules = [
      `DOMAIN,${params.serverHost},DIRECT`,
      ...this.privateCidrs.map((cidr) => `IP-CIDR,${cidr},DIRECT,no-resolve`),
      ...this.adblockDomains.map((d) => `DOMAIN-SUFFIX,${d},REJECT`),
      ...this.chinaBypassDomains.map((d) => `DOMAIN-SUFFIX,${d},DIRECT`),
      "GEOIP,LAN,DIRECT,no-resolve",
      "GEOIP,CN,DIRECT,no-resolve",
      "MATCH,AngryVPN-Auto",
    ];

    const cfg = {
      "mixed-port": 7890,
      "allow-lan": false,
      mode: "rule",
      "log-level": "warning",
      ipv6: false,
      "unified-delay": true,
      dns: {
        enable: true,
        ipv6: false,
        "enhanced-mode": "fake-ip",
        "fake-ip-range": "198.18.0.1/16",
        "fake-ip-filter": fakeIpFilter,
        "default-nameserver": ["223.5.5.5", "119.29.29.29"],
        nameserver: ["https://1.1.1.1/dns-query", "https://8.8.8.8/dns-query"],
        "nameserver-policy": nsPolicy,
      },
      proxies,
      "proxy-groups": [
        {
          name: "AngryVPN-Auto",
          type: "url-test",
          proxies: proxyNames,
          url: "http://www.gstatic.com/generate_204",
          interval: 300,
          tolerance: 60,
        },
      ],
      rules,
      "x-angryvpn-sub": `${params.publicBaseUrl.replace(/\/+$/, "")}/api/sub/${params.token}/clash.yaml`,
    };

    return yaml.dump(cfg, { sortKeys: false, noRefs: true, lineWidth: -1 });
  }

  renderV2rayNgRules(serverHost: string) {
    return [
      {
        remarks: "Loop Prevention AngryVPN",
        enabled: true,
        outboundTag: "direct",
        domain: [`full:${serverHost}`],
      },
      {
        remarks: "Bypass LAN Private IP",
        enabled: true,
        outboundTag: "direct",
        ip: ["geoip:private"],
      },
      {
        remarks: "Adblock Basic",
        enabled: true,
        outboundTag: "block",
        domain: this.adblockDomains.map((d) => `domain:${d}`),
      },
      {
        remarks: "Bypass China Apps Inline",
        enabled: true,
        outboundTag: "direct",
        domain: this.chinaBypassDomains.map((d) => `domain:${d}`),
      },
      {
        remarks: "Bypass China GeoSite",
        enabled: true,
        outboundTag: "direct",
        domain: ["geosite:cn"],
      },
      {
        remarks: "Bypass China GeoIP",
        enabled: true,
        outboundTag: "direct",
        ip: ["geoip:cn"],
      },
      {
        remarks: "Proxy Overseas Traffic",
        enabled: true,
        outboundTag: "proxy",
        port: "0-65535",
      },
    ];
  }

  renderShadowrocketConf(serverHost: string): string {
    const lines = [
      "[General]",
      "bypass-system = true",
      "skip-proxy = 192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12, localhost, *.local, captive.apple.com",
      "tun-excluded-routes = 10.0.0.0/8, 100.64.0.0/10, 127.0.0.0/8, 169.254.0.0/16, 172.16.0.0/12, 192.168.0.0/16",
      "ipv6 = false",
      "dns-server = 223.5.5.5, 119.29.29.29",
      "fallback-dns-server = 1.1.1.1, 8.8.8.8",
      "",
      "[Rule]",
      `DOMAIN,${serverHost},DIRECT`,
      ...this.privateCidrs.map((cidr) => `IP-CIDR,${cidr},DIRECT`),
      ...this.adblockDomains.map((d) => `DOMAIN-SUFFIX,${d},REJECT`),
      ...this.chinaBypassDomains.map((d) => `DOMAIN-SUFFIX,${d},DIRECT`),
      "GEOIP,CN,DIRECT",
      "FINAL,PROXY",
      "",
    ];
    return lines.join("\n");
  }

  renderSubBase64(rawLinks: string[]): string {
    const payload = rawLinks.join("\n").trim();
    if (!payload) return "";
    return Buffer.from(`${payload}\n`, "utf-8").toString("base64");
  }
}
