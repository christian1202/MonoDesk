import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button, ErrorNotice, Field, inputClass } from "../../components/ui";
import { api } from "../../lib/api";

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api("/api/admin/login", { method: "POST", body: { email, password } });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from.startsWith("/admin") ? from : "/admin/overview", { replace: true });
    } catch (reason: unknown) {
      setError(reason);
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 min-h-dvh lg:grid-cols-[0.9fr_1.1fr]">
      <div className="hidden flex-col justify-between bg-ink p-10 text-paper lg:flex">
        <Link to="/" className="font-display text-2xl">
          MonoDesk<span className="text-accent">.</span>
        </Link>
        <div className="space-y-4">
          <p className="text-[10px] uppercase tracking-[0.24em] text-paper/50">Operations console</p>
          <h1 className="max-w-sm font-display text-4xl leading-tight">
            The back room: stock, orders and the numbers behind them.
          </h1>
          <p className="max-w-sm text-sm leading-relaxed text-paper/60">
            Everything on the storefront is driven from this console. Changes to products appear on the shop after a
            refresh, and stock is reserved the moment an order is placed.
          </p>
        </div>
        <p className="text-xs text-paper/40">Signed session cookies · 4 hour expiry · HttpOnly</p>
      </div>

      <div className="flex items-center justify-center px-4 py-14 sm:px-6">
        <div className="w-full max-w-sm space-y-6">
          <div className="space-y-1.5 lg:hidden">
            <Link to="/" className="font-display text-2xl">
              MonoDesk<span className="text-accent">.</span>
            </Link>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted">Admin</p>
            <h2 className="text-3xl">Sign in</h2>
            <p className="text-sm text-muted">Sign in with your administrator account.</p>
          </div>

          <div className="rounded-surface border border-line bg-paper-deep px-4 py-3 text-xs leading-relaxed text-muted">
            <p className="font-medium text-ink">Demo administrator</p>
            <p className="mt-1">
              This is a simulated admin login for the assessment and is not suitable for production. Demo credentials
              are documented in the project README; never use real credentials here.
            </p>
          </div>

          {error ? <ErrorNotice error={error} /> : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Field label="Email" htmlFor="email" required>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={inputClass}
                placeholder="you@example.com"
              />
            </Field>
            <Field label="Password" htmlFor="password" required>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
                placeholder="••••••••"
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={submitting}>
              Sign in
            </Button>
          </form>

          <Link
            to="/"
            className="block text-center text-xs uppercase tracking-[0.16em] text-muted underline underline-offset-4 hover:text-ink"
          >
            Back to the storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
