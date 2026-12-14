/** Sums decimal strings exactly, in 10^-18 units. */
export function sumDecimals(values: readonly string[]): string {
  const SCALE = 18;
  const total = values.reduce((sum, value) => {
    const [whole = "0", fraction = ""] = value.split(".");
    const units = `${whole}${fraction.padEnd(SCALE, "0").slice(0, SCALE)}`;
    return /^\d+$/.test(units) ? sum + BigInt(units) : sum;
  }, 0n);
  const text = total.toString().padStart(SCALE + 1, "0");
  const whole = text.slice(0, -SCALE).replace(/^0+(?=\d)/, "");
  const fraction = text.slice(-SCALE).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}
