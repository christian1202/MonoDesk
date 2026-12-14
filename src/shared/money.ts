/**
 * Money is stored and transported as integer centavos (1 PHP = 100 centavos).
 * No floating point arithmetic is ever used for money.
 */

export const CURRENCY_CODE = "PHP";

/** Formats centavos as "PHP 1,299.50". */
export function formatCentavos(centavos: number): string {
  return `PHP ${formatAmount(centavos)}`;
}

/** Formats centavos as "1,299.50" (no currency prefix). */
export function formatAmount(centavos: number): string {
  const safe = Math.trunc(centavos);
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const pesos = Math.floor(abs / 100);
  const cents = abs % 100;
  const grouped = String(pesos).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${grouped}.${String(cents).padStart(2, "0")}`;
}

/** Unit price × positive integer quantity, exact. */
export function lineTotalCentavos(unitPriceCentavos: number, quantity: number): number {
  if (!Number.isInteger(unitPriceCentavos) || !Number.isInteger(quantity)) {
    throw new Error("Money math requires integers");
  }
  if (quantity < 1) throw new Error("Quantity must be a positive whole number");
  return unitPriceCentavos * quantity;
}

/** Exact integer sum. */
export function sumCentavos(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    if (!Number.isInteger(value)) throw new Error("Money math requires integers");
    total += value;
  }
  return total;
}

/**
 * Parses a human-entered peso amount ("325.5", "1,299.00", " PHP 85.50 ") into centavos.
 * Returns null when the input is not a valid amount with at most two decimals.
 */
export function parsePesoInputToCentavos(input: string): number | null {
  const cleaned = input.replace(/php/gi, "").replace(/[,\s]/g, "").trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [pesos, cents = ""] = cleaned.split(".");
  const centavos = Number(pesos) * 100 + Number(cents.padEnd(2, "0"));
  return Number.isSafeInteger(centavos) ? centavos : null;
}

/** Renders centavos for an editable peso input ("325.50"). */
export function centavosToInput(centavos: number): string {
  return formatAmount(centavos).replace(/,/g, "");
}
