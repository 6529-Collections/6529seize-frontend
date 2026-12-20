"use client";

import { useCallback, useMemo, useState } from "react";
import { MEMES_MANIFOLD_PROXY_ABI } from "@/abis/abis";
import { MANIFOLD_LAZY_CLAIM_CONTRACT } from "@/constants/constants";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useVisibleInterval } from "@/hooks/usePageVisibility";
import {
  ManifoldClaimStatus,
  ManifoldPhase,
  useManifoldClaim,
} from "@/hooks/useManifoldClaim";
import { formatMintPhaseName } from "@/helpers/manifold-display-helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { Time } from "@/helpers/time";
import type { Abi } from "viem";

export interface CountdownData {
  readonly title: string;
  readonly targetDate: number;
  readonly showAllowlistInfo: boolean;
  readonly showMintBtn: boolean;
  readonly isActive: boolean;
}

export type MintCountdownState =
  | { type: "loading" }
  | { type: "error" }
  | { type: "sold_out" }
  | { type: "finalized" }
  | { type: "countdown"; countdown: CountdownData };

interface UseMintCountdownStateOptions {
  hideMintBtn?: boolean | undefined;
  contract: string;
  chainId: number;
  abi?: Abi | undefined;
}

export function useMintCountdownState(
  nftId: number,
  opts: UseMintCountdownStateOptions
): MintCountdownState {
  const locale = useBrowserLocale();
  const [errorFromCallback, setErrorFromCallback] = useState(false);
  const {
    contract,
    chainId,
    abi = MEMES_MANIFOLD_PROXY_ABI,
    hideMintBtn,
  } = opts;

  // Reset error state when nftId changes (during render, not in effect)
  const [prevNftId, setPrevNftId] = useState(nftId);
  if (nftId !== prevNftId) {
    setPrevNftId(nftId);
    setErrorFromCallback(false);
  }

  const handleManifoldClaimError = useCallback(() => {
    setErrorFromCallback(true);
  }, []);

  const { claim: manifoldClaim } = useManifoldClaim({
    chainId,
    contract,
    proxy: MANIFOLD_LAZY_CLAIM_CONTRACT,
    abi,
    identifier: nftId,
    onError: handleManifoldClaimError,
  });

  // Derive error state: callback fired AND (no data OR data has error)
  const isError =
    errorFromCallback && (!manifoldClaim || manifoldClaim.isError);

  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const [now, setNow] = useState(() => Time.now());

  const showMintBtn = !hideMintBtn && !hideNftPurchasing;

  useVisibleInterval(() => setNow(Time.now()), 1000);

  return useMemo((): MintCountdownState => {
    if (isError) {
      return { type: "error" };
    }

    if (!manifoldClaim) {
      return { type: "loading" };
    }

    if (manifoldClaim.isSoldOut) {
      return { type: "sold_out" };
    }

    if (
      manifoldClaim.isFinalized &&
      !manifoldClaim.isDropComplete &&
      manifoldClaim.nextMemePhase
    ) {
      const nextPhase = manifoldClaim.nextMemePhase;
      const hasReachedNextPhaseStart = !now.lt(nextPhase.start);

      return {
        type: "countdown",
        countdown: {
          title: t(locale, "home.nowMinting.countdown.startsIn", {
            phase: formatMintPhaseName(locale, nextPhase.name),
          }),
          targetDate: nextPhase.start.toSeconds(),
          showAllowlistInfo: nextPhase.type === ManifoldPhase.ALLOWLIST,
          showMintBtn: showMintBtn && !hasReachedNextPhaseStart,
          isActive: false,
        },
      };
    }

    if (manifoldClaim.isDropComplete) {
      return { type: "finalized" };
    }

    const phaseName =
      manifoldClaim.phase === ManifoldPhase.ALLOWLIST && manifoldClaim.memePhase
        ? manifoldClaim.memePhase.name
        : manifoldClaim.phase;

    const isUpcoming = manifoldClaim.status === ManifoldClaimStatus.UPCOMING;

    return {
      type: "countdown",
      countdown: {
        title: t(
          locale,
          isUpcoming
            ? "home.nowMinting.countdown.startsIn"
            : "home.nowMinting.countdown.endsIn",
          { phase: formatMintPhaseName(locale, phaseName) }
        ),
        targetDate: isUpcoming
          ? manifoldClaim.startDate
          : manifoldClaim.endDate,
        showAllowlistInfo: manifoldClaim.phase === ManifoldPhase.ALLOWLIST,
        showMintBtn,
        isActive: !isUpcoming,
      },
    };
  }, [locale, manifoldClaim, isError, now, showMintBtn]);
}
