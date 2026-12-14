import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { AccountUser } from "../../../shared/dto";
import { AuthLayout } from "../../components/AuthLayout";
import { Alert, Button, cx, Eyebrow, Field, inputClass, linkClass } from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/auth";

interface LoginResponse {
  user: AccountUser;
}

export function LoginPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const next = (location.state as { from?: string } | null)?.from ?? "/account";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    setMessage(null);
    try {
      const body = await api<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: { email, password, remember },
      });
      setUser(body.user);
      navigate(next, { replace: true });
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
      eyebrow="MonoDesk account"
      title="Your desk, on file."
      description="Sign in to keep delivery details ready and follow every order without chasing email."
      footer={
        <>
          New here?{" "}
          <Link to="/register" className={cx("font-medium text-ink", linkClass)}>
            Create an account
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        <div className="space-y-2">
          <Eyebrow>Welcome back</Eyebrow>
          <h2 className="font-display text-2xl leading-tight">Sign in</h2>
        </div>

        {message ? <Alert tone="error">{message}</Alert> : null}

        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <Field label="Email" htmlFor="email" error={errors.email} required>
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

          <Field label="Password" htmlFor="password" error={errors.password} required>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              className={inputClass}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Your password"
              required
            />
          </Field>

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1">
            <label className="flex min-h-11 items-center gap-2 text-sm text-ink-soft">
              <input
                type="checkbox"
                name="remember"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
                className="size-4 rounded border-line-strong accent-ink"
              />
              Remember me for 30 days
            </label>
            <Link to="/forgot-password" className={cx("text-sm text-muted", linkClass)}>
              Forgot password?
            </Link>
          </div>

          <Button type="submit" size="lg" className="w-full" loading={submitting}>
            Sign in
          </Button>
        </form>

        <p className="text-xs leading-relaxed text-muted">
          Checkout still works without an account. Signing in only saves your details and order history.
        </p>
      </div>
    </AuthLayout>
  );
}
