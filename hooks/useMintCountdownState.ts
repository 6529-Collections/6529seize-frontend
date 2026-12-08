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
  canMintInBrowser?: boolean;
  contract: string;
  chainId: number;
  abi?: Abi | undefined;
}

export function useMintCountdownState(
  nftId: number,
  opts: UseMintCountdownStateOptions
): MintCountdownState {
  const [errorFromCallback, setErrorFromCallback] = useState(false);
  const {
    contract,
    chainId,
    abi = MEMES_MANIFOLD_PROXY_ABI,
    hideMintBtn,
    canMintInBrowser = false,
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

  const showMintBtn = !hideMintBtn && (canMintInBrowser || !hideNftPurchasing);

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
          title: `${nextPhase.name} Starts In`,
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
        title: `${phaseName} ${isUpcoming ? "Starts In" : "Ends In"}`,
        targetDate: isUpcoming
          ? manifoldClaim.startDate
          : manifoldClaim.endDate,
        showAllowlistInfo: manifoldClaim.phase === ManifoldPhase.ALLOWLIST,
        showMintBtn,
        isActive: !isUpcoming,
      },
    };
  }, [manifoldClaim, isError, now, showMintBtn]);
}
