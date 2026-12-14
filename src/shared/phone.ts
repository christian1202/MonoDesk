import { COUNTRIES, byCode, type Country } from "./countries";

/** Digits only, strip a local trunk zero, prefix the dial code. */
export function toE164(dial: string, national: string): string {
  const digits = national.replace(/\D/g, "").replace(/^0+/, "");
  return "+" + dial.replace(/\D/g, "") + digits;
}

/**
 * Live check that does not block typing: letters simply mean nothing, so pasting
 * "+1 (415) 555-0132" into a US field works. Only the digit count is enforced,
 * which is the one thing that actually differs between countries.
 */
export function phoneError(country: Country, national: string): string | null {
  const digits = national.replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return "Enter a phone number";
  if (digits.length < country.nsnMin || digits.length > country.nsnMax) {
    const range = country.nsnMin === country.nsnMax ? String(country.nsnMin) : `${country.nsnMin}-${country.nsnMax}`;
    return `${country.name} numbers need ${range} digits, for example ${country.example}`;
  }
  return null;
}

/** Split a stored E.164 value back into the country and the national part for editing. */
export function splitE164(value: string | null | undefined): { country: Country; national: string } {
  const fallback = byCode("PH");
  if (!value) return { country: fallback, national: "" };
  const digits = value.replace(/\D/g, "");
  // Longest dial code first so +1 and +63 do not shadow +1 242 style codes.
  const match = [...COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => digits.startsWith(c.dial) && digits.length > c.dial.length);
  if (!match) return { country: fallback, national: digits };
  return { country: match, national: digits.slice(match.dial.length) };
}

/** Display a stored number without destroying it: national groups in threes. */
export function formatPhoneDisplay(value: string): string {
  const { country, national } = splitE164(value);
  if (!national) return value;
  if (national.length === 10) {
    return `+${country.dial} ${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6)}`;
  }
  const groups = national.match(/.{1,3}/g) ?? [national];
  return `+${country.dial} ${groups.join(" ")}`;
}
