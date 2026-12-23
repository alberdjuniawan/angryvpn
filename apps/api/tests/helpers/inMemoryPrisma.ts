import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { seedDefaultData } from "../../src/db/seed";
import type {
  MarzbanGatewayPort,
  MarzbanSystemStats,
  MarzbanUserResult,
} from "../../src/integrations/marzban.client";

export class StubMarzbanGateway implements MarzbanGatewayPort {
  readonly users = new Map<string, MarzbanUserResult>();

  async healthCheck(): Promise<boolean> {
    return true;
  }

  async getSystemStats(): Promise<MarzbanSystemStats> {
    return {
      version: "0.8.4-stub",
      mem_total: 4 * 1024 ** 3,
      mem_used: 128 * 1024 ** 2,
      cpu_cores: 2,
      cpu_usage: 4.5,
      total_user: this.users.size,
      users_active: Array.from(this.users.values()).filter((u) => u.status === "active").length,
      incoming_bandwidth: 500_000_000,
      outgoing_bandwidth: 750_000_000,
    };
  }

  async provisionUser(params: {
    username: string;
    quotaGb: number;
    expiresAt: Date;
    dataLimitResetStrategy?: string;
  }): Promise<MarzbanUserResult> {
    const res: MarzbanUserResult = {
      username: params.username,
      status: "active",
      dataLimit: params.quotaGb * 1024 ** 3,
      usedTraffic: 0,
      expire: Math.floor(params.expiresAt.getTime() / 1000),
      subscriptionUrl: `http://localhost:8000/sub/${params.username}`,
      links: [
        `vless://11111111-2222-3333-4444-555555555555@la-cmin2.example.com:443?security=reality&type=tcp&flow=xtls-rprx-vision&sni=learn.microsoft.com&fp=chrome&pbk=fTvWf1X1LGx3JxSN-YA8-tiJU7y1wmfJ_ZRFMGhsdFk&sid=a1b2c3d4#${params.username}`,
      ],
    };
    this.users.set(params.username, res);
    return res;
  }

  async modifyUser(params: {
    username: string;
    quotaGb: number;
    expiresAt: Date;
    status?: string;
  }): Promise<MarzbanUserResult> {
    const existing = this.users.get(params.username);
    if (!existing) throw new Error(`Missing user ${params.username}`);
    const updated: MarzbanUserResult = {
      ...existing,
      status: params.status || "active",
      dataLimit: params.quotaGb * 1024 ** 3,
      expire: Math.floor(params.expiresAt.getTime() / 1000),
    };
    this.users.set(params.username, updated);
    return updated;
  }

  async getUser(username: string): Promise<MarzbanUserResult> {
    const user = this.users.get(username);
    if (!user) throw new Error(`Missing user ${username}`);
    return user;
  }
}

type RecordRow = Record<string, any>;

function matchesWhere(row: RecordRow, where?: RecordRow): boolean {
  if (!where) return true;
  return Object.entries(where).every(([k, cond]) => {
    if (cond === undefined) return true;
    const val = row[k];
    if (cond !== null && typeof cond === "object" && "in" in cond && Array.isArray(cond.in)) {
      return cond.in.includes(val);
    }
    return val === cond;
  });
}

function applySort(rows: RecordRow[], orderBy?: RecordRow | RecordRow[]): RecordRow[] {
  if (!orderBy) return rows;
  const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      for (const [k, dir] of Object.entries(spec)) {
        const av = a[k] instanceof Date ? a[k].getTime() : a[k];
        const bv = b[k] instanceof Date ? b[k].getTime() : b[k];
        if (av === bv) continue;
        const cmp = av < bv ? -1 : 1;
        return dir === "desc" ? -cmp : cmp;
      }
    }
    return 0;
  });
}

export async function createInMemoryPrisma(): Promise<PrismaClient> {
  const customers: RecordRow[] = [];
  const refreshTokens: RecordRow[] = [];
  const subscriptions: RecordRow[] = [];
  const orders: RecordRow[] = [];
  const nodes: RecordRow[] = [];
  const snapshots: RecordRow[] = [];
  const configs: RecordRow[] = [];
  const auditLogs: RecordRow[] = [];

  const mock = {
    $queryRaw: async () => [{ "?column?": 1 }],
    $connect: async () => undefined,
    $disconnect: async () => undefined,
    $transaction: async (ops: Array<Promise<unknown>>) => Promise.all(ops),

    customerAccount: {
      findUnique: async ({ where }: { where: RecordRow }) =>
        customers.find((r) => matchesWhere(r, where)) || null,
      findMany: async ({ where, orderBy, include }: any = {}) => {
        const rows = applySort(
          customers.filter((r) => matchesWhere(r, where)),
          orderBy,
        );
        if (include?._count) {
          return rows.map((c) => ({
            ...c,
            _count: {
              orders: orders.filter((o) => o.customerId === c.id).length,
              subscriptions: subscriptions.filter((s) => s.customerId === c.id).length,
            },
          }));
        }
        return rows;
      },
      create: async ({ data }: { data: RecordRow }) => {
        const row = {
          id: data.id || crypto.randomUUID(),
          role: "USER",
          isReseller: false,
          resellerCode: null,
          referredByCode: null,
          createdAt: new Date(),
          ...data,
        };
        customers.push(row);
        return row;
      },
      update: async ({ where, data }: { where: RecordRow; data: RecordRow }) => {
        const row = customers.find((r) => matchesWhere(r, where));
        if (!row) throw new Error("Customer not found");
        Object.assign(row, data);
        return row;
      },
      delete: async ({ where }: { where: RecordRow }) => {
        const idx = customers.findIndex((r) => matchesWhere(r, where));
        if (idx >= 0) customers.splice(idx, 1);
      },
    },

    refreshToken: {
      findUnique: async ({ where, include }: { where: RecordRow; include?: { customer?: boolean } }) => {
        const row = refreshTokens.find((r) => matchesWhere(r, where));
        if (!row) return null;
        if (include?.customer) {
          return {
            ...row,
            customer: customers.find((c) => c.id === row.customerId) || null,
          };
        }
        return row;
      },
      create: async ({ data }: { data: RecordRow }) => {
        const row = {
          id: data.id || crypto.randomUUID(),
          revokedAt: null,
          replacedByTokenHash: null,
          createdAt: new Date(),
          ...data,
        };
        refreshTokens.push(row);
        return row;
      },
      update: async ({ where, data }: { where: RecordRow; data: RecordRow }) => {
        const row = refreshTokens.find((r) => matchesWhere(r, where));
        if (!row) throw new Error("Refresh token not found");
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: { where: RecordRow; data: RecordRow }) => {
        let count = 0;
        for (const r of refreshTokens) {
          if (matchesWhere(r, where)) {
            Object.assign(r, data);
            count += 1;
          }
        }
        return { count };
      },
    },

    vpnSubscription: {
      findUnique: async ({ where }: { where: RecordRow }) =>
        subscriptions.find((r) => matchesWhere(r, where)) || null,
      findFirst: async ({ where, orderBy }: { where: RecordRow; orderBy?: RecordRow }) => {
        const filtered = applySort(
          subscriptions.filter((r) => matchesWhere(r, where)),
          orderBy,
        );
        return filtered[0] || null;
      },
      findMany: async ({ where, orderBy, include }: any = {}) => {
        const rows = applySort(
          subscriptions.filter((r) => matchesWhere(r, where)),
          orderBy,
        );
        if (include?.customer) {
          return rows.map((s) => ({
            ...s,
            customer: customers.find((c) => c.id === s.customerId) || null,
          }));
        }
        return rows;
      },
      create: async ({ data }: { data: RecordRow }) => {
        const now = new Date();
        const row = {
          id: data.id || crypto.randomUUID(),
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        subscriptions.push(row);
        return row;
      },
      update: async ({ where, data }: { where: RecordRow; data: RecordRow }) => {
        const row = subscriptions.find((r) => matchesWhere(r, where));
        if (!row) throw new Error("Subscription not found");
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },

    order: {
      findUnique: async ({ where }: { where: RecordRow }) =>
        orders.find((r) => matchesWhere(r, where)) || null,
      findFirst: async ({ where }: { where: RecordRow }) =>
        orders.find((r) => matchesWhere(r, where)) || null,
      findMany: async ({ where, orderBy, take }: { where?: RecordRow; orderBy?: RecordRow; take?: number }) => {
        const sorted = applySort(
          orders.filter((r) => matchesWhere(r, where)),
          orderBy,
        );
        return typeof take === "number" ? sorted.slice(0, take) : sorted;
      },
      create: async ({ data }: { data: RecordRow }) => {
        const row = {
          id: data.id || crypto.randomUUID(),
          createdAt: new Date(),
          verifiedAt: null,
          paymentReference: null,
          resellerCode: null,
          subscriptionId: null,
          ...data,
        };
        orders.push(row);
        return row;
      },
      update: async ({ where, data }: { where: RecordRow; data: RecordRow }) => {
        const row = orders.find((r) => matchesWhere(r, where));
        if (!row) throw new Error("Order not found");
        Object.assign(row, data);
        return row;
      },
    },

    vpnNodeStatus: {
      findMany: async ({ where, orderBy, select }: any = {}) => {
        const sorted = applySort(
          nodes.filter((r) => matchesWhere(r, where)),
          orderBy,
        );
        if (select) {
          return sorted.map((r) => {
            const out: RecordRow = {};
            for (const k of Object.keys(select)) {
              if (select[k]) out[k] = r[k];
            }
            return out;
          });
        }
        return sorted;
      },
      findUnique: async ({ where }: { where: RecordRow }) =>
        nodes.find((r) => matchesWhere(r, where)) || null,
      create: async ({ data }: { data: RecordRow }) => {
        const row = {
          id: data.id || crypto.randomUUID(),
          rxBytes: BigInt(0),
          txBytes: BigInt(0),
          updatedAt: new Date(),
          ...data,
        };
        nodes.push(row);
        return row;
      },
      update: async ({ where, data }: { where: RecordRow; data: RecordRow }) => {
        const row = nodes.find((r) => matchesWhere(r, where));
        if (!row) throw new Error("Node not found");
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      delete: async ({ where }: { where: RecordRow }) => {
        const idx = nodes.findIndex((r) => matchesWhere(r, where));
        if (idx >= 0) nodes.splice(idx, 1);
      },
    },

    nodeMetricSnapshot: {
      count: async () => snapshots.length,
      findMany: async ({ orderBy, take }: any = {}) => {
        const sorted = applySort(snapshots, orderBy);
        return typeof take === "number" ? sorted.slice(0, take) : sorted;
      },
      create: async ({ data }: { data: RecordRow }) => {
        const row = {
          id: crypto.randomUUID(),
          recordedAt: new Date(),
          ...data,
        };
        snapshots.push(row);
        return row;
      },
    },

    platformConfig: {
      findUnique: async ({ where }: { where: RecordRow }) =>
        configs.find((r) => matchesWhere(r, where)) || null,
      create: async ({ data }: { data: RecordRow }) => {
        const row = {
          lastAutomationRunAt: null,
          lastAutomationSummary: null,
          updatedAt: new Date(),
          ...data,
        };
        configs.push(row);
        return row;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = configs.find((r) => matchesWhere(r, where));
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row = { updatedAt: new Date(), ...create };
        configs.push(row);
        return row;
      },
    },

    adminAuditLog: {
      findMany: async ({ orderBy, take }: any = {}) => {
        const sorted = applySort(auditLogs, orderBy);
        return typeof take === "number" ? sorted.slice(0, take) : sorted;
      },
      create: async ({ data }: { data: RecordRow }) => {
        const row = {
          id: crypto.randomUUID(),
          createdAt: new Date(),
          ...data,
        };
        auditLogs.push(row);
        return row;
      },
    },
  } as unknown as PrismaClient;

  await seedDefaultData(mock);
  return mock;
}
