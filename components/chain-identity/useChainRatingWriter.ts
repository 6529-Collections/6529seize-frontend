"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useContext, useMemo } from "react";
import { WagmiContext } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { formatFake6529 } from "./chainAmount";
import { fetchChainRuleVersion } from "./chainRuleVersion";
import {
  CHAIN_RATING_ALLOWANCE_KEY,
  chainRatingTargetOf,
} from "./useChainRatingAllowance";
import { useChainSigner } from "./useChainSigner";

interface ChainRatingInput {
  readonly matter: "REP" | "NIC";
  readonly profile: ApiIdentity;
  readonly category: string | null;
  readonly amount: number;
}

type ChainRatingWriter = (input: ChainRatingInput) => Promise<void>;

/**
 * The toast for a REP or NIC change that went in. On the 6529 Network
 * (`onChain`) a block holds it with its result OK, and its block is final
 * in a few minutes; 6529.io's REP and NIC lists show it once it is final,
 * so the toast says both under `title`, as for an entry: until then the
 * lists still show the old rating.
 */
export function ratingSavedToast(
  locale: SupportedLocale,
  title: string,
  onChain: boolean
): AppToastInput {
  return onChain
    ? { type: "success", title, description: inBlockWords(locale).entryNote }
    : { type: "success", message: title };
}

/**
 * Refreshes what 6529.io shows of REP and NIC after a change. On the 6529
 * Network (`onChain`) 6529.io's index has the change once its block is
 * final and read, so the refresh waits for that (`scheduleIndexRefresh`,
 * loaded with the first rating); one now would show the old ratings.
 * Otherwise, or when the wait doesn't load, it runs now.
 */
export async function refreshRatings(
  onChain: boolean,
  refresh: () => Promise<unknown>
): Promise<void> {
  if (onChain) {
    try {
      const { scheduleIndexRefresh } =
        await import("@/lib/chain-waves/optimistic");
      scheduleIndexRefresh(refresh);
      return;
    } catch {
      // The next natural refetch has whatever this one misses.
    }
  }
  await refresh();
}

/**
 * Writes REP and NIC on the 6529 Network once identities have moved there
 * and this build has the chain flows on; null before that, so 6529.io's own
 * rating requests run. Signs with this browser's session key when the
 * identity has one and the fee is within its cap, else with the connected
 * wallet; above the cap a toast says the fee before the wallet asks. Each
 * write, done or not, refreshes what the forms show as left to give.
 * The wallet must be one of the signed-in identity's wallets, and a proxy
 * can't rate there (`useChainSigner`): nothing is read or signed otherwise.
 * The writer (ratingWriter.ts) loads with the first rating, so the pages
 * with a rating button don't carry it.
 */
export function useChainRatingWriter(): ChainRatingWriter | null {
  const active = useChainIdentityActive();
  const config = useContext(WagmiContext);
  const queryClient = useQueryClient();
  const locale = useBrowserLocale();
  const { setToast } = useAuth();
  const signer = useChainSigner();
  return useMemo(() => {
    if (!active || !config) {
      return null;
    }
    return async ({ matter, profile, category, amount }) => {
      const wallet = signer(config);
      try {
        const [ruleVersion, { writeChainRating }] = await Promise.all([
          fetchChainRuleVersion(queryClient),
          import("@/lib/chain-identity/ratingWriter"),
        ]);
        await writeChainRating(config, wallet, {
          ruleVersion,
          matter,
          target: chainRatingTargetOf(profile),
          category: matter === "REP" ? category : null,
          value: BigInt(Math.trunc(amount)),
          onWalletFee: (maxFee) =>
            setToast({
              message: t(locale, "chainIdentity.rating.walletFee", {
                amount: formatFake6529(locale, maxFee, true),
              }),
              type: "warning",
            }),
        });
      } finally {
        void queryClient.invalidateQueries({
          queryKey: CHAIN_RATING_ALLOWANCE_KEY,
        });
      }
    };
  }, [active, config, queryClient, locale, setToast, signer]);
}
