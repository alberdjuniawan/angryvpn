import Link from "next/link";
import { GuardianBrandMark } from "./GuardianLogo";

export function Footer() {
  return (
    <footer className="relative border-t border-[#e2e8f0] bg-white px-4 py-10 text-[#0f172a] sm:px-6 lg:px-8">
      <div className="section-container flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <GuardianBrandMark className="mt-0.5 h-8 w-8 shrink-0" />
          <div>
            <p className="text-xl font-extrabold tracking-tight text-[#0f172a]">
              Angry<span className="text-[#0037f5]">VPN</span>
            </p>
            <p className="mt-1 max-w-md text-sm leading-relaxed text-[#475569]">
              Private VPN service with automatic route splitting and IDR payments via QRIS or local bank transfer.
            </p>
          </div>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-6 text-sm font-medium text-[#334155]">
          <Link href="/#fitur" className="hover:text-[#0037f5]">
            Architecture
          </Link>
          <Link href="/#koneksi" className="hover:text-[#0037f5]">
            Gateways
          </Link>
          <Link href="/#paket" className="hover:text-[#0037f5]">
            Plans
          </Link>
          <Link href="/#panduan" className="hover:text-[#0037f5]">
            Setup
          </Link>
          <Link href="/portal" className="font-semibold text-[#0037f5] hover:underline">
            Account Portal
          </Link>
        </nav>
      </div>
    </footer>
  );
}
