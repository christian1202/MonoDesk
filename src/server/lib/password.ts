import { base64ToBytes, timingSafeEqual, utf8 } from "./crypto";

const FORMAT = /^pbkdf2-sha256\$(\d{5,7})\$([A-Za-z0-9+/=]+)\$([A-Za-z0-9+/=]+)$/;
const MIN_ITERATIONS = 100_000;
const KEY_LENGTH_BITS = 256;

interface ParsedHash {
  iterations: number;
  salt: Uint8Array;
  hash: Uint8Array;
}

function parseStoredHash(stored: string): ParsedHash | null {
  const match = FORMAT.exec(stored.trim());
  if (!match) {
    return null;
  }
  const iterations = Number.parseInt(match[1] ?? "", 10);
  const salt = match[2];
  const hash = match[3];
  if (!Number.isFinite(iterations) || iterations < MIN_ITERATIONS || !salt || !hash) {
    return null;
  }
  try {
    return { iterations, salt: base64ToBytes(salt), hash: base64ToBytes(hash) };
  } catch {
    return null;
  }
}

/** PBKDF2-SHA256 verification with a constant-time digest comparison. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parseStoredHash(stored);
  if (!parsed) {
    return false;
  }

  const keyMaterial = await crypto.subtle.importKey("raw", utf8(password), "PBKDF2", false, ["deriveBits"]);
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: parsed.salt as unknown as BufferSource,
      iterations: parsed.iterations,
    },
    keyMaterial,
    KEY_LENGTH_BITS,
  );

  return timingSafeEqual(new Uint8Array(derived), parsed.hash);
}
