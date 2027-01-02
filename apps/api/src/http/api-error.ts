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
  VERSION_CONFLICT: 409,
  SLUG_TAKEN: 409,
  NAME_TAKEN: 409,
  COURSE_STATE: 409,
  COURSE_NOT_READY: 409,
  SUBJECTS_UNDECIDED: 409,
  LECTURE_LOCKED: 403,
  LECTURE_NOT_OPEN: 403,
  NEEDS_ADMIN: 403,
  YOUTUBE_NOT_FOUND: 422,
  YOUTUBE_UNAVAILABLE: 503,
  FILE_REJECTED: 422,
  STORAGE_UNAVAILABLE: 503,
  IN_USE: 409,
  BUYING_CLOSED: 409,
  COURSE_NOT_FOR_SALE: 409,
  ALREADY_HAVE_COURSE: 409,
  PRICE_CHANGED: 409,
  TOO_MANY_OPEN_ORDERS: 409,
  ORDER_CLOSED: 409,
  PROOF_PENDING: 409,
  OWN_ORDER: 403,
  TRANSACTION_ID_TAKEN: 409,
  SECOND_PERSON_NEEDED: 409,
  NOT_CORRECTABLE: 409,
  NOT_ENOUGH_MONEY: 409,
  KEY_REUSED: 409,
  STATE_CHANGED: 409,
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

  /** The request has a value that cannot be used here. */
  static invalid(path: string): ApiError {
    return new ApiError("VALIDATION", { fields: [{ path, code: "INVALID" }] });
  }

  /** Something still has to be written here before the site can show it. */
  static missing(paths: string[]): ApiError {
    return new ApiError("VALIDATION", { fields: paths.map((path) => ({ path, code: "MISSING" })) });
  }

  /** For errors that NestJS or Express made. Anything unexpected becomes INTERNAL. */
  static fromStatus(status: number): ApiError {
    if (status >= 500) return new ApiError("INTERNAL");
    const [code] = Object.entries(statusByCode).find(([, value]) => value === status) ?? ["VALIDATION"];
    return new ApiError(code as ErrorCode);
  }
}
