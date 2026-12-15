import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PASSWORD_RULES, passwordMeetsRules } from "../../../shared/password";
import { AuthLayout } from "../../components/AuthLayout";
import { PasswordStrength } from "../../components/PasswordStrength";
import { Alert, Button, Field, inputClass, invalidClass } from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";

const RESET_REDIRECT_DELAY_MS = 2400;
const PASSWORD_HINT =
  "Passwords need " +
  PASSWORD_RULES.length +
  " things: " +
  PASSWORD_RULES.map((rule) => rule.label.toLowerCase()).join(", ") +
  ".";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!done) {
      return;
    }
    const timer = window.setTimeout(() => navigate("/login", { replace: true }), RESET_REDIRECT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [done, navigate]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!passwordMeetsRules(password)) {
      next.password = "Your password does not meet every rule yet.";
    }
    if (confirm !== password) {
      next.confirm = "Passwords do not match.";
    }
    setErrors(next);
    setMessage(null);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await api("/api/auth/reset", { method: "POST", body: { token, password } });
      setDone(true);
    } catch (error) {
      if (error instanceof ApiError) {
        const fields = fieldErrors(error);
        setErrors(fields);
        if (Object.keys(fields).length === 0) setMessage(error.message);
      } else {
        setMessage("We could not reach the server. Try again in a moment.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="Account recovery"
      title="Choose a new password."
      description="Pick something you have not used here before. All other sessions are signed out when the change lands."
      footer={
        <>
          <Link to="/login" className="font-medium text-ink underline underline-offset-4">
            Back to sign in
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted">New password</p>
          <h1 className="mt-2 font-display text-2xl">Set a new password</h1>
        </div>

        {message ? <Alert tone="error">{message}</Alert> : null}
        {done ? (
          <Alert tone="success" title="Password updated">
            Redirecting you to sign in…
          </Alert>
        ) : null}
        {!token ? <Alert tone="error">This link is missing its token. Request a fresh reset email.</Alert> : null}

        {!done ? (
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Field label="New password" htmlFor="password" error={errors.password} hint={PASSWORD_HINT} required>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                aria-describedby="password-rules"
                className={errors.password ? `${inputClass} ${invalidClass}` : inputClass}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <PasswordStrength value={password} />
            </Field>
            <Field label="Confirm password" htmlFor="confirm" error={errors.confirm} required>
              <input
                id="confirm"
                name="confirm"
                type="password"
                autoComplete="new-password"
                className={errors.confirm ? `${inputClass} ${invalidClass}` : inputClass}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                required
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={submitting} disabled={!token}>
              Update password
            </Button>
          </form>
        ) : null}
      </div>
    </AuthLayout>
  );
}
