import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../lib/errors";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.code,
      detail: err.detail,
    });
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const field = firstIssue?.path?.join(".") || "payload";
    const msg = firstIssue ? `${field}: ${firstIssue.message}` : "Data permintaan tidak valid";
    return res.status(400).json({
      error: "VALIDATION_ERROR",
      detail: msg,
      issues: err.issues,
    });
  }

  const message = err instanceof Error ? err.message : "Internal server error";
  return res.status(500).json({
    error: "INTERNAL_ERROR",
    detail: process.env.NODE_ENV === "production" ? "Terjadi kesalahan internal server" : message,
  });
}
