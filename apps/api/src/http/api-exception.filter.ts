import type { ErrorResponse } from "@academic-classes/contracts/errors";
import { QbError } from "@academic-classes/contracts/question-bank";
import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import type { Request, Response } from "express";
import { ApiError } from "./api-error.js";

/** Express marks its own request errors, such as broken JSON or a body that is too large, like this. */
function isRequestError(error: unknown): error is Error & { statusCode: number } {
  return error instanceof Error && "expose" in error && error.expose === true && "statusCode" in error;
}

function toApiError(exception: unknown): ApiError {
  if (exception instanceof ApiError) return exception;
  if (exception instanceof QbError) return new ApiError(exception.code);
  if (exception instanceof HttpException) return ApiError.fromStatus(exception.getStatus());
  if (isRequestError(exception)) return ApiError.fromStatus(exception.statusCode);
  return new ApiError("INTERNAL");
}

/** Gives every error the same form. The reason for an unexpected one goes to the log only. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const request = host.switchToHttp().getRequest<Request & { id: string }>();
    const response = host.switchToHttp().getResponse<Response>();
    const error = toApiError(exception);

    if (error.code === "INTERNAL") {
      this.logger.error({ err: exception, requestId: request.id }, "Request failed");
    }
    // Part of the answer has already left. Cut it off, so it cannot pass for a complete one.
    if (response.headersSent) {
      response.destroy();
      return;
    }
    const body: ErrorResponse = {
      error: { code: error.code, requestId: request.id, ...error.details },
    };
    response.status(error.getStatus()).json(body);
  }
}
