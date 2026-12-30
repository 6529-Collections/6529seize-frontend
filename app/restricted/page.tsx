import RestrictedPageClient from "./page.client";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { Metadata } from "next";

export default function RestrictedPage() {
  return <RestrictedPageClient />;
}

export async function generateMetadata(): Promise<Metadata> {
  return getAppMetadata({
    title: t(DEFAULT_LOCALE, "interface.restrictedPageTitle"),
  });
}
