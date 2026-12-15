/**
 * Domain error carrying an HTTP status and a client-safe envelope.
 * Anything thrown as HttpError is rendered by the onError handler; unknown errors never leak internals.
 */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly headers: Record<string, string> | undefined;

  constructor(
    status: number,
    message: string,
    options: { code: string; details?: unknown; headers?: Record<string, string> },
  ) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = options.code;
    this.details = options.details;
    this.headers = options.headers;
  }
}

/**
 * Flattens the message chain of a thrown value.
 *
 * Drizzle wraps driver failures in `DrizzleQueryError` ("Failed query: ...") with the real
 * SQLite message on `cause`, so constraint detection must walk the chain instead of
 * reading only the outermost message.
 */
export function errorChainMessages(error: unknown): string {
  const messages: string[] = [];
  let current: unknown = error;

  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof current === "string") {
      messages.push(current);
      break;
    }
    if (typeof current !== "object" || current === null) {
      break;
    }

    const candidate = current as { message?: unknown; cause?: unknown };
    if (typeof candidate.message === "string") {
      messages.push(candidate.message);
    }

    const next = candidate.cause;
    if (next === undefined || next === null || next === current) {
      break;
    }
    current = next;
  }

  return messages.join(" | ");
}

/** True when the failure is a SQLite UNIQUE constraint violation somewhere in the chain. */
export function isUniqueViolation(error: unknown): boolean {
  return /UNIQUE constraint failed/i.test(errorChainMessages(error));
}

/** True when the failure is a SQLite FOREIGN KEY constraint violation somewhere in the chain. */
export function isForeignKeyViolation(error: unknown): boolean {
  return /FOREIGN KEY constraint failed/i.test(errorChainMessages(error));
}

export function notFound(resource: string): HttpError {
  return new HttpError(404, `${resource} not found.`, { code: "NOT_FOUND" });
}
