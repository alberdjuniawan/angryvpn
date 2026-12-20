import Redis from "ioredis";
import { env } from "../config/env";

export interface CacheService {
  getJson<T>(key: string): Promise<T | null>;
  setJson(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  del(...keys: string[]): Promise<void>;
  recordSlidingHit(key: string, windowSeconds: number): Promise<number>;
  resetHits(): Promise<void>;
  healthCheck(): Promise<"ok" | "memory" | "error">;
  close(): Promise<void>;
}

/**
 * In-memory cache & sliding-window store used automatically in isolated unit tests
 * or when REDIS_URL is unconfigured.
 */
export class MemoryCacheStore implements CacheService {
  private readonly store = new Map<string, { value: string; expiresAt: number }>();
  private readonly hits = new Map<string, number[]>();

  async getJson<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    this.store.set(key, {
      value: JSON.stringify(value),
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async del(...keys: string[]): Promise<void> {
    for (const k of keys) {
      this.store.delete(k);
    }
  }

  async recordSlidingHit(key: string, windowSeconds: number): Promise<number> {
    const now = Date.now();
    const cutoff = now - windowSeconds * 1000;
    const prev = (this.hits.get(key) || []).filter((ts) => ts >= cutoff);
    prev.push(now);
    this.hits.set(key, prev);
    return prev.length;
  }

  async resetHits(): Promise<void> {
    this.hits.clear();
    this.store.clear();
  }

  async healthCheck(): Promise<"memory"> {
    return "memory";
  }

  async close(): Promise<void> {
    this.store.clear();
    this.hits.clear();
  }
}

export class RedisCacheStore implements CacheService {
  private readonly client: Redis;
  private readonly fallback = new MemoryCacheStore();

  constructor(redisUrl: string) {
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2500,
    });
    this.client.on("error", () => {
      // Keep API responsive by falling back when Redis temporarily disconnects.
    });
  }

  private async ensureReady(): Promise<boolean> {
    if ((this.client.status as string) === "ready") return true;
    try {
      await this.client.connect();
      return (this.client.status as string) === "ready";
    } catch {
      return false;
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    try {
      if (await this.ensureReady()) {
        const raw = await this.client.get(key);
        return raw ? (JSON.parse(raw) as T) : null;
      }
    } catch {
      return this.fallback.getJson<T>(key);
    }
    return this.fallback.getJson<T>(key);
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const serialized = JSON.stringify(value);
    try {
      if (await this.ensureReady()) {
        await this.client.set(key, serialized, "EX", ttlSeconds);
        return;
      }
    } catch {
      // ignore and fall back
    }
    await this.fallback.setJson(key, value, ttlSeconds);
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    try {
      if (await this.ensureReady()) {
        await this.client.del(...keys);
      }
    } catch {
      // ignore
    }
    await this.fallback.del(...keys);
  }

  async recordSlidingHit(key: string, windowSeconds: number): Promise<number> {
    try {
      if (await this.ensureReady()) {
        const count = await this.client.incr(key);
        if (count === 1) {
          await this.client.expire(key, windowSeconds);
        }
        return count;
      }
    } catch {
      // fall through
    }
    return this.fallback.recordSlidingHit(key, windowSeconds);
  }

  async resetHits(): Promise<void> {
    await this.fallback.resetHits();
  }

  async healthCheck(): Promise<"ok" | "error"> {
    try {
      if (await this.ensureReady()) {
        const pong = await this.client.ping();
        return pong === "PONG" ? "ok" : "error";
      }
      return "error";
    } catch {
      return "error";
    }
  }

  async close(): Promise<void> {
    await this.fallback.close();
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }
}

export function createCacheStore(): CacheService {
  if (env.redisUrl) {
    return new RedisCacheStore(env.redisUrl);
  }
  return new MemoryCacheStore();
}
