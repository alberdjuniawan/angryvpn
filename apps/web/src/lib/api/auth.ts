import { apiFetch, clearSessionTokens, REFRESH_STORAGE_KEY, saveSessionTokens } from "./client";
import type { AuthSessionResponse } from "./types";

export async function loginPortal(handle: string, password: string): Promise<AuthSessionResponse> {
  const res = await apiFetch<AuthSessionResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ handle, password }),
  });
  saveSessionTokens(res);
  return res;
}

export async function logoutPortal(): Promise<void> {
  const rt = typeof window !== "undefined" ? localStorage.getItem(REFRESH_STORAGE_KEY) : null;
  try {
    await apiFetch("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify(rt ? { refresh_token: rt } : {}),
    });
  } catch {
    // clear local session regardless
  } finally {
    clearSessionTokens();
  }
}
