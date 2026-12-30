"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-gallery";

export function LocalizedNextgenGalleryAllowlistNotFound() {
  const locale = useBrowserLocale();
  return t(locale, "nextgenGallery.allowlistNotFound");
}

export function LocalizedNextgenGalleryNextGenDownloadMessage() {
  const locale = useBrowserLocale();
  return t(locale, "nextgenGallery.nextGenDownloadMessage");
}

export function LocalizedNextgenGalleryNextGenEndDate() {
  const locale = useBrowserLocale();
  return t(locale, "nextgenGallery.nextGenEndDate");
}

export function LocalizedNextgenGalleryNextGenStartDate() {
  const locale = useBrowserLocale();
  return t(locale, "nextgenGallery.nextGenStartDate");
}
