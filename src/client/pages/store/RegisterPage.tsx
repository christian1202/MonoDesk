import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { AccountUser } from "../../../shared/dto";
import { AuthLayout } from "../../components/AuthLayout";
import { Alert, Button, Field, inputClass } from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/auth";

export function RegisterPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: "", email: "", password: "", contactNumber: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    setMessage(null);
    try {
      const body = await api<{ user: AccountUser }>("/api/auth/register", {
        method: "POST",
        body: { ...form, remember: true },
      });
      setUser(body.user);
      navigate("/account", { replace: true });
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
      eyebrow="Create account"
      title="Two minutes, then it is yours."
      description="An account keeps your delivery address on hand and collects every order in one place."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-ink underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted">Join MonoDesk</p>
          <h2 className="mt-2 font-display text-2xl">Create your account</h2>
        </div>

        {message ? <Alert tone="error">{message}</Alert> : null}

        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <Field label="Full name" htmlFor="name" error={errors.name} required>
            <input
              id="name"
              name="name"
              autoComplete="name"
              className={inputClass}
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="Marisol Aguilar"
              required
            />
          </Field>

          <Field label="Email" htmlFor="email" error={errors.email} required>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              className={inputClass}
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
              placeholder="you@example.com"
              required
            />
          </Field>

          <Field
            label="Password"
            htmlFor="password"
            error={errors.password}
            hint="At least 8 characters, with a letter and a number."
            required
          >
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              value={form.password}
              onChange={(event) => update("password", event.target.value)}
              required
            />
          </Field>

          <Field label="Mobile number" htmlFor="contactNumber" error={errors.contactNumber} hint="Optional, used for delivery updates.">
            <input
              id="contactNumber"
              name="contactNumber"
              autoComplete="tel"
              className={inputClass}
              value={form.contactNumber}
              onChange={(event) => update("contactNumber", event.target.value)}
              placeholder="+63 917 000 0000"
            />
          </Field>

          <Button type="submit" size="lg" className="w-full" loading={submitting}>
            Create account
          </Button>
        </form>

        <p className="text-xs leading-relaxed text-muted">
          By creating an account you agree to the demo store terms. This is an assessment build, so no payment details
          are ever collected.
        </p>
      </div>
    </AuthLayout>
  );
}
