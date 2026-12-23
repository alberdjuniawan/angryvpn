"use client";

import { motion } from "motion/react";
import { ShieldCheck } from "lucide-react";
import { GuardianHeroEmblem } from "@/components/shared/GuardianLogo";
import { MaskedLine, ORGANIC_EASE, WaveText } from "@/components/shared/MotionPrimitives";

export function HeroSection({ onOpenTrial }: { onOpenTrial: () => void }) {
  return (
    <section
      id="top"
      className="desktop-page-section relative overflow-visible px-4 py-10 sm:px-6 sm:py-12 lg:px-8"
    >
      <div className="section-container grid items-center gap-8 overflow-visible md:grid-cols-[1.15fr_0.85fr] xl:gap-14">
        <div className="max-w-3xl">
          <h1 className="fluid-h1 font-extrabold text-[#0f172a]">
            <MaskedLine delay={0.04}>
              <WaveText text="Private VPN that leaves local apps fast." accentColor="#0037f5" />
            </MaskedLine>
          </h1>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16, ease: ORGANIC_EASE }}
            className="mt-6 space-y-6"
          >
            <p className="max-w-[58ch] text-lg leading-relaxed text-[#1e293b] sm:text-xl">
              AngryVPN routes international apps through regional servers while domestic banking stays on your local line and ad trackers get filtered at DNS.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenTrial}
                className="btn-l2r btn-l2r-crimson inline-flex min-h-13 items-center rounded-lg px-7 text-base font-bold"
              >
                Start 1 GB Free Trial
              </button>

              <a
                href="#paket"
                className="btn-l2r btn-l2r-subtle inline-flex min-h-13 items-center rounded-lg px-6 text-base font-semibold"
              >
                View Pricing
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-7 gap-y-2.5 pt-2 text-xs font-semibold text-[#334155] sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#0037f5]" aria-hidden="true" />
                Zero Activity Logs
              </span>
              <span className="font-mono text-[#0f172a]">VLESS + XTLS</span>
              <span>4 Regional Gateways</span>
              <span>QRIS &amp; Bank Transfer</span>
            </div>
          </motion.div>
        </div>

        <div className="relative flex flex-col items-center overflow-visible py-2">
          <GuardianHeroEmblem />
        </div>
      </div>
    </section>
  );
}
