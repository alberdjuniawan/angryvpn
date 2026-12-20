"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Menu, User, X } from "lucide-react";
import { useActiveSection } from "@/hooks/useMotion";
import { GuardianBrandMark } from "./GuardianLogo";
import { ORGANIC_EASE } from "./MotionPrimitives";

const NAV_LINKS = [
  { id: "fitur", href: "/#fitur", label: "Architecture" },
  { id: "koneksi", href: "/#koneksi", label: "Gateways" },
  { id: "paket", href: "/#paket", label: "Plans" },
  { id: "panduan", href: "/#panduan", label: "Setup" },
];

const SECTION_IDS = ["top", "fitur", "koneksi", "paket", "panduan"];

export function Navbar({ onOpenTrial }: { onOpenTrial?: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const activeId = useActiveSection(SECTION_IDS);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-[#e2e8f0] bg-white/95 text-[#0f172a] backdrop-blur-sm">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#0037f5] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <nav
        aria-label="Main navigation"
        className="section-container flex items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8"
      >
        <Link
          href="/"
          aria-label="AngryVPN Home"
          className="inline-flex min-h-10 items-center gap-2.5 rounded-md px-1 py-1 transition-opacity hover:opacity-90"
        >
          <GuardianBrandMark className="h-9 w-9" />
          <span className="text-xl font-extrabold tracking-tight text-[#0f172a]">
            Angry<span className="text-[#0037f5]">VPN</span>
          </span>
        </Link>

        <ul className="hidden items-center gap-1.5 md:flex">
          {NAV_LINKS.map((link) => {
            const isActive = activeId === link.id;
            return (
              <li key={link.id}>
                <Link
                  href={link.href}
                  aria-current={isActive ? "location" : undefined}
                  className={`inline-flex min-h-10 items-center rounded-md px-4 py-1.5 text-sm font-medium transition-colors sm:text-base ${
                    isActive
                      ? "bg-[#eef2ff] font-semibold text-[#0037f5]"
                      : "text-[#334155] hover:bg-[#f1f5f9] hover:text-[#0f172a]"
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2.5">
          <Link
            href="/portal"
            className="btn-l2r btn-l2r-subtle hidden min-h-10 items-center gap-1.5 rounded-md px-4 text-sm font-semibold sm:inline-flex"
          >
            <User className="h-4 w-4" aria-hidden="true" />
            <span>Portal</span>
          </Link>

          {onOpenTrial ? (
            <button
              type="button"
              onClick={onOpenTrial}
              className="btn-l2r btn-l2r-crimson hidden min-h-10 items-center rounded-md px-4.5 text-sm font-bold sm:inline-flex"
            >
              Try 1 GB Free
            </button>
          ) : (
            <Link
              href="/#paket"
              className="btn-l2r btn-l2r-crimson hidden min-h-10 items-center rounded-md px-4.5 text-sm font-bold sm:inline-flex"
            >
              See Plans
            </Link>
          )}

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#0f172a] md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="mobile-nav-panel"
            initial={{ opacity: 0.95, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.1, ease: ORGANIC_EASE }}
            className="border-t border-[#e2e8f0] bg-white px-4 py-3 md:hidden"
          >
            <ul className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <li key={link.id}>
                  <Link
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-11 items-center rounded-md px-3 text-base font-medium text-[#0f172a] hover:bg-[#f1f5f9]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/portal"
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-11 items-center rounded-md px-3 text-base font-semibold text-[#0037f5] hover:bg-[#eef2ff]"
                >
                  Account Portal
                </Link>
              </li>
              {onOpenTrial && (
                <li className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenTrial();
                    }}
                    className="btn-l2r btn-l2r-crimson inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-bold"
                  >
                    Start 1 GB Free Trial
                  </button>
                </li>
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
