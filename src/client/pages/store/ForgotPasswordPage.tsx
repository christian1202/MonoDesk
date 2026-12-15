import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AuthLayout } from "../../components/AuthLayout";
import { Alert, Button, Field, inputClass } from "../../components/ui";
import { api, ApiError } from "../../lib/api";

interface ForgotResponse {
  ok: boolean;
  resetUrl: string | null;
}

/** Keep only the in-app path from an absolute reset URL so the router link is same-origin. */
function appPathForUrl(url: string): string {
  const parsed = new URL(url, window.location.origin);
  return parsed.pathname + parsed.search + parsed.hash;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<ForgotResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      const body = await api<ForgotResponse>("/api/auth/forgot", { method: "POST", body: { email } });
      setResult(body);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "We could not reach the server. Try again in a moment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="Account recovery"
      title="A reset link, not a security question."
      description="Enter the email on your account and we will send a single-use link that expires in thirty minutes."
      footer={
        <>
          Remembered it?{" "}
          <Link to="/login" className="font-medium text-ink underline underline-offset-4">
            Back to sign in
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted">Forgot password</p>
          <h1 className="mt-2 font-display text-2xl">Reset your password</h1>
        </div>

        {message ? <Alert tone="error">{message}</Alert> : null}

        {result ? (
          <div className="space-y-4">
            <Alert tone="success" title="Check your inbox">
              If an account exists for {email}, a reset link is on its way. The link works once and expires in 30
              minutes.
            </Alert>
            {result.resetUrl ? (
              <div className="space-y-2 rounded-surface border border-dashed border-line-strong bg-paper-deep p-4">
                <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Local development link</p>
                <p className="text-xs leading-relaxed text-muted">
                  No mail provider is configured in this environment, so the link is shown here instead. In production
                  it is delivered by email.
                </p>
                <Link
                  to={appPathForUrl(result.resetUrl)}
                  className="break-all text-xs font-medium text-ink underline underline-offset-4"
                >
                  {result.resetUrl}
                </Link>
              </div>
            ) : null}
          </div>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Field label="Email" htmlFor="email" required>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                className={inputClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={submitting}>
              Send reset link
            </Button>
          </form>
        )}
      </div>
    </AuthLayout>
  );
}
