"use client";

import "@/i18n/namespaces/entry-edit";
import { useQueryClient } from "@tanstack/react-query";
import { useContext } from "react";
import type { Hex } from "viem";
import { ChainEntryEditOpenedOn } from "@/components/chain-waves/ChainEntryEditOpenedOn";
import { chainEntryEditRoute } from "@/components/chain-waves/chainEntryEditRoute";
import { EDIT_WORDS } from "@/components/chain-waves/chainEntryEditWords";
import { chainWriteFailure } from "@/components/chain-waves/chainWavesErrorMessage";
import {
  invalidateChainEntryQueries,
  useChainEntryEdit,
  useChainEntrySubmit,
  type ChainEntryEdit,
  type ChainEntrySubmit,
} from "@/components/chain-waves/useChainEntryWriters";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import type { ApiDropMetadata } from "@/generated/models/ApiDropMetadata";
import type { CompetitionEntryEditTarget } from "@/hooks/competitions/useCompetitionEntrySubmit";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  ChainEntryPendingError,
  type ChainEntryReceipt,
} from "@/lib/chain-waves/entryWriters";
import { heldEntryIn } from "@/lib/chain-waves/heldWrites";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { followedInBlock, resumeInBlock } from "@/lib/chain-waves/inBlockWatch";
import { getWalletAddress } from "@/services/auth/auth.utils";
import type { SubmissionPhase } from "../ui/SubmissionProgress";
import { toChainWalletSigningError } from "../utils/submissionSigningOutcome";
import {
  ACTIVE_WALLET_CHANGED_ERROR,
  chainEntryFailure,
} from "./artworkSubmissionFailures";

/**
 * An artwork the 6529 Network took as an entry. 6529.io lists it once its
 * index reads it from the chain, so there is no 6529.io drop yet.
 */
export interface ChainSubmittedArtwork {
  readonly chainEntry: ChainEntryReceipt;
  readonly title: string | null;
  readonly metadata: ApiDropMetadata[];
  /** Sent, but in no block when the wait ended: it may still land. */
  readonly pending: boolean;
}

type Locale = ReturnType<typeof useBrowserLocale>;

/**
 * Phase transition callback type
 */
export interface PhaseChangeCallbacks {
  onPhaseChange?:
    | ((phase: SubmissionPhase, error?: string) => void)
    | undefined;
}

/**
 * Sends an entry to the 6529 Network. The consent and the entry carry the
 * artist's own wallet signatures; no 6529.io sign-in is needed to send them.
 */
export async function sendChainEntry({
  submitChainEntry,
  data,
  signerAddress,
  callbacks,
  locale,
  updatePhase,
  queryClient,
}: {
  readonly submitChainEntry: ChainEntrySubmit;
  readonly data: ApiCreateDropRequest;
  readonly signerAddress: string;
  readonly callbacks: PhaseChangeCallbacks | undefined;
  readonly locale: ReturnType<typeof useBrowserLocale>;
  readonly updatePhase: (
    phase: SubmissionPhase,
    callbacks?: PhaseChangeCallbacks
  ) => void;
  readonly queryClient: ReturnType<typeof useQueryClient>;
}): Promise<ChainSubmittedArtwork> {
  if (getWalletAddress()?.toLowerCase() !== signerAddress.toLowerCase()) {
    throw new Error(ACTIVE_WALLET_CHANGED_ERROR);
  }
  // An entry in this wave a block took, from any form or tab of this
  // browser, holds the next one until its block is final.
  resumeInBlock();
  if (heldEntryIn(followedInBlock(), data.wave_id, signerAddress) !== null) {
    throw new ChainOperationError("rejected", inBlockWords(locale).held);
  }
  let chainEntry: ChainEntryReceipt;
  let pending = false;
  // Updated from onStage, so kept in an object TypeScript won't narrow.
  const walletStage = { waiting: false };
  try {
    chainEntry = await submitChainEntry({
      request: data,
      terms: null,
      onStage: (stage) => {
        walletStage.waiting = stage === "wallet";
        updatePhase(stage === "wallet" ? "signing" : "processing", callbacks);
      },
    });
  } catch (error) {
    const signingFailure = toChainWalletSigningError(error, {
      waitingForWallet: walletStage.waiting,
      isKnownChainFailure: chainEntryFailure(locale, error) !== null,
    });
    if (signingFailure) throw signingFailure;
    // Sent but in no block yet: it may still land, so it counts as
    // sent and the form offers no retry.
    if (!(error instanceof ChainEntryPendingError) || !error.receipt) {
      throw error;
    }
    chainEntry = error.receipt;
    pending = true;
  }
  await invalidateChainEntryQueries(queryClient, data.wave_id).catch(
    () => undefined
  );
  return {
    chainEntry,
    title: data.title ?? null,
    metadata: data.metadata,
    pending,
  };
}

/**
 * Sends an edit of the artist's entry on the 6529 Network (rule version
 * 16): the new content, made as a new entry's is, replaces the entry the
 * drop is. Like an entry it needs no 6529.io sign-in.
 */
export async function sendChainEdit({
  editChainEntry,
  dropId,
  openedOn,
  data,
  signerAddress,
  inDesktop,
  callbacks,
  locale,
  updatePhase,
  queryClient,
}: {
  readonly editChainEntry: ChainEntryEdit;
  readonly dropId: string;
  /** The entry version the form was filled from. */
  readonly openedOn: Hex;
  readonly data: ApiCreateDropRequest;
  readonly signerAddress: string;
  readonly inDesktop: boolean;
  readonly callbacks: PhaseChangeCallbacks | undefined;
  readonly locale: Locale;
  readonly updatePhase: (
    phase: SubmissionPhase,
    callbacks?: PhaseChangeCallbacks
  ) => void;
  readonly queryClient: ReturnType<typeof useQueryClient>;
}): Promise<ChainSubmittedArtwork> {
  if (getWalletAddress()?.toLowerCase() !== signerAddress.toLowerCase()) {
    throw new Error(ACTIVE_WALLET_CHANGED_ERROR);
  }
  let chainEntry: ChainEntryReceipt;
  let pending = false;
  // Updated from onStage, so kept in an object TypeScript won't narrow.
  const walletStage = { waiting: false };
  try {
    chainEntry = await editChainEntry({
      dropId,
      openedOn,
      request: data,
      terms: null,
      inDesktop,
      onStage: (stage) => {
        walletStage.waiting = stage === "wallet";
        updatePhase(stage === "wallet" ? "signing" : "processing", callbacks);
      },
    });
  } catch (error) {
    const signingFailure = toChainWalletSigningError(error, {
      waitingForWallet: walletStage.waiting,
      isKnownChainFailure: chainWriteFailure(locale, error, "", "edit") !== "",
    });
    if (signingFailure) throw signingFailure;
    // Sent but in no block yet: it may still land, so it counts as sent
    // and the form offers no retry.
    if (!(error instanceof ChainEntryPendingError) || !error.receipt) {
      throw error;
    }
    chainEntry = error.receipt;
    pending = true;
  }
  await invalidateChainEntryQueries(queryClient, data.wave_id).catch(
    () => undefined
  );
  return {
    chainEntry,
    title: data.title ?? null,
    metadata: data.metadata,
    pending,
  };
}

/** 6529.io's refusal of an edit in a wave that moved, as its backend shapes it. */
export const waveMovedRefusal = (locale: Locale) =>
  Object.assign(new Error(t(locale, "memes.entryEdit.error.waveMoved")), {
    response: { body: { code: "COMPETITION_ENTRY_EDIT_WAVE_MOVED" } },
  });

/**
 * Where an edit goes, checked before anything is uploaded or signed: null
 * when entries don't go to the 6529 Network (6529.io takes the edit), else
 * the entry version the form was filled from, for an entry made there that
 * the signed-in identity may edit now. An entry on the 6529 Network keeps
 * its votes on chain, so 6529.io takes no edit of it: one made there is
 * edited there, from rule version 16, and one brought over from 6529.io
 * can't be edited at all (the wave-moved refusal). A native entry that
 * can't be edited now throws the chain's refusal, named.
 */
export function useChainEditCheck(competition: ApiCompetition | null) {
  const locale = useBrowserLocale();
  const submitChainEntry = useChainEntrySubmit(competition);
  const editChainEntry = useChainEntryEdit(competition);
  const openedOn = useContext(ChainEntryEditOpenedOn);
  const queryClient = useQueryClient();
  return async (
    editTarget: CompetitionEntryEditTarget,
    signerAddress: string
  ): Promise<Hex | null> => {
    if (!submitChainEntry) {
      return null;
    }
    // The version the entry's panel filled the form from: only that panel
    // opens an edit on the 6529 Network, so a form opened anywhere else
    // says where the entry is edited. The route refuses it once another
    // version is the latest, before anything is uploaded.
    const filledFrom =
      openedOn?.dropId === editTarget.dropId ? openedOn.entryId : null;
    const route = editChainEntry
      ? await chainEntryEditRoute(
          queryClient,
          editTarget.dropId,
          signerAddress,
          filledFrom
        )
      : "imported";
    if (route !== "chain" || !editChainEntry) {
      throw waveMovedRefusal(locale);
    }
    if (filledFrom === null) {
      throw new ChainOperationError("rejected", EDIT_WORDS.fromEntry);
    }
    return filledFrom;
  };
}
