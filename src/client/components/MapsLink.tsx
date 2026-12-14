import { cx } from "./ui";
import { GoogleMapsIcon } from "./icons";

/** Google Maps search URL for a free-text postal address. */
export function mapsUrl(address: string, country?: string): string {
  const query = [address.trim(), country?.trim()].filter(Boolean).join(", ");
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
}

/**
 * Opens the given address in Google Maps in a new tab. Renders nothing until
 * the visitor has typed something worth searching for.
 */
export function MapsLink({
  address,
  country,
  label = "Find on Google Maps",
  className,
}: {
  address: string;
  country?: string;
  label?: string;
  className?: string;
}) {
  const trimmed = address.trim();
  if (!trimmed) {
    return null;
  }
  return (
    <a
      href={mapsUrl(trimmed, country)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label + " (opens in a new tab)"}
      className={cx(
        "inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-ink/40 hover:bg-paper-deep sm:min-h-8",
        className,
      )}
    >
      <GoogleMapsIcon className="size-4 shrink-0" />
      {label}
    </a>
  );
}
