import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";

/** A Transactions route: there only where the build has the page. */
export function requireTransactionsPage(): void {
  if (!isTransactionsPageOn()) {
    notFound();
  }
}

/** A Transactions route's metadata: its title, the page's description. */
export const transactionsMetadata = (
  title: MessageKey,
  path: string
): Metadata =>
  getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, title),
      description: t(DEFAULT_LOCALE, "transactions.page.metaDescription"),
    },
    { canonicalPath: path }
  );
