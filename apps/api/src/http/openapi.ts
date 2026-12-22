import { errorResponseSchema } from "@academic-classes/contracts/errors";
import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { z } from "zod";

const methods = ["get", "put", "post", "delete", "patch"] as const;

/** Describes the API for the typed client of the web app. */
export function buildOpenApi(app: INestApplication) {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle("Academic Classes API").setVersion("1").build(),
  );
  const errorSchema = z.toJSONSchema(errorResponseSchema, { target: "openapi-3.0" });
  document.components = {
    ...document.components,
    schemas: { ...document.components?.schemas, ErrorResponse: errorSchema as object },
  };

  for (const [path, item] of Object.entries(document.paths)) {
    for (const method of methods) {
      const operation = item[method];
      if (!operation) continue;
      const ok = operation.responses["200"];
      if (!operation.responses["204"] && !(ok && "content" in ok)) {
        throw new Error(
          `${method.toUpperCase()} ${path} does not say what it answers. Add @Answers(schema) or @HttpCode(204).`,
        );
      }
      operation.responses.default = {
        description: "Every error",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      };
    }
  }
  return document;
}
