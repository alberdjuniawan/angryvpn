"use client";

import { useState } from "react";
import { FeaturesBand } from "@/components/FeaturesBand";
import { Footer } from "@/components/Footer";
import { GuideAndFaq } from "@/components/GuideAndFaq";
import { HeroSection } from "@/components/HeroSection";
import { Navbar } from "@/components/Navbar";
import { PricingConfigurator } from "@/components/PricingConfigurator";
import { RutePintarLab } from "@/components/RutePintarLab";
import { OrderModal, TrialModal } from "@/components/TrialAndOrderModals";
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
