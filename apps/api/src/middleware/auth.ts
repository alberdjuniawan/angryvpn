import type { CustomerAccount, PrismaClient } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { forbidden, unauthorized } from "../lib/errors";
import { constantTimeAdminCheck, type UserRole, verifyAccessToken } from "../lib/security";

export interface AuthenticatedRequest extends Request {
  customer?: CustomerAccount;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== "string") return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1] : null;
}

export function extractClientIp(req: Request): string {
  const xff = req.headers["x-forwarded-for"];
  const raw = Array.isArray(xff) ? xff[0] : xff;
  if (raw && raw.trim()) {
    return raw.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

export function authenticateJwt(prisma: PrismaClient) {
  return async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) {
      return next(unauthorized("Autentikasi diperlukan"));
    }
    try {
      const claims = verifyAccessToken(token);
      const customer = await prisma.customerAccount.findUnique({ where: { id: claims.sub } });
      if (!customer) {
        return next(unauthorized("Akun tidak ditemukan"));
      }
      req.customer = customer;
      return next();
    } catch {
      return next(unauthorized("Token sesi tidak valid atau kedaluwarsa"));
    }
  };
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.customer) {
      return next(unauthorized("Autentikasi diperlukan"));
    }
    const role = req.customer.role as UserRole;
    if (!allowedRoles.includes(role)) {
      return next(forbidden("Anda tidak memiliki hak akses (RBAC) untuk resource ini"));
    }
    return next();
  };
}

export function requireAdminAccess(prisma: PrismaClient) {
  return async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const adminHeader = req.headers["x-admin-key"];
    const providedKey = Array.isArray(adminHeader) ? adminHeader[0] : adminHeader;
    if (constantTimeAdminCheck(providedKey)) {
      return next();
    }

    const token = extractBearerToken(req);
    if (token) {
      try {
        const claims = verifyAccessToken(token);
        const customer = await prisma.customerAccount.findUnique({ where: { id: claims.sub } });
        if (customer && customer.role === "ADMIN") {
          req.customer = customer;
          return next();
        }
      } catch {
        // invalid bearer falls through to 403
      }
    }

    return next(forbidden("Kunci admin atau hak akses ADMIN tidak valid"));
  };
}
