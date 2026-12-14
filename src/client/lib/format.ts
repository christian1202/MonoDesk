import { formatCentavos } from "../../shared/money";

export { formatCentavos };

const DATE_FORMAT = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Manila",
});

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "-" : DATE_FORMAT.format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "-" : DATE_TIME_FORMAT.format(date);
}

/** "3 items" / "1 item" without the awkward pluralisation. */
export function pluralise(count: number, singular: string, plural = singular + "s"): string {
  return count === 1 ? count + " " + singular : count + " " + plural;
}
