import Link from "next/link";
import type { FormEvent } from "react";

interface PortalAuthCardProps {
  handle: string;
  password: string;
  submitting: boolean;
  onHandleChange: (val: string) => void;
  onPasswordChange: (val: string) => void;
  onSubmit: (e: FormEvent) => void;
}

export function PortalAuthCard({
  handle,
  password,
  submitting,
  onHandleChange,
  onPasswordChange,
  onSubmit,
}: PortalAuthCardProps) {
  return (
    <div className="mt-8 grid gap-6 md:grid-cols-2">
      <form onSubmit={onSubmit} className="cloud-panel space-y-4 p-6">
        <h2 className="text-xl font-bold text-[#0f172a]">Sign in to Account Portal</h2>
        <p className="text-sm text-[#475569]">
          Use the WhatsApp number or email and password registered during your Free Trial or plan order.
        </p>

        <div>
          <label htmlFor="login-handle" className="block text-xs font-bold text-[#0f172a]">
            WhatsApp Number or Email
          </label>
          <input
            id="login-handle"
            type="text"
            required
            value={handle}
            onChange={(e) => onHandleChange(e.target.value)}
            placeholder="081234567890"
            className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a] placeholder:text-[#475569]"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="block text-xs font-bold text-[#0f172a]">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            required
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-l2r btn-l2r-crimson inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
        >
          {submitting ? "Checking..." : "Sign In"}
        </button>
      </form>

      <div className="cloud-panel flex flex-col justify-between p-6">
        <div>
          <h2 className="text-xl font-bold text-[#0f172a]">New to AngryVPN?</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Start with a free 7-day 1 GB trial or order a monthly plan from the home page.
          </p>
        </div>
        <Link
          href="/#paket"
          className="btn-l2r btn-l2r-sky mt-6 inline-flex min-h-11 items-center justify-center rounded-md px-5 text-sm font-semibold"
        >
          View Plans or Claim 1 GB Trial
        </Link>
      </div>
    </div>
  );
}
