/**
 * What the identity page's chain reads share: the head of the chain to read
 * at, and readers for the gateway's loosely typed values.
 */

export const HEAD = { at: "head" } as const;

export const lower = (value: string) => value.toLowerCase();

export const asNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
};

export const asText = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/** A base-unit integer as a decimal string with `decimals` places, trimmed. */
export function unitsToDecimal(raw: unknown, decimals: number): string {
  const text =
    typeof raw === "string" || typeof raw === "number" ? `${raw}` : "";
  if (!/^\d+$/.test(text)) {
    return "0";
  }
  if (decimals <= 0) {
    return text.replace(/^0+(?=\d)/, "");
  }
  const padded = text.padStart(decimals + 1, "0");
  const whole = padded.slice(0, -decimals).replace(/^0+(?=\d)/, "");
  const fraction = padded.slice(-decimals).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}
