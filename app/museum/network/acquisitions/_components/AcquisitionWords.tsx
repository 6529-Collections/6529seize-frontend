"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  formatEthExact,
  paymentCountText,
  selectedCountText,
  shortArtistList,
} from "./acquisitionData";
import "@/i18n/namespaces/museum-catalogue";

export function SelectedWorks({ count }: Readonly<{ count: number }>) {
  return selectedCountText(useBrowserLocale(), count);
}

export function ArtistNames({ names }: Readonly<{ names: readonly string[] }>) {
  return shortArtistList(useBrowserLocale(), names);
}

export function Amount({ wei }: Readonly<{ wei: string | null }>) {
  return formatEthExact(useBrowserLocale(), wei);
}

export function PaymentCount({
  step,
  size,
  payments,
}: Readonly<{
  step: Parameters<typeof paymentCountText>[1];
  size: number;
  payments: Parameters<typeof paymentCountText>[3];
}>) {
  return paymentCountText(useBrowserLocale(), step, size, payments);
}
