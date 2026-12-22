import type { ErrorCode, ErrorDetails } from "@academic-classes/contracts/errors";
import { HttpException } from "@nestjs/common";

const statusByCode: Record<ErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  SESSION_REVOKED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  DEVICE_CHANGES_USED_UP: 409,
  LOGIN_EXPIRED: 410,
  LAST_SUPER_ADMIN: 409,
  INVITATION_EXISTS: 409,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

/** Throw this to send an error to the web app. */
export class ApiError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    readonly details: ErrorDetails = {},
  ) {
    super(code, statusByCode[code]);
  }

  /** For errors that NestJS or Express made. Anything unexpected becomes INTERNAL. */
  static fromStatus(status: number): ApiError {
    const [code] =
      Object.entries(statusByCode).find(([, value]) => value === status) ??
      (status >= 400 && status < 500 ? ["VALIDATION"] : ["INTERNAL"]);
    return new ApiError(code as ErrorCode);
  }
}
