import type { Context } from "hono";
import type { ZodType } from "zod";
import { HttpError } from "./errors";

/** Parses and validates a JSON body, converting Zod issues into a 400 with field details. */
export async function parseBody<T>(c: Context, schema: ZodType<T>): Promise<T> {
  let payload: unknown;
  try {
    payload = await c.req.json();
  } catch {
    throw new HttpError(400, "Send a valid JSON body.", { code: "INVALID_JSON" });
  }

  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new HttpError(400, "Please check the highlighted fields.", {
      code: "VALIDATION_FAILED",
      details: {
        fields: result.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
  }

  return result.data;
}

/** Validates already-parsed input (query strings, route params) against a schema. */
export function parseInput<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new HttpError(400, "Please check the highlighted fields.", {
      code: "VALIDATION_FAILED",
      details: {
        fields: result.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
  }
  return result.data;
}
