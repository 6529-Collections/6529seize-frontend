import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { Metadata } from "next";
import BlockPickerClient from "./page.client";

export default function BlockFinderPage() {
  return <BlockPickerClient />;
}

export async function generateMetadata(): Promise<Metadata> {
  return getAppMetadata({
    title: t(DEFAULT_LOCALE, "pageMetadata.blockFinder.title"),
    description: t(DEFAULT_LOCALE, "pageMetadata.blockFinder.description"),
  });
}
