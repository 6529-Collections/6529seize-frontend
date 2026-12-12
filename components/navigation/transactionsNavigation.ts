import { ArrowsRightLeftIcon } from "@heroicons/react/24/outline";

import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";

/**
 * The Transactions page's row in the menus: after 6529 AI, only where the
 * build has the page.
 */
export const TRANSACTIONS_NAVIGATION = {
  href: "/transactions",
  label: t(DEFAULT_LOCALE, "navigation.primary.transactions"),
  icon: ArrowsRightLeftIcon,
} as const;

/** Whether the menus show Transactions. */
export const showTransactionsNavigation = (): boolean => isTransactionsPageOn();

/** Whether the path is one of the Transactions pages. */
export function isTransactionsNavigationActive(pathname: string): boolean {
  return pathname === "/transactions" || pathname.startsWith("/transactions/");
}
