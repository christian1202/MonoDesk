import { PASSWORD_COLORS, PASSWORD_LABELS, PASSWORD_RULES, passwordScore } from "../../shared/password";
import { cx } from "./ui";

/**
 * Four segments, not a smooth bar: people count segments. The label and the rule list both
 * mirror src/shared/password.ts, which the server validates with, so nothing can drift.
 */
export function PasswordStrength({ value, id = "password-rules" }: { value: string; id?: string }) {
  const score = passwordScore(value);
  if (!value) return null;

  return (
    <div className="space-y-2 pt-1" id={id}>
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={cx("h-1 flex-1 rounded-pill transition-colors duration-200", step > score && "bg-paper-deep")}
              style={step <= score ? { backgroundColor: PASSWORD_COLORS[score] } : undefined}
            />
          ))}
        </div>
        <span
          className="w-20 shrink-0 text-right text-xs font-medium"
          style={{ color: PASSWORD_COLORS[score] }}
          aria-live="polite"
        >
          {PASSWORD_LABELS[score]}
        </span>
      </div>
      <ul className="grid grid-cols-1 gap-1 text-xs xs:grid-cols-2">
        {PASSWORD_RULES.map((rule) => {
          const met = rule.test(value);
          return (
            <li key={rule.id} className={cx("flex items-center gap-1.5", met ? "text-[#3f6b52]" : "text-muted")}>
              <span aria-hidden="true">{met ? "✓" : "○"}</span>
              {rule.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
