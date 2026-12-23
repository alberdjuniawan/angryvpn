"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { WaveText } from "@/components/shared/MotionPrimitives";

interface PlatformGuide {
  id: "android" | "ios" | "desktop";
  label: string;
  appTitle: string;
  downloadLabel: string;
  downloadUrl: string;
  steps: string[];
}

const GUIDES: PlatformGuide[] = [
  {
    id: "android",
    label: "Android",
    appTitle: "Android Client (Hiddify / v2rayNG)",
    downloadLabel: "Download Android App",
    downloadUrl: "https://github.com/hiddify/hiddify-app/releases/latest",
    steps: [
      "Install the official release package (.apk) on your Android device.",
      "Sign in to the AngryVPN Account Portal and scan your QR code or paste your profile link.",
      "Pick the closest region and flip the connection toggle to browse privately.",
    ],
  },
  {
    id: "ios",
    label: "iPhone & iPad",
    appTitle: "Shadowrocket on the App Store",
    downloadLabel: "Open Shadowrocket on App Store",
    downloadUrl: "https://apps.apple.com/us/app/shadowrocket/id932747118",
    steps: [
      "Download Shadowrocket directly from the App Store on your iPhone or iPad.",
      "Open the AngryVPN Account Portal, copy your subscription link and smart route config, then paste into Config.",
      "Set routing mode to Config so automatic traffic splitting stays active.",
    ],
  },
  {
    id: "desktop",
    label: "Windows & Mac",
    appTitle: "Desktop Client for Windows & macOS",
    downloadLabel: "Download Desktop Client",
    downloadUrl: "https://github.com/clash-verge-rev/clash-verge-rev/releases/latest",
    steps: [
      "Download and install the desktop release for Windows (.exe) or macOS (.dmg).",
      "Paste your primary subscription link from the AngryVPN Account Portal to load all server nodes.",
      "Enable System Proxy or TUN mode to protect browser and desktop app traffic together.",
    ],
  },
];

const FAQS = [
  {
    q: "Are local or mobile banking apps slowed down when the VPN is on?",
    a: "No. Automatic split routing keeps domestic services and mobile banking apps on your direct network connection so verification and speed remain native.",
  },
  {
    q: "What happens if I renew before my current plan expires?",
    a: "Your remaining days stay intact. Any renewed duration stacks directly onto your active expiration date.",
  },
  {
    q: "Is it safe to share my subscription link with other people?",
    a: "Treat your profile URL and QR code like an account password, as every active device counts toward your monthly bandwidth and device limit.",
  },
  {
    q: "Which payment methods are supported?",
    a: "All orders settle in Indonesian Rupiah (IDR) via QRIS or local bank transfer (BCA / Mandiri), confirmed directly in the Account Portal.",
  },
];

export function GuideAndFaq() {
  const [activeTab, setActiveTab] = useState<PlatformGuide["id"]>("android");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const currentGuide = GUIDES.find((g) => g.id === activeTab) ?? GUIDES[0];

  return (
    <section id="panduan" className="relative flex flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="section-container grid items-stretch gap-8 lg:grid-cols-2">
        <div className="flex flex-col">
          <h2 className="fluid-h2 font-bold text-[#0f172a]">
            <WaveText text="Client apps for your devices." accentColor="#0037f5" />
          </h2>

          <div className="cloud-panel mt-6 flex flex-1 flex-col justify-between p-6 sm:p-8">
            <div>
              <div
                role="tablist"
                aria-label="Choose device platform"
                className="flex flex-wrap gap-2.5 border-b border-[#e2e8f0] pb-4"
              >
                {GUIDES.map((g) => {
                  const selected = g.id === activeTab;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(g.id)}
                      className={`min-h-11 rounded-md border px-5 py-2 text-sm font-semibold transition-colors ${
                        selected
                          ? "border-[#0037f5] bg-[#0037f5] text-white"
                          : "border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0037f5] hover:text-[#0f172a]"
                      }`}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>

              <div role="tabpanel" className="mt-6 space-y-5">
                <h3 className="text-lg font-bold text-[#0f172a] sm:text-xl">
                  <WaveText text={currentGuide.appTitle} lift="sm" />
                </h3>
                <ol className="space-y-4 text-sm leading-relaxed text-[#334155] sm:text-base">
                  {currentGuide.steps.map((step, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="tabular-mono mt-0.5 font-semibold text-[#0037f5]">
                        0{i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="pt-6">
              <a
                href={currentGuide.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-l2r btn-l2r-sky inline-flex min-h-12 items-center gap-2 rounded-lg px-6 text-sm font-semibold sm:text-base"
              >
                <span>{currentGuide.downloadLabel}</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        <div className="flex flex-col">
          <h2 className="fluid-h2 font-bold text-[#0f172a]">
            <WaveText text="Frequently asked questions." accentColor="#0037f5" />
          </h2>

          <div className="cloud-panel mt-6 flex-1 divide-y divide-[#e2e8f0] p-6 sm:p-8">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex min-h-12 w-full items-center justify-between gap-4 py-4 text-left text-base font-semibold text-[#0f172a] hover:text-[#0037f5] sm:py-5"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[#0037f5] transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-4 text-sm leading-relaxed text-[#475569] sm:text-base">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
