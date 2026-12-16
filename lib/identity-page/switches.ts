import { publicEnv } from "@/config/env";

/**
 * Whether this build has the Transactions page, so the Wallets tab may
 * offer Send, Claim and "Ask for $fake6529" as shortcuts into it. Off, the
 * tab shows no button that leads nowhere.
 */
export function isTransactionsPageOn(): boolean {
  return publicEnv.NEXT_PUBLIC_FEATURE_TRANSACTIONS_PAGE === "true";
}
