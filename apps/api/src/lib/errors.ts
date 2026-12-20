export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly detail: string;

  constructor(statusCode: number, detail: string, code = "APP_ERROR") {
    super(detail);
    this.statusCode = statusCode;
    this.code = code;
    this.detail = detail;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const badRequest = (detail: string, code = "BAD_REQUEST") => new AppError(400, detail, code);
export const unauthorized = (detail: string, code = "UNAUTHORIZED") => new AppError(401, detail, code);
export const forbidden = (detail: string, code = "FORBIDDEN") => new AppError(403, detail, code);
export const notFound = (detail: string, code = "NOT_FOUND") => new AppError(404, detail, code);
export const conflict = (detail: string, code = "CONFLICT") => new AppError(409, detail, code);
export const tooManyRequests = (detail: string, code = "RATE_LIMITED") => new AppError(429, detail, code);
export const serviceUnavailable = (detail: string, code = "SERVICE_UNAVAILABLE") =>
  new AppError(503, detail, code);
