"use client";

import { useContext, useMemo } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useAuth } from "@/components/auth/Auth";
import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import { useWavesMoveWriteCheck } from "@/components/waves-move/WavesMoveScope";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { SupportedLocale } from "@/i18n/locales";
import {
  writeChainPollBallot,
  writeChainVote,
  writeChainWaveRating,
  type ChainVoteResult,
} from "@/lib/chain-waves/writers";
import { wavesMoveWriteRefusal } from "@/lib/waves-move/writeCheck";
import type { ChainVoteProgress } from "./chainVoteProgress";

interface ChainWavesWriters {
  /**
   * The viewer's absolute vote on the entry a drop is: "sent" once a block
   * holds it, "unchanged" when it already was the vote. A toast says where
   * it is from the wallet to the block, and says the vote is in.
   */
  readonly vote: (input: {
    readonly dropId: string;
    readonly amount: number;
  }) => Promise<ChainVoteResult>;
  /** The viewer's ballot in a drop's poll, by 6529.io option numbers. */
  readonly pollBallot: (input: {
    readonly pollId: string;
    readonly optionNumbers: readonly number[];
  }) => Promise<void>;
  /** The viewer's wave REP for a wave and category. */
  readonly waveRating: (input: {
    readonly waveId: string;
    readonly category: string;
    readonly amount: number;
  }) => Promise<void>;
}

const integer = (value: number): bigint => BigInt(Math.trunc(value));

const NO_PROGRESS: ChainVoteProgress = {
  stage: () => undefined,
  done: () => undefined,
  stop: () => undefined,
};

/**
 * A vote's progress toast. Its words load with the first vote, not with
 * the page; when they can't load the vote goes ahead without them.
 */
async function voteProgress(
  locale: SupportedLocale
): Promise<ChainVoteProgress> {
  try {
    const { startChainVoteProgress } = await import("./chainVoteProgress");
    return startChainVoteProgress(locale);
  } catch {
    return NO_PROGRESS;
  }
}

/**
 * Votes, poll ballots and wave REP on the 6529 Network once waves have moved
 * there and this build has the chain flows on; null before that, so
 * 6529.io's own requests run. Each signs with this browser's session key
 * when its grant covers the operation and the fee is within the key's cap,
 * else with the connected wallet; above the cap a toast says the fee before
 * the wallet asks. While the page hasn't confirmed the wave's part in the
 * move, each refuses before anything is signed or sent to 6529.io.
 */
export function useChainWavesWriters(): ChainWavesWriters | null {
  const active = useChainWavesActive();
  const writeCheck = useWavesMoveWriteCheck();
  const config = useContext(WagmiContext);
  const { activeProfileProxy, setToast } = useAuth();
  const locale = useBrowserLocale();
  return useMemo<ChainWavesWriters | null>(() => {
    if (writeCheck !== "known") {
      const refuse = (): Promise<never> =>
        Promise.reject(wavesMoveWriteRefusal(locale, writeCheck));
      return { vote: refuse, pollBallot: refuse, waveRating: refuse };
    }
    if (!active || !config) {
      return null;
    }
    const onWalletFee = (maxFee: bigint) =>
      setToast({
        message: t(locale, "chainIdentity.action.walletFee", {
          amount: formatFake6529(locale, maxFee, true),
        }),
        type: "warning",
      });
    const connectedWallet = (): Hex => {
      if (activeProfileProxy) {
        throw new ChainOperationError(
          "signer_mismatch",
          "A proxy can't act on the 6529 Network. Switch back to your own profile."
        );
      }
      const wallet = getAccount(config).address;
      if (!wallet) {
        throw new ChainOperationError(
          "signer_mismatch",
          "Connect your wallet to act on the 6529 Network."
        );
      }
      return wallet;
    };
    return {
      vote: async ({ dropId, amount }) => {
        const wallet = connectedWallet();
        const progress = await voteProgress(locale);
        let result: ChainVoteResult;
        try {
          result = await writeChainVote(config, wallet, {
            dropId,
            amount: integer(amount),
            onWalletFee,
            onStage: progress.stage,
          });
        } catch (error) {
          progress.stop();
          throw error;
        }
        // The vote is in: its toast never turns that into a failure.
        try {
          progress.done(result, dropId, Number(integer(amount)));
        } catch {
          // No toast.
        }
        return result;
      },
      pollBallot: ({ pollId, optionNumbers }) =>
        writeChainPollBallot(config, connectedWallet(), {
          pollId,
          optionNumbers,
          onWalletFee,
        }),
      waveRating: ({ waveId, category, amount }) =>
        writeChainWaveRating(config, connectedWallet(), {
          waveId,
          category,
          value: integer(amount),
          onWalletFee,
        }),
    };
  }, [active, activeProfileProxy, config, locale, setToast, writeCheck]);
}
