/**
 * Password policy shared by the registration form, the reset form and the zod schemas.
 *
 * One rule list drives both the client meter and the server validator, so the two can never
 * disagree about what "strong enough" means.
 */

export const PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters", test: (v: string) => v.length >= 8 },
  { id: "lower", label: "One lowercase letter", test: (v: string) => /[a-z]/.test(v) },
  { id: "upper", label: "One uppercase letter", test: (v: string) => /[A-Z]/.test(v) },
  { id: "digit", label: "One number", test: (v: string) => /[0-9]/.test(v) },
  { id: "symbol", label: "One symbol (! @ # $ % & * ?)", test: (v: string) => /[^A-Za-z0-9\s]/.test(v) },
] as const;

export type PasswordRuleId = (typeof PASSWORD_RULES)[number]["id"];

/** 0 = empty, 1 = weak, 2 = fair, 3 = strong, 4 = very strong. */
export function passwordScore(value: string): 0 | 1 | 2 | 3 | 4 {
  if (!value) return 0;
  const met = PASSWORD_RULES.filter((rule) => rule.test(value)).length;
  if (value.length < 8) return 1;
  if (met <= 2) return 1;
  if (met === 3) return 2;
  if (met === 4) return 3;
  return 4;
}

/** Every rule satisfied — the server's minimum. */
export function passwordMeetsRules(value: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(value));
}

export const PASSWORD_LABELS = ["", "Weak", "Fair", "Strong", "Very strong"] as const;
export const PASSWORD_COLORS = ["", "#b3443a", "#b07b22", "#a4783f", "#3f6b52"] as const;
