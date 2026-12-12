import { publicEnv } from "@/config/env";

/**
 * Whether the identity page leaves out xTDH: its header figure and its tab.
 * Only the identity page's render fixtures set it; every build leaves xTDH
 * where it is today.
 */
export function isIdentityPageXtdhHidden(): boolean {
  return publicEnv.NEXT_PUBLIC_IDENTITY_PAGE_HIDE_XTDH === "true";
}

/**
 * Whether this build has the Transactions page, so the Wallets tab may
 * offer Send, Claim and "Ask for $fake6529" as shortcuts into it. Off, the
 * tab shows no button that leads nowhere.
 */
export function isTransactionsPageOn(): boolean {
  return publicEnv.NEXT_PUBLIC_FEATURE_TRANSACTIONS_PAGE === "true";
}
