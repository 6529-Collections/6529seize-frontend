"use client";

import { useContext, useMemo } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useAuth } from "@/components/auth/Auth";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useWavesMoveWriteCheck } from "@/components/waves-move/WavesMoveScope";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { useCompetitionSignatureFor } from "@/hooks/competitions/useCompetitionSignature";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { apiChainId } from "@/lib/chain-waves/entryGateway";
import {
  competitionConsent,
  competitionEntryPayload,
  dropConsent,
  type EntryConsent,
  type EntryFields,
} from "@/lib/chain-waves/entryManifest";
import {
  writeChainEntry,
  writeChainWithdrawal,
  type ChainEntryReceipt,
  type ChainEntryStage,
  type ChainWalletPrompt,
} from "@/lib/chain-waves/entryWriters";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import { wavesMoveWriteRefusal } from "@/lib/waves-move/writeCheck";
import { invalidateCompetitionWave } from "@/services/api/competitions-api";
import { withWriteProgress } from "./writeProgress";

export interface ChainEntryWriters {
  /**
   * A create-drop request as an entry. `consent` returns the author's
   * signature over the entry and the terms, or null when none is asked;
   * `prompt` runs its wallet prompt.
   */
  readonly submitEntry: (input: {
    readonly request: ApiCreateDropRequest;
    readonly competitionId: string | null;
    /** The `chain_id` 6529.io's API gives the competition, when it does. */
    readonly competitionChainId?: Hex | null | undefined;
    readonly consent: (
      fields: EntryFields,
      prompt: ChainWalletPrompt
    ) => Promise<EntryConsent | null>;
    readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
  }) => Promise<ChainEntryReceipt>;
  /** Withdraws the viewer's own entry, the one a drop is. */
  readonly withdrawEntry: (input: { readonly dropId: string }) => Promise<void>;
}

/**
 * Entries and withdrawals on the 6529 Network once waves have moved there
 * and this build has the chain flows on; null before that, so 6529.io's
 * own requests run. The connected wallet signs each. While the page hasn't
 * confirmed the wave's part in the move, each refuses before any prompt:
 * a write is never sent to 6529.io on a guess.
 */
export function useChainEntryWriters(): ChainEntryWriters | null {
  const active = useChainWavesActive();
  const writeCheck = useWavesMoveWriteCheck();
  const locale = useBrowserLocale();
  const config = useContext(WagmiContext);
  const { activeProfileProxy } = useAuth();
  return useMemo<ChainEntryWriters | null>(() => {
    if (writeCheck !== "known") {
      const refuse = (): Promise<never> =>
        Promise.reject(wavesMoveWriteRefusal(locale, writeCheck));
      return { submitEntry: refuse, withdrawEntry: refuse };
    }
    if (!active || !config) {
      return null;
    }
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
      // Async, so a missing wallet or a proxy is a rejection, not a throw.
      // A toast says where each is from the wallet to the block.
      submitEntry: async (input) => {
        const wallet = connectedWallet();
        return withWriteProgress(locale, "entry", (onStage) =>
          writeChainEntry(config, wallet, {
            ...input,
            onStage: (stage) => {
              onStage(stage);
              input.onStage?.(stage);
            },
          })
        );
      },
      withdrawEntry: async ({ dropId }) => {
        const wallet = connectedWallet();
        await withWriteProgress(locale, "withdrawal", (onStage) =>
          writeChainWithdrawal(config, wallet, { dropId, onStage })
        );
      },
    };
  }, [active, activeProfileProxy, config, locale, writeCheck]);
}

export type ChainEntrySubmit = (input: {
  readonly request: ApiCreateDropRequest;
  /** The terms the author accepted, for a wave without a competition. */
  readonly terms: string | null;
  /**
   * Told while the entry is made ready, while a wallet prompt is open, and
   * once the signed entry is on its way.
   */
  readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
}) => Promise<ChainEntryReceipt>;

/**
 * Submits an entry to the 6529 Network with the consent the wave asks for:
 * for a 6529.io competition, its ENTRY_CREATE signature when it requires
 * one (the wallet signs the terms first, then SUBMISSION_CREATE); else the
 * drop signature the composer already took. Null unless entries go to the
 * 6529 Network now.
 */
export function useChainEntrySubmit(
  competition: ApiCompetition | null
): ChainEntrySubmit | null {
  const writers = useChainEntryWriters();
  const sign = useCompetitionSignatureFor(competition);
  if (!writers) {
    return null;
  }
  return ({ request, terms, onStage }) =>
    writers.submitEntry({
      request,
      competitionId: competition?.id ?? null,
      competitionChainId: apiChainId(competition),
      onStage,
      consent: async (fields, prompt) => {
        if (!competition) {
          return dropConsent(request, terms);
        }
        if (!competition.participation.signature_required) {
          return null;
        }
        const signature = await prompt(() =>
          sign("ENTRY_CREATE", competitionEntryPayload(fields), null, null)
        );
        return competitionConsent({
          signature,
          terms: competition.participation.terms ?? null,
          configVersion: competition.config_version,
          isSafeSignature: request.is_safe_signature ?? false,
        });
      },
    });
}

/**
 * Refreshes what a final entry or withdrawal changes: the wave's
 * leaderboard and decisions, and its drops; now, and again once 6529.io's
 * index has likely read the block, since it lists a native entry only
 * then.
 */
export async function invalidateChainEntryQueries(
  client: QueryClient,
  waveId: string
): Promise<void> {
  const refresh = () =>
    Promise.all([
      invalidateCompetitionWave(client, waveId),
      client.invalidateQueries({ queryKey: [QueryKey.DROPS, { waveId }] }),
      client.invalidateQueries({ queryKey: [QueryKey.DROPS_LEADERBOARD] }),
      client.invalidateQueries({ queryKey: [QueryKey.DROP] }),
    ]);
  scheduleIndexRefresh(refresh);
  await refresh();
}
