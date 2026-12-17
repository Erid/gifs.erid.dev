import { z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"

/** An expected failure with a stable code and a message safe to show users. */
export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export const errorSchema = z
  .object({
    error: z.object({
      code: z.string().openapi({ example: "UNAUTHENTICATED" }),
      message: z.string().openapi({ example: "Sign in to continue." }),
    }),
  })
  .openapi("Error")

/** An OpenAPI response that carries the error envelope, for a route's `responses`. */
export function errorResponse(description: string) {
  return { description, content: { "application/json": { schema: errorSchema } } }
}

export function errorBody(code: string, message: string): z.infer<typeof errorSchema> {
  return { error: { code, message } }
}

/** Maps every thrown error to the error envelope without leaking internals. */
export function handleError(error: Error, c: Context) {
  if (error instanceof AppError) {
    return c.json(errorBody(error.code, error.message), error.status)
  }
  if (error instanceof HTTPException) {
    return c.json(errorBody("HTTP_ERROR", error.message || "Request failed."), error.status)
  }
  console.error("Unhandled error", error)
  return c.json(errorBody("INTERNAL", "Something went wrong."), 500)
}

/** Turns schema validation failures into a 400 with the first issue's message. */
export function validationHook(
  result: { success: true } | { success: false; error: z.ZodError },
  c: Context,
) {
  if (!result.success) {
    const issue = result.error.issues[0]
    const where = issue?.path.join(".")
    const message = issue ? `${where ? `${where}: ` : ""}${issue.message}` : "Invalid request."
    return c.json(errorBody("INVALID_REQUEST", message), 400)
  }
}
