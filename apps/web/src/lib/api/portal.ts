import { apiFetch, apiFetchWithRefresh, saveSessionTokens } from "./client";
import type {
  AuthSessionResponse,
  OrderSummary,
  PortalStateResponse,
  SubscriptionSummary,
} from "./types";

export async function claimFreeTrial(payload: {
  display_name: string;
  handle: string;
  password: string;
  referral_code?: string;
}): Promise<AuthSessionResponse & { subscription: SubscriptionSummary }> {
  const res = await apiFetch<AuthSessionResponse & { subscription: SubscriptionSummary }>("/api/trials", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  saveSessionTokens(res);
  return res;
}

export async function createOrder(payload: {
  display_name: string;
  handle: string;
  password: string;
  tier: "basic" | "reguler";
  duration_months: 1 | 3 | 6 | 12;
  device_count: 1 | 2 | 3;
  payment_method: "qris_umkm" | "bank_transfer";
  referral_code?: string;
}): Promise<AuthSessionResponse & { order: OrderSummary }> {
  const res = await apiFetch<AuthSessionResponse & { order: OrderSummary }>("/api/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  saveSessionTokens(res);
  return res;
}

export function fetchPortalState(token: string): Promise<PortalStateResponse> {
  return apiFetchWithRefresh("/api/portal/me", token, {
    cache: "no-store",
  });
}

export function submitOrderProof(
  token: string,
  orderCode: string,
  paymentReference: string,
): Promise<OrderSummary> {
  return apiFetchWithRefresh(`/api/orders/${encodeURIComponent(orderCode)}/proof`, token, {
    method: "POST",
    body: JSON.stringify({ payment_reference: paymentReference }),
  });
}

export function createAddonOrder(
  token: string,
  paymentMethod: "qris_umkm" | "bank_transfer",
): Promise<OrderSummary> {
  return apiFetchWithRefresh("/api/orders/addon", token, {
    method: "POST",
    body: JSON.stringify({ payment_method: paymentMethod }),
  });
}

export async function activateReseller(token: string): Promise<{
  reseller_code: string;
  paid_referral_count: number;
  total_commission_idr: number;
  access_token?: string;
  refresh_token?: string;
  role?: string;
}> {
  const res = await apiFetchWithRefresh<{
    reseller_code: string;
    paid_referral_count: number;
    total_commission_idr: number;
    access_token?: string;
    refresh_token?: string;
    role?: string;
  }>("/api/portal/reseller/activate", token, {
    method: "POST",
  });
  if (res.access_token) {
    saveSessionTokens({ access_token: res.access_token, refresh_token: res.refresh_token });
  }
  return res;
}
