"use client";

import { useState } from "react";
import { EyeOff, Route, ShieldBan } from "lucide-react";
import { WaveText } from "@/components/shared/MotionPrimitives";

interface RuleSpec {
  id: string;
  label: string;
  title: string;
  summary: string;
  icon: typeof EyeOff;
  badgeText: string;
  badgeCls: string;
  rows: { category: string; behavior: string; tag: string; tagCls: string }[];
}

const TAG_BRAND_TUNNEL = "border-[#bfdbfe] bg-[#eef2ff] text-[#0037f5]";
const TAG_BRAND_LOCAL = "border-[#cbd5e1] bg-white text-[#0f172a]";
const TAG_BRAND_DROP = "border-[#0f172a] bg-[#0f172a] text-white";
const TAG_BRAND_MUTED = "border-[#cbd5e1] bg-[#f1f5f9] text-[#334155]";

const RULES: RuleSpec[] = [
  {
    id: "split",
    label: "Split routing",
    title: "Domestic apps stay direct",
    summary:
      "Domestic services bypass the VPN server directly over your local connection so OTP verification and bank transfers stay at native latency.",
    icon: Route,
    badgeText: "Split Policy",
    badgeCls: TAG_BRAND_TUNNEL,
    rows: [
      {
        category: "Global & Streaming Apps",
        behavior: "Google, Zoom, YouTube, Netflix, Instagram",
        tag: "Encrypted Tunnel",
        tagCls: TAG_BRAND_TUNNEL,
      },
      {
        category: "Domestic Services",
        behavior: "Mobile banking, local wallets, regional portals",
        tag: "Direct Local",
        tagCls: TAG_BRAND_LOCAL,
      },
      {
        category: "Ad & Tracking Hosts",
        behavior: "Analytics SDKs, third-party ad beacons",
        tag: "Auto Blocked",
        tagCls: TAG_BRAND_DROP,
      },
    ],
  },
  {
    id: "nolog",
    label: "No-log handling",
    title: "No traffic logs on disk",
    summary:
      "Connections pass through server memory without storing visited hostnames, DNS lookup histories, or session source IP logs.",
    icon: EyeOff,
    badgeText: "RAM Only",
    badgeCls: TAG_BRAND_LOCAL,
    rows: [
      {
        category: "Browsing History",
        behavior: "Never written to gateway storage",
        tag: "Not Stored",
        tagCls: TAG_BRAND_TUNNEL,
      },
      {
        category: "DNS Resolution",
        behavior: "Resolved inside the encrypted tunnel channel",
        tag: "Tunnel DNS",
        tagCls: TAG_BRAND_LOCAL,
      },
      {
        category: "Billing Account Data",
        behavior: "Tracks only remaining GB quota & plan expiry date",
        tag: "Minimal State",
        tagCls: TAG_BRAND_MUTED,
      },
    ],
  },
  {
    id: "shield",
    label: "Ad blocking",
    title: "Ad networks filtered at DNS",
    summary:
      "Known advertising scripts, telemetry hosts, and malicious redirect domains are stopped before your browser fetches them.",
    icon: ShieldBan,
    badgeText: "DNS Filter",
    badgeCls: TAG_BRAND_DROP,
    rows: [
      {
        category: "Ad Script Domains",
        behavior: "doubleclick.net, googlesyndication.com",
        tag: "Auto Blocked",
        tagCls: TAG_BRAND_DROP,
      },
      {
        category: "App Telemetry Hosts",
        behavior: "app-measurement.com, google-analytics.com",
        tag: "Auto Blocked",
        tagCls: TAG_BRAND_DROP,
      },
      {
        category: "Standard Websites",
        behavior: "Regular web articles, video calls, downloads",
        tag: "Pass Through",
        tagCls: TAG_BRAND_LOCAL,
      },
    ],
  },
];

export function FeaturesBand() {
  const [activeId, setActiveId] = useState<string>("split");
  const current = RULES.find((r) => r.id === activeId) ?? RULES[0];

  return (
    <section
      id="fitur"
      className="desktop-page-section relative border-t border-[#e2e8f0] bg-white/75 px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="section-container grid items-center gap-8 lg:grid-cols-[0.46fr_0.54fr] lg:gap-12">
        <div>
          <h2 className="fluid-h2 font-bold text-[#0f172a]">
            <WaveText text="How AngryVPN routes your traffic." accentColor="#0037f5" />
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#475569] sm:text-lg">
            Select a rule to inspect what passes through the VPN tunnel, what goes direct, and what gets dropped.
          </p>

          <div className="cloud-panel mt-7 divide-y divide-[#e2e8f0] overflow-hidden">
            {RULES.map((rule) => {
              const Icon = rule.icon;
              const selected = rule.id === activeId;
              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => setActiveId(rule.id)}
                  aria-pressed={selected}
                  className={`flex w-full items-center gap-4 border-l-4 px-5 py-5 text-left transition-colors ${
                    selected
                      ? "border-l-[#0037f5] bg-[#eef2ff]/70"
                      : "border-l-transparent bg-white hover:bg-[#f8fafc]"
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 ${selected ? "text-[#0037f5]" : "text-[#64748b]"}`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#475569] sm:text-sm">{rule.label}</p>
                    <h3 className="mt-0.5 text-base font-bold text-[#0f172a] sm:text-lg">{rule.title}</h3>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="cloud-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-6 py-5 sm:px-8">
            <div>
              <p className="text-xs font-semibold text-[#475569] sm:text-sm">{current.label}</p>
              <h3 className="mt-0.5 text-xl font-bold text-[#0f172a] sm:text-2xl">
                <WaveText text={current.title} lift="sm" />
              </h3>
            </div>
            <span className={`rounded-[4px] border px-3 py-1 text-xs font-bold sm:text-sm ${current.badgeCls}`}>
              {current.badgeText}
            </span>
          </div>

          <div className="p-6 sm:p-8">
            <p className="text-base leading-relaxed text-[#334155]">{current.summary}</p>

            <div className="mt-6 divide-y divide-[#e2e8f0] rounded-lg border border-[#e2e8f0] bg-[#f8fafc]">
              {current.rows.map((row) => (
                <div
                  key={row.category}
                  className="flex flex-col justify-between gap-2.5 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-base font-bold text-[#0f172a]">{row.category}</p>
                    <p className="mt-0.5 text-sm text-[#475569]">{row.behavior}</p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 self-start rounded-[4px] border px-3 py-1 text-xs font-bold sm:self-center sm:text-sm ${row.tagCls}`}
                  >
                    {row.tag}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
