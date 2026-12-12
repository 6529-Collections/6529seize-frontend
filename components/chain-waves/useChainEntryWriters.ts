"use client";

import { useContext, useMemo } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { useChainSigner } from "@/components/chain-identity/useChainSigner";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useWavesMoveWriteCheck } from "@/components/waves-move/WavesMoveScope";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { useCompetitionSignatureFor } from "@/hooks/competitions/useCompetitionSignature";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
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
  writeChainEntryEdit,
  writeChainWithdrawal,
  type ChainEntryEditReceipt,
  type ChainEntryReceipt,
  type ChainEntryStage,
  type ChainWalletPrompt,
} from "@/lib/chain-waves/entryWriters";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import { wavesMoveWriteRefusal } from "@/lib/waves-move/writeCheck";
import { invalidateCompetitionWave } from "@/services/api/competitions-api";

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
  /**
   * Edits the viewer's own entry, the one a drop is, with a create-drop
   * request's new content (rule version 17). `consent` as for an entry.
   */
  readonly editEntry: (input: {
    readonly dropId: string;
    /** The entry version the form was filled from. */
    readonly openedOn: Hex;
    readonly request: ApiCreateDropRequest;
    readonly consent: (
      fields: EntryFields,
      prompt: ChainWalletPrompt
    ) => Promise<EntryConsent | null>;
    /** The wallet signs through 6529 Desktop's browser forwarding. */
    readonly inDesktop?: boolean | undefined;
    readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
  }) => Promise<ChainEntryEditReceipt>;
}

/**
 * Entries and withdrawals on the 6529 Network once waves have moved there
 * and this build has the chain flows on; null before that, so 6529.io's
 * own requests run. The connected wallet signs each. While the page hasn't
 * confirmed the wave's part in the move, each refuses before any prompt:
 * a write is never sent to 6529.io on a guess. So does a wallet that isn't
 * one of the signed-in identity's wallets, and a proxy (`useChainSigner`).
 */
export function useChainEntryWriters(): ChainEntryWriters | null {
  const active = useChainWavesActive();
  const writeCheck = useWavesMoveWriteCheck();
  const locale = useBrowserLocale();
  const config = useContext(WagmiContext);
  const signer = useChainSigner();
  return useMemo<ChainEntryWriters | null>(() => {
    if (writeCheck !== "known") {
      const refuse = (): Promise<never> =>
        Promise.reject(wavesMoveWriteRefusal(locale, writeCheck));
      return {
        submitEntry: refuse,
        withdrawEntry: refuse,
        editEntry: refuse,
      };
    }
    if (!active || !config) {
      return null;
    }
    const connectedWallet = () => signer(config);
    return {
      // Async, so a refused wallet or a proxy is a rejection, not a throw.
      submitEntry: async (input) =>
        writeChainEntry(config, connectedWallet(), input),
      withdrawEntry: async ({ dropId }) =>
        writeChainWithdrawal(config, connectedWallet(), { dropId }),
      editEntry: async (input) =>
        writeChainEntryEdit(config, connectedWallet(), input),
    };
  }, [active, config, locale, signer, writeCheck]);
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

type SignCompetition = ReturnType<typeof useCompetitionSignatureFor>;

/**
 * The consent the wave asks for an entry's content: for a 6529.io
 * competition, its ENTRY_CREATE signature when it requires one; else the
 * drop signature the request already carries. An edit's new content takes
 * the same consent as a new entry's.
 */
const entryConsent =
  (
    competition: ApiCompetition | null,
    sign: SignCompetition,
    request: ApiCreateDropRequest,
    terms: string | null
  ) =>
  async (
    fields: EntryFields,
    prompt: ChainWalletPrompt
  ): Promise<EntryConsent | null> => {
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
  };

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
      consent: entryConsent(competition, sign, request, terms),
    });
}

export type ChainEntryEdit = (input: {
  /** The drop the entry is. */
  readonly dropId: string;
  /**
   * The entry version the form was filled from: nothing is signed once a
   * later version replaced it.
   */
  readonly openedOn: Hex;
  /** The entry's new content, as a create-drop request. */
  readonly request: ApiCreateDropRequest;
  /** The terms the author accepted, for a wave without a competition. */
  readonly terms: string | null;
  /** The wallet signs through 6529 Desktop's browser forwarding. */
  readonly inDesktop?: boolean | undefined;
  readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
}) => Promise<ChainEntryEditReceipt>;

/**
 * Edits an entry on the 6529 Network: its new content takes the consent a
 * new entry in the wave takes (entryConsent). Null unless entries go to
 * the 6529 Network now.
 */
export function useChainEntryEdit(
  competition: ApiCompetition | null
): ChainEntryEdit | null {
  const writers = useChainEntryWriters();
  const sign = useCompetitionSignatureFor(competition);
  if (!writers) {
    return null;
  }
  return ({ dropId, openedOn, request, terms, inDesktop, onStage }) =>
    writers.editEntry({
      dropId,
      openedOn,
      request,
      inDesktop,
      onStage,
      consent: entryConsent(competition, sign, request, terms),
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
