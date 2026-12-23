"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { clockTime, etherAmount, unixTime } from "@/lib/museum/squiggle/format";

export function SquiggleEther({ amount }: Readonly<{ amount: string }>) {
  return etherAmount(amount, useBrowserLocale());
}

export function SquiggleTime({
  unix,
  inUtcColumn = false,
}: Readonly<{ unix: number; inUtcColumn?: boolean }>) {
  const locale = useBrowserLocale();
  return inUtcColumn ? clockTime(unix, locale) : unixTime(unix, locale);
}
