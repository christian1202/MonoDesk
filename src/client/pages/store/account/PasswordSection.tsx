import { useState, type FormEvent } from "react";
import { passwordMeetsRules } from "../../../../shared/password";
import { PasswordStrength } from "../../../components/PasswordStrength";
import { Alert, Button, Field, inputClass, SectionHeading } from "../../../components/ui";
import { api } from "../../../lib/api";
import { formErrorMessage, type FormFeedback } from "./form-feedback";

export function PasswordSection() {
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [passwordState, setPasswordState] = useState<FormFeedback | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    setSavingPassword(true);
    setPasswordState(null);
    if (!passwordMeetsRules(passwords.newPassword)) {
      setPasswordState({ tone: "error", message: "Your new password does not meet every rule yet." });
      setSavingPassword(false);
      return;
    }
    if (passwords.newPassword !== passwords.confirm) {
      setPasswordState({ tone: "error", message: "The new passwords do not match." });
      setSavingPassword(false);
      return;
    }
    try {
      await api("/api/auth/password", {
        method: "POST",
        body: { currentPassword: passwords.currentPassword, newPassword: passwords.newPassword },
      });
      setPasswords({ currentPassword: "", newPassword: "", confirm: "" });
      setPasswordState({ tone: "success", message: "Password updated. Other devices were signed out." });
    } catch (error) {
      setPasswordState({ tone: "error", message: formErrorMessage(error, "Could not update your password.") });
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <section className="space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-8">
      <SectionHeading title="Password" description="Changing it signs out every other device." />
      {passwordState ? <Alert tone={passwordState.tone}>{passwordState.message}</Alert> : null}
      <form className="space-y-4" onSubmit={savePassword}>
        <Field label="Current password" htmlFor="acc-current" required>
          <input
            id="acc-current"
            type="password"
            autoComplete="current-password"
            className={inputClass}
            value={passwords.currentPassword}
            onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
            required
          />
        </Field>
        <div className="space-y-2">
          <Field label="New password" htmlFor="acc-new" required>
            <input
              id="acc-new"
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              aria-describedby="password-rules"
              className={inputClass}
              value={passwords.newPassword}
              onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
              required
            />
          </Field>
          <PasswordStrength value={passwords.newPassword} />
        </div>
        <Field
          label="Confirm new password"
          htmlFor="acc-confirm"
          required
          error={
            passwords.confirm &&
            passwords.confirm !== passwords.newPassword &&
            passwords.confirm.length >= passwords.newPassword.length
              ? "Passwords do not match."
              : undefined
          }
        >
          <input
            id="acc-confirm"
            type="password"
            autoComplete="new-password"
            spellCheck={false}
            className={inputClass}
            value={passwords.confirm}
            onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })}
            required
          />
        </Field>
        <div className="border-t border-line pt-5">
          <Button type="submit" variant="secondary" loading={savingPassword} className="w-full sm:w-auto">
            Update password
          </Button>
        </div>
      </form>
    </section>
  );
}
