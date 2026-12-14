import { COUNTRIES, byCode } from "../../shared/countries";
import { cx, inputClass, selectClass } from "./ui";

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
}: PhoneFieldProps) {
  const country = byCode(countryCode);
  return (
    <div className="flex">
      <select
        aria-label="Country calling code"
        autoComplete="tel-country-code"
        className={cx(selectClass, "w-[6.75rem] shrink-0 rounded-r-none pl-3 pr-7")}
        value={country.code}
        onChange={(event) => onCountryCodeChange(event.target.value)}
      >
        {COUNTRIES.map((entry) => (
          <option key={entry.code} value={entry.code}>
            {entry.code} +{entry.dial}
          </option>
        ))}
      </select>
      <input
        id={id}
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={cx(inputClass, "rounded-l-none", error && "border-[#b3443a] hover:border-[#b3443a] focus:border-[#b3443a] focus:ring-[#b3443a]/15")}
        placeholder={country.example}
        value={national}
        onChange={(event) => onNationalChange(event.target.value)}
      />
    </div>
  );
}
