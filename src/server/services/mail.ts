import type { Env } from "../env";
import { PASSWORD_RESET_MINUTES } from "./accounts";

/**
 * Password-reset delivery.
 *
 * Production uses Resend when RESEND_API_KEY and MAIL_FROM are configured. Without a
 * provider the token is still issued, and the API returns the link only when APP_ENV is
 * exactly "development" so local testing stays possible without leaking links.
 */
export async function sendPasswordResetEmail(env: Env, to: string, name: string, resetUrl: string): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    return false;
  }

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: "Bearer " + env.RESEND_API_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to,
        subject: "Reset your MonoDesk password",
        text:
          "Hello " +
          name +
          ",\n\nUse this link within " +
          PASSWORD_RESET_MINUTES +
          " minutes to choose a new password:\n" +
          resetUrl +
          "\n\nIf you did not ask for this, ignore this email.",
      }),
    });
  } catch (error) {
    console.error(
      "Password reset email request failed:",
      error instanceof Error ? error.message : "Unknown network error",
    );
    return false;
  }

  if (!response.ok) {
    console.error(`Password reset email request failed with status ${response.status}.`);
    return false;
  }
  return true;
}
