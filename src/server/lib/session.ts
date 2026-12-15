import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { base64UrlToBytes, bytesToBase64Url, timingSafeEqual, utf8 } from "./crypto";

export const ADMIN_COOKIE = "monodesk_admin";
export const SESSION_TTL_SECONDS = 4 * 60 * 60;

export interface AdminSession {
  email: string;
  expiresAt: number;
}

async function importKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", utf8(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** Signs an `email|expiresAt` payload with HMAC-SHA256: `payload.signature`. */
export async function createSessionToken(email: string, secret: string): Promise<{ token: string; expiresAt: number }> {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = bytesToBase64Url(utf8(`${email.toLowerCase()}|${expiresAt}`));
  const signature = await crypto.subtle.sign("HMAC", await importKey(secret), utf8(payload));
  return { token: `${payload}.${bytesToBase64Url(new Uint8Array(signature))}`, expiresAt };
}

export async function verifySessionToken(token: string, secret: string): Promise<AdminSession | null> {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }
  const [payload, signature] = parts;
  if (!payload || !signature) {
    return null;
  }

  let provided: Uint8Array;
  try {
    provided = base64UrlToBytes(signature);
  } catch {
    return null;
  }

  let expected: Uint8Array;
  try {
    expected = new Uint8Array(await crypto.subtle.sign("HMAC", await importKey(secret), utf8(payload)));
  } catch {
    return null;
  }
  if (!timingSafeEqual(expected, provided)) {
    return null;
  }

  let decoded: string;
  try {
    decoded = new TextDecoder().decode(base64UrlToBytes(payload));
  } catch {
    return null;
  }
  const separator = decoded.lastIndexOf("|");
  if (separator <= 0) {
    return null;
  }
  const email = decoded.slice(0, separator);
  const expiresAt = Number.parseInt(decoded.slice(separator + 1), 10);
  if (!email || !Number.isFinite(expiresAt) || expiresAt * 1000 <= Date.now()) {
    return null;
  }
  return { email, expiresAt };
}

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "Lax",
  path: "/api/admin",
} as const;

export function readAdminToken(c: Context): string | undefined {
  return getCookie(c, ADMIN_COOKIE);
}

export function setAdminCookie(c: Context, token: string): void {
  setCookie(c, ADMIN_COOKIE, token, { ...COOKIE_OPTIONS, maxAge: SESSION_TTL_SECONDS });
}

export function clearAdminCookie(c: Context): void {
  deleteCookie(c, ADMIN_COOKIE, { ...COOKIE_OPTIONS });
}
