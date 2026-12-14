import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

/** Customer session cookie. Separate from the admin cookie so both can coexist. */
export const USER_COOKIE = "monodesk_session";
export const REMEMBER_MAX_AGE = 30 * 24 * 60 * 60;
export const DEFAULT_MAX_AGE = 12 * 60 * 60;

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "Lax",
  path: "/",
} as const;

export function readUserToken(c: Context): string | undefined {
  return getCookie(c, USER_COOKIE);
}

export function setUserCookie(c: Context, token: string, maxAge: number): void {
  setCookie(c, USER_COOKIE, token, { ...COOKIE_OPTIONS, maxAge });
}

export function clearUserCookie(c: Context): void {
  deleteCookie(c, USER_COOKIE, { ...COOKIE_OPTIONS });
}
