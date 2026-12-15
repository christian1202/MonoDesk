import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { AccountUser } from "../../../shared/dto";
import { byCode } from "../../../shared/countries";
import { PASSWORD_RULES, passwordMeetsRules } from "../../../shared/password";
import { phoneError, toE164 } from "../../../shared/phone";
import { AuthLayout } from "../../components/AuthLayout";
import { PasswordStrength } from "../../components/PasswordStrength";
import { PhoneField } from "../../components/PhoneField";
import { Alert, Button, cx, Eyebrow, Field, inputClass, invalidClass, linkClass } from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/auth";

export function RegisterPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", national: "" });
  const [countryCode, setCountryCode] = useState("PH");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const mismatch = form.confirm.length > 0 && form.confirm !== form.password;
  /** Only complain about the confirmation once the visitor has finished typing it. */
  const showMismatch = mismatch && form.confirm.length >= form.password.length;

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);

    const next: Record<string, string> = {};
    if (!passwordMeetsRules(form.password)) {
      next.password = "Your password does not meet every rule yet.";
    }
    if (form.confirm !== form.password) {
      next.confirm = "Passwords do not match.";
    }
    const phoneProblem = form.national.trim() ? phoneError(byCode(countryCode), form.national) : null;
    if (phoneProblem) next.contactNumber = phoneProblem;
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const body = await api<{ user: AccountUser }>("/api/auth/register", {
        method: "POST",
        body: {
          name: form.name,
          email: form.email,
          password: form.password,
          contactNumber: form.national.trim() ? toE164(byCode(countryCode).dial, form.national) : undefined,
          deliveryCountry: countryCode,
          remember: true,
        },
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
          <Link to="/login" className={cx("font-medium text-ink", linkClass)}>
            Sign in
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        <div className="space-y-2">
          <Eyebrow>Join MonoDesk</Eyebrow>
          <h2 className="font-display text-2xl leading-tight">Create your account</h2>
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

          <Field label="Password" htmlFor="password" error={errors.password} required>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              aria-describedby="password-rules"
              className={errors.password ? `${inputClass} ${invalidClass}` : inputClass}
              value={form.password}
              onChange={(event) => update("password", event.target.value)}
              required
            />
            <PasswordStrength value={form.password} />
          </Field>

          <Field
            label="Confirm password"
            htmlFor="confirmPassword"
            error={showMismatch ? "Passwords do not match." : undefined}
            required
          >
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              className={showMismatch ? `${inputClass} ${invalidClass}` : inputClass}
              value={form.confirm}
              onChange={(event) => update("confirm", event.target.value)}
              required
            />
          </Field>

          <Field
            label="Phone number"
            htmlFor="contactNumber"
            error={errors.contactNumber}
            hint="Any country. Used for delivery updates only."
          >
            <PhoneField
              countryCode={countryCode}
              onCountryCodeChange={setCountryCode}
              national={form.national}
              onNationalChange={(value) => update("national", value)}
              error={errors.contactNumber}
            />
          </Field>

          <p className="text-xs leading-relaxed text-muted">
            Passwords need {PASSWORD_RULES.length} things:{" "}
            {PASSWORD_RULES.map((rule) => rule.label.toLowerCase()).join(", ")}.
          </p>

          <Button type="submit" size="lg" className="w-full" loading={submitting}>
            Create account
          </Button>
        </form>

        <p className="text-xs leading-relaxed text-muted">
          By creating an account you agree to the{" "}
          <Link to="/terms" className={linkClass}>
            Terms & Conditions
          </Link>
          . This is an assessment build, so no payment details are ever collected.
        </p>
      </div>
    </AuthLayout>
  );
}
