import type { CustomerAccount, PrismaClient } from "@prisma/client";
import type { CookieOptions, Response } from "express";
import { env } from "../../config/env";
import { unauthorized } from "../../lib/errors";
import {
  createAccessToken,
  createRefreshToken,
  sha256Hex,
  type UserRole,
  verifyRefreshToken,
} from "../../lib/security";

export const REFRESH_COOKIE_NAME = "angryvpn_refresh_token";

export function refreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: env.nodeEnv === "production",
    path: "/api/auth",
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  };
}

export function setRefreshCookie(res: Response, refreshToken: string) {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
}

export function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.nodeEnv === "production",
    path: "/api/auth",
  });
}

export async function issueSessionTokens(
  prisma: PrismaClient,
  customer: Pick<CustomerAccount, "id" | "handle" | "displayName" | "role" | "resellerCode">,
) {
  const role = customer.role as UserRole;
  const accessToken = createAccessToken({
    sub: customer.id,
    handle: customer.handle,
    role,
  });
  const refresh = createRefreshToken({
    sub: customer.id,
    handle: customer.handle,
    role,
  });

  await prisma.refreshToken.create({
    data: {
      customerId: customer.id,
      tokenHash: sha256Hex(refresh.token),
      expiresAt: refresh.expiresAt,
    },
  });

  return {
    access_token: accessToken,
    refresh_token: refresh.token,
    token_type: "bearer" as const,
    expires_in: env.accessTokenTtlSec,
    user: {
      id: customer.id,
      handle: customer.handle,
      display_name: customer.displayName,
      role,
      reseller_code: customer.resellerCode,
    },
  };
}

export async function rotateSessionRefreshToken(prisma: PrismaClient, rawRefreshToken: string) {
  let claims;
  try {
    claims = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw unauthorized("Refresh token tidak valid atau kedaluwarsa");
  }

  const oldHash = sha256Hex(rawRefreshToken);
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash: oldHash },
    include: { customer: true },
  });

  if (!record) {
    throw unauthorized("Refresh token tidak ditemukan atau telah kedaluwarsa");
  }

  if (record.revokedAt !== null) {
    // Token reuse detected: revoke all active sessions for this account immediately
    await prisma.refreshToken.updateMany({
      where: { customerId: record.customerId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw unauthorized("Refresh token sudah pernah digunakan; seluruh sesi dicabut");
  }

  if (record.expiresAt <= new Date()) {
    throw unauthorized("Refresh token telah kedaluwarsa");
  }

  const role = record.customer.role as UserRole;
  const newAccess = createAccessToken({
    sub: record.customer.id,
    handle: record.customer.handle,
    role,
  });
  const newRefresh = createRefreshToken({
    sub: record.customer.id,
    handle: record.customer.handle,
    role,
  });
  const newHash = sha256Hex(newRefresh.token);
  const now = new Date();

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: now, replacedByTokenHash: newHash },
    }),
    prisma.refreshToken.create({
      data: {
        customerId: record.customer.id,
        tokenHash: newHash,
        expiresAt: newRefresh.expiresAt,
      },
    }),
  ]);

  return {
    access_token: newAccess,
    refresh_token: newRefresh.token,
    token_type: "bearer" as const,
    expires_in: env.accessTokenTtlSec,
    user: {
      id: record.customer.id,
      handle: record.customer.handle,
      display_name: record.customer.displayName,
      role,
      reseller_code: record.customer.resellerCode,
    },
  };
}

export async function revokeSessionRefreshToken(prisma: PrismaClient, rawRefreshToken: string | undefined) {
  if (!rawRefreshToken) return;
  const hash = sha256Hex(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
