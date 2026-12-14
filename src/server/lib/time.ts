/** Single source of truth for row timestamps (ISO-8601 UTC, millisecond precision). */
export function nowIso(): string {
  return new Date().toISOString();
}
