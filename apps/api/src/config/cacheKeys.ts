export const CACHE_KEYS = {
  plans: "angryvpn:plans:v1",
  nodesStatus: "angryvpn:nodes:status:v1",
  platformConfig: "angryvpn:platform:config:v1",
  routeCheck: (target: string) => `angryvpn:route:${target.toLowerCase()}`,
} as const;
