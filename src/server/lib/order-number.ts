const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Human-readable order reference: ORD-YYYYMMDD-XXXX using an unambiguous alphabet. */
export function makeOrderNumber(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const random = crypto.getRandomValues(new Uint8Array(4));
  const suffix = Array.from(random, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
  return `ORD-${year}${month}${day}-${suffix}`;
}
