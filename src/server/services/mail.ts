import type { Env } from "../env";

/**
 * Password-reset delivery.
 *
 * Production uses Resend when RESEND_API_KEY and MAIL_FROM are configured. Without a
 * provider the token is still issued, and the API returns the link only in non-production
 * environments so the flow stays testable without leaking links in production.
 */
export async function sendPasswordResetEmail(env: Env, to: string, name: string, resetUrl: string): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    return false;
  }

  const response = await fetch("https://api.resend.com/emails", {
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
        ",\n\nUse this link within 30 minutes to choose a new password:\n" +
        resetUrl +
        "\n\nIf you did not ask for this, ignore this email.",
    }),
  });

  return response.ok;
}
