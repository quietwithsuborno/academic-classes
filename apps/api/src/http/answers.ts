import { applyDecorators, SerializeOptions } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";
import type { z } from "zod";

/**
 * What a route answers with. The OpenAPI document describes it from this schema, and the answer
 * itself is checked against it: a field the schema does not name never leaves the server.
 */
export const Answers = (schema: z.ZodType) =>
  applyDecorators(SerializeOptions({ schema }), ApiResponse({ status: 200, standardSchema: schema }));
