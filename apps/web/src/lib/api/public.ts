import { apiFetch } from "./client";
import type { CatalogResponse, NodesStatusResponse, RouteCheckResponse } from "./types";

export function fetchPlans(): Promise<CatalogResponse> {
  return apiFetch<CatalogResponse>("/api/plans");
}

export function fetchNodesStatus(): Promise<NodesStatusResponse> {
  return apiFetch<NodesStatusResponse>("/api/nodes/status", { cache: "no-store" });
}

export function inspectRouteTarget(target: string): Promise<RouteCheckResponse> {
  return apiFetch<RouteCheckResponse>(`/api/routing/check?target=${encodeURIComponent(target)}`);
}
