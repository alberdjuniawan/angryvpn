import type { FormEvent } from "react";

interface AdminAuthGateProps {
  adminKeyInput: string;
  adminHandleInput: string;
  adminPasswordInput: string;
  loading: boolean;
  onKeyChange: (val: string) => void;
  onHandleChange: (val: string) => void;
  onPasswordChange: (val: string) => void;
  onSubmitKey: (e: FormEvent) => void;
  onSubmitJwt: (e: FormEvent) => void;
}

export function AdminAuthGate({
  adminKeyInput,
  adminHandleInput,
  adminPasswordInput,
  loading,
  onKeyChange,
  onHandleChange,
  onPasswordChange,
  onSubmitKey,
  onSubmitJwt,
}: AdminAuthGateProps) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <form onSubmit={onSubmitKey} className="cloud-panel space-y-4 p-6 sm:p-7">
        <h2 className="text-lg font-bold text-[#0f172a]">Operator Key Access</h2>
        <p className="text-sm text-[#475569]">
          Enter <code className="font-mono text-[#0037f5]">ANGRYVPN_ADMIN_API_KEY</code> from environment config.
        </p>
        <div>
          <label htmlFor="admin-key-input" className="block text-xs font-bold text-[#0f172a]">
            Operator X-Admin-Key
          </label>
          <input
            id="admin-key-input"
            type="password"
            required
            value={adminKeyInput}
            onChange={(e) => onKeyChange(e.target.value)}
            placeholder="Enter ANGRYVPN_ADMIN_API_KEY"
            className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 font-mono text-sm text-[#0f172a] placeholder:text-[#475569]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="btn-l2r btn-l2r-crimson inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
        >
          Unlock with Operator Key
        </button>
      </form>

      <form onSubmit={onSubmitJwt} className="cloud-panel space-y-4 p-6 sm:p-7">
        <h2 className="text-lg font-bold text-[#0f172a]">RBAC Admin Account Sign In</h2>
        <p className="text-sm text-[#475569]">
          Sign in with any account carrying RBAC role <strong className="font-mono text-[#0037f5]">ADMIN</strong>.
        </p>
        <div>
          <label htmlFor="admin-handle" className="block text-xs font-bold text-[#0f172a]">
            WhatsApp / Email
          </label>
          <input
            id="admin-handle"
            type="text"
            required
            value={adminHandleInput}
            onChange={(e) => onHandleChange(e.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
          />
        </div>
        <div>
          <label htmlFor="admin-pass" className="block text-xs font-bold text-[#0f172a]">
            Password
          </label>
          <input
            id="admin-pass"
            type="password"
            required
            value={adminPasswordInput}
            onChange={(e) => onPasswordChange(e.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="btn-l2r btn-l2r-sky inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
        >
          Sign In with RBAC Role
        </button>
      </form>
    </div>
  );
}
