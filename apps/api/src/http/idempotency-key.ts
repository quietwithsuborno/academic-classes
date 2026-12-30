import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import { ApiHeader } from "@nestjs/swagger";
import type { Request } from "express";
import { z } from "zod";
import { ApiError } from "./api-error.js";

const HEADER = "Idempotency-Key";

/**
 * The id the browser made for this one press of a button. When it gets no answer it sends the same
 * one again, and the work is not done twice.
 */
export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const key = z.uuid().safeParse(context.switchToHttp().getRequest<Request>().header(HEADER));
    if (!key.success) throw ApiError.invalid(HEADER);
    // PostgreSQL writes them in small letters.
    return key.data.toLowerCase();
  },
  [
    (target, name) => {
      const method = name && Object.getOwnPropertyDescriptor(target, name);
      if (method) ApiHeader({ name: HEADER, required: true })(target, name, method);
    },
  ],
);
