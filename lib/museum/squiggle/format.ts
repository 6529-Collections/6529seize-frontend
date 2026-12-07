import { museumDate } from "@/components/museum/catalogue/museumDate";

/** "15 January 2021": a mint's UTC day, as the Museum writes dates. */
export function unixDay(unix: number): string {
  return museumDate(new Date(unix * 1000).toISOString()) ?? "";
}

/** "09:50:07 UTC". */
export function unixTime(unix: number): string {
  return `${new Date(unix * 1000).toISOString().slice(11, 19)} UTC`;
}

/** `YYYY-MM-DD` of a UTC instant. */
export function unixIsoDay(unix: number): string {
  return new Date(unix * 1000).toISOString().slice(0, 10);
}

/** An amount in wei as ether, exact, without trailing zeros: "0.035". */
export function etherFromWei(wei: string): string {
  const value = BigInt(wei);
  const whole = value / 10n ** 18n;
  const fraction = (value % 10n ** 18n).toString().padStart(18, "0");
  const trimmed = fraction.replace(/0+$/u, "");
  return trimmed === "" ? whole.toString() : `${whole}.${trimmed}`;
}

/** `0x1234…cdef`, for an address or hash shown in a narrow space. */
export function shortHex(value: string, head = 6, tail = 4): string {
  return value.length <= head + tail + 1
    ? value
    : `${value.slice(0, head)}…${value.slice(-tail)}`;
}
