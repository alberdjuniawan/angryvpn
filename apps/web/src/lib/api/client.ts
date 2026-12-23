import type { AuthSessionResponse } from "./types";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"
).replace(/\/$/, "");

export const ACCESS_STORAGE_KEY = "angryvpn_token";
export const REFRESH_STORAGE_KEY = "angryvpn_refresh_token";

export function saveSessionTokens(session: { access_token: string; refresh_token?: string }) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCESS_STORAGE_KEY, session.access_token);
  if (session.refresh_token) {
    localStorage.setItem(REFRESH_STORAGE_KEY, session.refresh_token);
  }
}

export function clearSessionTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_STORAGE_KEY);
  localStorage.removeItem(REFRESH_STORAGE_KEY);
}

export class HttpStatusError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let parsed: Record<string, unknown> | unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const detail =
      parsed && typeof parsed === "object" && "detail" in parsed
        ? String((parsed as { detail: unknown }).detail)
        : `Request failed (${res.status})`;
    throw new HttpStatusError(res.status, detail);
  }
  return parsed as T;
}

export async function refreshAuthSession(): Promise<AuthSessionResponse | null> {
  if (typeof window === "undefined") return null;
  const rt = localStorage.getItem(REFRESH_STORAGE_KEY);
  if (!rt) return null;
  try {
    const rotated = await apiFetch<AuthSessionResponse>("/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token: rt }),
    });
    saveSessionTokens(rotated);
    return rotated;
  } catch {
    clearSessionTokens();
    return null;
  }
}

export async function apiFetchWithRefresh<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  try {
    return await apiFetch<T>(path, {
      ...init,
      headers: {
        ...(init?.headers ?? {}),
        Authorization: `Bearer ${token}`,
      },
    });
  } catch (err) {
    if (err instanceof HttpStatusError && err.status === 401) {
      const refreshed = await refreshAuthSession();
      if (refreshed?.access_token) {
        return apiFetch<T>(path, {
          ...init,
          headers: {
            ...(init?.headers ?? {}),
            Authorization: `Bearer ${refreshed.access_token}`,
          },
        });
      }
    }
    throw err;
  }
}
