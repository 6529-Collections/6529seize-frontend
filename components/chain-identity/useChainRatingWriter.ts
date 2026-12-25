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
import type { ChainRatingProgress } from "./chainRatingProgress";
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

/** A block can include a rating before the network makes it final. */
export function ratingSavedToast(
  locale: SupportedLocale,
  title: string,
  onChain: boolean
): AppToastInput {
  return onChain
    ? {
        type: "success",
        title,
        description: inBlockWords(locale).detailInBlock,
      }
    : { type: "success", message: title };
}

/** A failed read must not turn an included rating into a failed write. */
export async function refreshRatings(
  onChain: boolean,
  refresh: () => Promise<unknown>
): Promise<void> {
  try {
    await refresh();
  } catch (error) {
    if (!onChain) throw error;
    // The next canonical read retries the query. Never resubmit a signed write.
  }
}

/**
 * A rating's progress toast. Its words load with the first rating, not with
 * the page; when they can't load the rating goes ahead without them.
 */
async function ratingProgress(
  locale: SupportedLocale
): Promise<ChainRatingProgress | null> {
  try {
    const { startChainRatingProgress } = await import("./chainRatingProgress");
    return startChainRatingProgress(locale);
  } catch {
    return null;
  }
}

/**
 * Writes REP and NIC on the 6529 Network once identities have moved there
 * and this build has the chain flows on; null before that, so 6529.io's own
 * rating requests run. Signs with this browser's session key when the
 * identity has one and the fee is within its cap, else with the connected
 * wallet; above the cap a toast says the fee before the wallet asks. A toast
 * follows each rating until a block holds it or it stops; the caller then
 * says how it ended. Each write, done or not, refreshes what the forms show
 * as left to give.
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
      let progress: ChainRatingProgress | null = null;
      try {
        const [ruleVersion, { writeChainRating }, started] = await Promise.all([
          fetchChainRuleVersion(queryClient),
          import("@/lib/chain-identity/ratingWriter"),
          ratingProgress(locale),
        ]);
        progress = started;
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
          onStage: started?.stage,
        });
      } finally {
        progress?.stop();
        void queryClient.invalidateQueries({
          queryKey: CHAIN_RATING_ALLOWANCE_KEY,
        });
      }
    };
  }, [active, config, queryClient, locale, setToast, signer]);
}
