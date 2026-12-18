import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

/** Customer session cookie. Separate from the admin cookie so both can coexist. */
const USER_COOKIE = "monodesk_session";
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
