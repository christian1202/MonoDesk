/**
 * Generates an ADMIN_PASSWORD_HASH for .dev.vars / Wrangler secrets.
 *
 * Usage: npm run hash:password -- "your-password"
 * Format: pbkdf2-sha256$<iterations>$<salt-base64>$<hash-base64>
 */
import { webcrypto } from "node:crypto";

// Matches DEFAULT_ITERATIONS in src/server/lib/password.ts, so every generated hash
// carries the same cost as the ones the Worker writes at registration time.
const ITERATIONS = 100_000;
const KEY_LENGTH_BITS = 256;

export async function hashPassword(password: string, iterations = ITERATIONS): Promise<string> {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const key = await derive(password, salt, iterations);
  return `pbkdf2-sha256$${iterations}$${toBase64(salt)}$${toBase64(new Uint8Array(key))}`;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const keyMaterial = await webcrypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return webcrypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as unknown as BufferSource, iterations },
    keyMaterial,
    KEY_LENGTH_BITS,
  );
}

function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

const password = process.argv[2];
if (!password) {
  console.error('Usage: npm run hash:password -- "your-password"');
  process.exit(1);
}
if (password.length < 8) {
  console.error("Choose a password with at least 8 characters.");
  process.exit(1);
}
console.log(await hashPassword(password));
