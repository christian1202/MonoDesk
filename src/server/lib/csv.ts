/**
 * CSV helpers for admin exports. Cells are quoted per RFC 4180 and any value that
 * could be interpreted as a spreadsheet formula is prefixed with an apostrophe.
 */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  let text = typeof value === "boolean" ? (value ? "Yes" : "No") : String(value);
  if (FORMULA_PREFIX.test(text)) {
    text = "'" + text;
  }
  if (/[",\r\n]/.test(text)) {
    return '"' + text.replace(/"/g, '""') + '"';
  }
  return text;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(","));
  }
  // A BOM lets Excel open UTF-8 names and peso amounts correctly; CRLF is RFC 4180.
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

export function csvDownload(filename: string): string {
  return 'attachment; filename="' + filename.replace(/[^A-Za-z0-9._-]/g, "-") + '"';
}
