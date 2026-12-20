import crypto from "node:crypto";
import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

export type UserRole = "USER" | "RESELLER" | "ADMIN";

export interface AccessClaims {
  sub: string;
  handle: string;
  role: UserRole;
  type: "access";
}

export interface RefreshClaims {
  sub: string;
  handle: string;
  role: UserRole;
  jti: string;
  type: "refresh";
}

export function normalizeHandle(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  const digits = cleaned.replace(/[^0-9+]/g, "");
  if (!cleaned.includes("@") && digits.length > 0) {
    if (digits.startsWith("08")) {
      return `+62${digits.slice(1)}`;
    }
    if (digits.startsWith("628")) {
      return `+${digits}`;
    }
    return digits;
  }
  return cleaned;
}

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

export async function verifyPassword(plain: string, hashed: string): Promise<boolean> {
  try {
    return await argon2.verify(hashed, plain);
  } catch {
    return false;
  }
}

export function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function createAccessToken(payload: { sub: string; handle: string; role: UserRole }): string {
  return jwt.sign(
    {
      sub: payload.sub,
      handle: payload.handle,
      role: payload.role,
      type: "access",
    },
    env.jwtSecret,
    { algorithm: "HS256", expiresIn: env.accessTokenTtlSec },
  );
}

export function createRefreshToken(payload: {
  sub: string;
  handle: string;
  role: UserRole;
  jti?: string;
}): { token: string; jti: string; expiresAt: Date } {
  const jti = payload.jti || crypto.randomUUID();
  const ttlSec = env.refreshTokenTtlDays * 24 * 60 * 60;
  const token = jwt.sign(
    {
      sub: payload.sub,
      handle: payload.handle,
      role: payload.role,
      jti,
      type: "refresh",
    },
    env.jwtRefreshSecret,
    { algorithm: "HS256", expiresIn: ttlSec },
  );
  return {
    token,
    jti,
    expiresAt: new Date(Date.now() + ttlSec * 1000),
  };
}

export function verifyAccessToken(token: string): AccessClaims {
  const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] }) as jwt.JwtPayload;
  if (decoded.type !== "access" || !decoded.sub || !decoded.handle || !decoded.role) {
    throw new Error("Invalid access token claims");
  }
  return {
    sub: String(decoded.sub),
    handle: String(decoded.handle),
    role: decoded.role as UserRole,
    type: "access",
  };
}

export function verifyRefreshToken(token: string): RefreshClaims {
  const decoded = jwt.verify(token, env.jwtRefreshSecret, { algorithms: ["HS256"] }) as jwt.JwtPayload;
  if (decoded.type !== "refresh" || !decoded.sub || !decoded.handle || !decoded.role || !decoded.jti) {
    throw new Error("Invalid refresh token claims");
  }
  return {
    sub: String(decoded.sub),
    handle: String(decoded.handle),
    role: decoded.role as UserRole,
    jti: String(decoded.jti),
    type: "refresh",
  };
}

export function generateSubToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function generateMarzbanUsername(prefix = "ang"): string {
  const suffix = crypto.randomBytes(5).toString("hex");
  const safePrefix = prefix.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 12) || "ang";
  return `${safePrefix}_${suffix}`;
}

export function generateOrderCode(): string {
  return `ANG-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export function generateResellerCode(name: string): string {
  const slug = name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) || "AGN";
  return `${slug}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

export function constantTimeAdminCheck(provided: string | undefined): boolean {
  if (!provided) return false;
  const expectedDigest = crypto.createHash("sha256").update(env.adminApiKey).digest();
  const actualDigest = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}
