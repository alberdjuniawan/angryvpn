"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "motion/react";
import { useCanHover, usePrefersReducedMotion } from "@/hooks/useMotion";

export const ORGANIC_EASE = [0.22, 1, 0.36, 1] as const;

export function MaskedLine({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const [revealed, setRevealed] = useState(false);

  return (
    <span
      className={`block ${revealed || reduced ? "overflow-visible" : "overflow-hidden"} pb-[0.12em] -mb-[0.12em] ${className}`}
    >
      <motion.span
        className="block origin-left"
        initial={reduced ? false : { y: "105%", opacity: 0 }}
        animate={{ y: "0%", opacity: 1 }}
        transition={{ duration: 0.6, delay, ease: ORGANIC_EASE }}
        onAnimationComplete={() => setRevealed(true)}
      >
        {children}
      </motion.span>
    </span>
  );
}

export function WaveText({
  text,
  className = "",
  accentColor = "#0037f5",
  lift = "lg",
}: {
  text: string;
  className?: string;
  accentColor?: string;
  lift?: "lg" | "sm";
}) {
  const reduced = usePrefersReducedMotion();
  const canHover = useCanHover();

  if (reduced || !canHover || text.length > 68) {
    return <span className={className}>{text}</span>;
  }

  const words = text.split(" ");
  return (
    <span
      aria-label={text}
      data-lift={lift}
      style={{ "--wave-accent": accentColor } as CSSProperties}
      className={`wave-phrase inline ${className}`}
    >
      {words.map((word, wIdx) => (
        <span key={`${word}-${wIdx}`}>
          <span className="inline-block whitespace-nowrap">
            {Array.from(word).map((char, cIdx) => (
              <span key={cIdx} aria-hidden="true" className="wave-char">
                {char}
              </span>
            ))}
          </span>
          {wIdx < words.length - 1 ? " " : null}
        </span>
      ))}
    </span>
  );
}
