import { env } from "../config/env";

export class MarzbanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MarzbanError";
    Object.setPrototypeOf(this, MarzbanError.prototype);
  }
}

export interface MarzbanUserResult {
  username: string;
  status: string;
  dataLimit: number;
  usedTraffic: number;
  expire: number | null;
  subscriptionUrl: string | null;
  links: string[];
}

export interface MarzbanSystemStats {
  version: string;
  mem_total: number;
  mem_used: number;
  cpu_cores: number;
  cpu_usage: number;
  total_user: number;
  users_active: number;
  incoming_bandwidth: number;
  outgoing_bandwidth: number;
}

export interface MarzbanGatewayPort {
  healthCheck(): Promise<boolean>;
  getSystemStats(): Promise<MarzbanSystemStats | null>;
  provisionUser(params: {
    username: string;
    quotaGb: number;
    expiresAt: Date;
    dataLimitResetStrategy?: string;
  }): Promise<MarzbanUserResult>;
  modifyUser(params: {
    username: string;
    quotaGb: number;
    expiresAt: Date;
    status?: string;
    dataLimitResetStrategy?: string;
  }): Promise<MarzbanUserResult>;
  getUser(username: string): Promise<MarzbanUserResult>;
}

export class MarzbanGateway implements MarzbanGatewayPort {
  private readonly baseUrl: string;
  private readonly username: string;
  private readonly password: string;
  private readonly subBaseUrl: string;
  private token: string | null = null;

  constructor(opts?: {
    baseUrl?: string;
    username?: string;
    password?: string;
    subBaseUrl?: string;
  }) {
    this.baseUrl = (opts?.baseUrl || env.marzbanApiUrl).replace(/\/+$/, "");
    this.username = opts?.username || env.marzbanAdminUsername;
    this.password = opts?.password || env.marzbanAdminPassword;
    this.subBaseUrl = (opts?.subBaseUrl || env.marzbanSubBaseUrl).replace(/\/+$/, "");
  }

  private async getToken(forceRefresh = false): Promise<string> {
    if (this.token && !forceRefresh) return this.token;
    const body = new URLSearchParams({
      username: this.username,
      password: this.password,
    });
    const resp = await fetch(`${this.baseUrl}/api/admin/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(12_000),
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => "");
      throw new MarzbanError(`Marzban auth failed (${resp.status}): ${txt.slice(0, 200)}`);
    }
    const json = (await resp.json()) as { access_token?: string };
    if (!json.access_token) {
      throw new MarzbanError("Marzban auth response missing access_token");
    }
    this.token = json.access_token;
    return this.token;
  }

  private async request(method: string, reqPath: string, body?: unknown): Promise<Response> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const tok = await this.getToken(attempt === 1);
      const headers: Record<string, string> = {
        Authorization: `Bearer ${tok}`,
      };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }
      const resp = await fetch(`${this.baseUrl}${reqPath}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(12_000),
      });
      if (resp.status === 401 && attempt === 0) {
        this.token = null;
        continue;
      }
      return resp;
    }
    throw new MarzbanError("Exhausted Marzban auth retries");
  }

  private toUserResult(data: Record<string, unknown>): MarzbanUserResult {
    let subUrl = typeof data.subscription_url === "string" ? data.subscription_url : null;
    if (subUrl && subUrl.startsWith("/")) {
      subUrl = `${this.subBaseUrl}${subUrl}`;
    }
    const rawLinks = Array.isArray(data.links) ? data.links.map(String) : [];
    return {
      username: String(data.username),
      status: String(data.status || "active"),
      dataLimit: Number(data.data_limit || 0),
      usedTraffic: Number(data.used_traffic || 0),
      expire: data.expire !== null && data.expire !== undefined ? Number(data.expire) : null,
      subscriptionUrl: subUrl,
      links: rawLinks,
    };
  }

  async provisionUser(params: {
    username: string;
    quotaGb: number;
    expiresAt: Date;
    dataLimitResetStrategy?: string;
  }): Promise<MarzbanUserResult> {
    const payload = {
      username: params.username,
      proxies: { vless: { flow: "xtls-rprx-vision" } },
      inbounds: { vless: ["VLESS_REALITY_IN", "VLESS_WS_IN"] },
      data_limit: params.quotaGb * 1024 * 1024 * 1024,
      data_limit_reset_strategy: params.dataLimitResetStrategy || "month",
      expire: Math.floor(params.expiresAt.getTime() / 1000),
      status: "active",
    };

    let resp: Response;
    try {
      resp = await this.request("POST", "/api/user", payload);
    } catch (err) {
      throw new MarzbanError(`Marzban unreachable: ${(err as Error).message}`);
    }
    if (resp.status !== 200 && resp.status !== 201) {
      const txt = await resp.text().catch(() => "");
      throw new MarzbanError(`Marzban user creation failed (${resp.status}): ${txt.slice(0, 240)}`);
    }
    return this.toUserResult((await resp.json()) as Record<string, unknown>);
  }

  async modifyUser(params: {
    username: string;
    quotaGb: number;
    expiresAt: Date;
    status?: string;
    dataLimitResetStrategy?: string;
  }): Promise<MarzbanUserResult> {
    const payload = {
      data_limit: params.quotaGb * 1024 * 1024 * 1024,
      data_limit_reset_strategy: params.dataLimitResetStrategy || "month",
      expire: Math.floor(params.expiresAt.getTime() / 1000),
      status: params.status || "active",
    };

    let resp: Response;
    try {
      resp = await this.request("PUT", `/api/user/${encodeURIComponent(params.username)}`, payload);
    } catch (err) {
      throw new MarzbanError(`Marzban unreachable: ${(err as Error).message}`);
    }
    if (resp.status !== 200) {
      const txt = await resp.text().catch(() => "");
      throw new MarzbanError(`Marzban user update failed (${resp.status}): ${txt.slice(0, 240)}`);
    }
    return this.toUserResult((await resp.json()) as Record<string, unknown>);
  }

  async getUser(username: string): Promise<MarzbanUserResult> {
    let resp: Response;
    try {
      resp = await this.request("GET", `/api/user/${encodeURIComponent(username)}`);
    } catch (err) {
      throw new MarzbanError(`Marzban unreachable: ${(err as Error).message}`);
    }
    if (resp.status !== 200) {
      const txt = await resp.text().catch(() => "");
      throw new MarzbanError(`Marzban user lookup failed (${resp.status}): ${txt.slice(0, 240)}`);
    }
    return this.toUserResult((await resp.json()) as Record<string, unknown>);
  }

  async healthCheck(): Promise<boolean> {
    try {
      const resp = await this.request("GET", "/api/system");
      return resp.ok;
    } catch {
      return false;
    }
  }

  async getSystemStats(): Promise<MarzbanSystemStats | null> {
    try {
      const resp = await this.request("GET", "/api/system");
      if (!resp.ok) return null;
      const data = (await resp.json()) as Record<string, unknown>;
      return {
        version: String(data.version || "marzban"),
        mem_total: Number(data.mem_total || 0),
        mem_used: Number(data.mem_used || 0),
        cpu_cores: Number(data.cpu_cores || 1),
        cpu_usage: Number(data.cpu_usage || 0),
        total_user: Number(data.total_user || 0),
        users_active: Number(data.users_active || 0),
        incoming_bandwidth: Number(data.incoming_bandwidth || 0),
        outgoing_bandwidth: Number(data.outgoing_bandwidth || 0),
      };
    } catch {
      return null;
    }
  }
}
