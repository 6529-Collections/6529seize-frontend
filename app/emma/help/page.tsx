import type { Metadata } from "next";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import EmmaHelpContent from "./EmmaHelpContent";

export default function EmmaHelpPage() {
  return <EmmaHelpContent />;
}

export function generateMetadata(): Metadata {
  return getAppMetadata({
    title: t(DEFAULT_LOCALE, "emma.helpTitle"),
    description: t(DEFAULT_LOCALE, "emma.about"),
  });
}
