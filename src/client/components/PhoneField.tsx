import { COUNTRIES, byCode } from "../../shared/countries";
import { cx } from "./ui";

// Both halves of the control share this, so their text, height and focus treatment match
// the single-border inputs elsewhere on the site.
const SEGMENT =
  "h-11 border-0 bg-transparent text-base text-ink outline-none placeholder:text-muted/70 " +
  "focus:ring-0 disabled:cursor-not-allowed disabled:bg-paper-deep sm:h-10 sm:text-sm";

interface PhoneFieldProps {
  /** ISO country code that owns the dial prefix. */
  countryCode: string;
  onCountryCodeChange: (code: string) => void;
  /** The national part as typed, punctuation and all. */
  national: string;
  onNationalChange: (value: string) => void;
  error?: string;
  id?: string;
  name?: string;
  describedBy?: string;
  onBlur?: () => void;
}

/**
 * One fused control: dial-code select on the left, national number on the right.
 * The country list drives the placeholder, so a US visitor sees the US example instead
 * of a Manila number they cannot use.
 */
export function PhoneField({
  countryCode,
  onCountryCodeChange,
  national,
  onNationalChange,
  error,
  id = "contactNumber",
  name = "contactNumber",
  describedBy,
  onBlur,
}: PhoneFieldProps) {
  const country = byCode(countryCode);
  // One control, not two: the group owns the border, radius and focus ring, and the
  // segments drop their own so a focus ring or a long number cannot spill past the edge.
  return (
    <div
      className={cx(
        "flex w-full items-stretch overflow-hidden rounded-control border bg-surface " +
          "transition-[border-color,box-shadow] duration-150",
        error
          ? "border-[#b3443a]"
          : "border-line-strong hover:border-ink/30 focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/20",
      )}
    >
      <select
        aria-label="Country calling code"
        autoComplete="tel-country-code"
        className={cx(
          SEGMENT,
          "w-[6.5rem] min-w-0 shrink-0 cursor-pointer appearance-none bg-no-repeat pl-3.5 pr-8",
          "bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%228%22 viewBox=%220 0 12 8%22><path d=%22M1 1.5 6 6.5l5-5%22 fill=%22none%22 stroke=%22%236d7076%22 stroke-width=%221.5%22 stroke-linecap=%22round%22/></svg>')] " +
            "bg-[position:right_0.75rem_center]",
        )}
        value={country.code}
        onChange={(event) => onCountryCodeChange(event.target.value)}
      >
        {COUNTRIES.map((entry) => (
          <option key={entry.code} value={entry.code}>
            {entry.code} +{entry.dial}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="w-px shrink-0 self-stretch bg-line" />
      <input
        id={id}
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={cx(SEGMENT, "min-w-0 flex-1 px-3.5")}
        placeholder={country.example}
        value={national}
        onChange={(event) => onNationalChange(event.target.value)}
        onBlur={onBlur}
      />
    </div>
  );
}
