"use client";

import { useState } from "react";
import { FeaturesBand } from "@/components/landing/FeaturesBand";
import { GuideAndFaq } from "@/components/landing/GuideAndFaq";
import { HeroSection } from "@/components/landing/HeroSection";
import { PricingConfigurator } from "@/components/landing/PricingConfigurator";
import { RutePintarLab } from "@/components/landing/RutePintarLab";
import { OrderModal, TrialModal } from "@/components/landing/TrialAndOrderModals";
import { Footer } from "@/components/shared/Footer";
import { Navbar } from "@/components/shared/Navbar";
import type { PlanOption } from "@/lib/api";

export default function HomePage() {
  const [trialOpen, setTrialOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<PlanOption | null>(null);

  return (
    <>
      <Navbar onOpenTrial={() => setTrialOpen(true)} />
      <main id="main-content" className="flex-1">
        <HeroSection onOpenTrial={() => setTrialOpen(true)} />
        <FeaturesBand />
        <RutePintarLab />
        <PricingConfigurator
          onSelectOrder={(plan) => setSelectedPlan(plan)}
          onOpenTrial={() => setTrialOpen(true)}
        />
        <div className="border-t border-[#e2e8f0] bg-white/82 md:flex md:min-h-[calc(100dvh-4.1rem)] md:flex-col md:justify-between">
          <GuideAndFaq />
          <Footer />
        </div>
      </main>

      {trialOpen && <TrialModal onClose={() => setTrialOpen(false)} />}
      {selectedPlan && (
        <OrderModal plan={selectedPlan} onClose={() => setSelectedPlan(null)} />
      )}
    </>
  );
}
