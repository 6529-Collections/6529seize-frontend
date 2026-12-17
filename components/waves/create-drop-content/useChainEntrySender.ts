"use client";

import {
  createElement,
  Fragment,
  useCallback,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { useAuth } from "@/components/auth/Auth";
import {
  chainWriteDetails,
  chainWriteFailure,
} from "@/components/chain-waves/chainWavesErrorMessage";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import {
  invalidateChainEntryQueries,
  useChainEntrySubmit,
  type ChainEntrySubmit,
} from "@/components/chain-waves/useChainEntryWriters";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import { removeTemporaryThreadReply } from "@/components/waves/drops/reply-threads/pending-replies";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  ChainEntryPendingError,
  type ChainEntryStage,
} from "@/lib/chain-waves/entryWriters";
import { heldEntryIn } from "@/lib/chain-waves/heldWrites";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { whenIndexHasRead } from "@/lib/chain-waves/optimistic";
import { useChainViewer } from "@/components/chain-waves/useChainViewer";
import { useHeldChainEntry } from "@/components/chain-waves/useHeldChainEntry";
import type { DropMutationBody } from "./drop-submission.types";

/** A block holds the entry; 6529.io lists it once its block is final. */
const chainEntryDone = (locale: SupportedLocale): AppToastInput => ({
  type: "success",
  title: inBlockWords(locale).done,
  description: inBlockWords(locale).entryNote,
});
const CHAIN_ENTRY_FAILED = "Couldn't send this entry to the 6529 Network.";
const CHAIN_ENTRY_IN_FLIGHT =
  "Your entry is still on its way. Wait for it before you send another.";
const CHAIN_ENTRY_KEPT = "Nothing was sent. Your entry is still here.";
const CHAIN_ENTRY_LOST = "Nothing was sent. Your entry is not saved.";

const CHAIN_ENTRY_STAGE_LABEL: Record<
  Exclude<ChainEntryStage, "in_block" | "waiting">,
  string
> = {
  preparing: "Getting your entry ready.",
  wallet: "Waiting for your wallet.",
  sending: "Sending to the 6529 Network.",
};

/**
 * What the composer shows while an entry is on its way, or held. A poll
 * says its own words while it is made (`preparing`).
 */
export function chainEntryStageLabel(
  locale: SupportedLocale,
  stage: ChainEntryStage,
  preparing: string = CHAIN_ENTRY_STAGE_LABEL.preparing
): string {
  if (stage === "in_block") {
    return inBlockWords(locale).stageDone;
  }
  if (stage === "waiting") {
    return inBlockWords(locale).stageWaiting;
  }
  return stage === "preparing" ? preparing : CHAIN_ENTRY_STAGE_LABEL[stage];
}

type ProcessDropRemoved = (waveId: string, dropId: string) => void;

/** The transaction a receipt names, when it names one. */
const txIdOf = (receipt: unknown): Hex | null => {
  const txId = (receipt as { readonly txId?: unknown } | null | undefined)
    ?.txId;
  return typeof txId === "string" && txId.startsWith("0x")
    ? (txId as Hex)
    : null;
};

/**
 * Takes back a post its sender already showed (curation, quorum), as for a
 * failed send, and tells the sender. The row may be added right after the
 * refusal, so it goes on the next task.
 */
function takeBackRefusedDrop(
  dropRequest: DropMutationBody,
  error: unknown,
  stream: {
    readonly queryClient: QueryClient;
    readonly processDropRemoved: ProcessDropRemoved;
  }
): void {
  const optimisticId = dropRequest.dropId;
  if (optimisticId) {
    setTimeout(() => {
      if (dropRequest.drop.reply_to) {
        removeTemporaryThreadReply(
          stream.queryClient,
          dropRequest.drop.wave_id,
          optimisticId
        );
      }
      stream.processDropRemoved(dropRequest.drop.wave_id, optimisticId);
    }, 0);
  }
  dropRequest.onError?.(error);
}

/** Resolves on a later task, after the ones already queued. */
const nextTask = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

/** The no-identity line with its link, then whether the entry is kept. */
const withKept = (pointer: ReactElement, kept: string): ReactNode =>
  kept === "" ? pointer : createElement(Fragment, null, pointer, ` ${kept}`);

/**
 * The toast for an entry the 6529 Network didn't take, or null when the
 * wallet prompt was declined and the entry is still in the composer. The
 * network's reason is the description, in plain words, with no details
 * under it; a refusal from a block says the fee was charged.
 */
function failureToast(
  locale: SupportedLocale,
  error: unknown,
  sent: boolean,
  keepsDraft: boolean
): AppToastInput | null {
  if (isUserRejectedSigningError(error)) {
    return keepsDraft ? null : { message: CHAIN_ENTRY_LOST, type: "warning" };
  }
  const kept = keepsDraft ? CHAIN_ENTRY_KEPT : CHAIN_ENTRY_LOST;
  const keptLine = sent ? "" : kept;
  const pointer = chainIdentityPointer(locale, error);
  const description =
    pointer === null
      ? [chainWriteFailure(locale, error, "", "entry"), keptLine]
          .filter((line) => line !== "")
          .join(" ")
      : withKept(pointer, keptLine);
  return {
    type: "error",
    title: CHAIN_ENTRY_FAILED,
    ...(description === "" ? {} : { description }),
    details: chainWriteDetails(error),
  };
}

interface SendContext {
  readonly locale: SupportedLocale;
  readonly terms: string | null;
  readonly setStage: (stage: ChainEntryStage | null) => void;
  readonly setToast: (toast: AppToastInput) => void;
  readonly onAllDropsAdded: (() => void) | undefined;
  readonly processDropRemoved: ProcessDropRemoved;
  readonly queryClient: QueryClient;
  /** Marks the entry as in a block, held until 6529.io lists it. */
  readonly setHeld: (held: boolean) => void;
  /**
   * Whether an entry in this wave holds this one, once the follower has
   * loaded: a composer opened a moment ago may not have heard it yet.
   */
  readonly heldNow: () => Promise<boolean>;
  /**
   * Lets the next entry go and clears the stage. Once a later entry is on
   * its way, this one's stage and release no longer touch the composer.
   */
  readonly release: () => void;
}

/**
 * Remove this draft by its temporary ID when the network answers. The
 * verified pending feed owns the row after inclusion, including rollback.
 */
async function removeOptimisticRow(
  body: DropMutationBody,
  processDropRemoved: ProcessDropRemoved
): Promise<void> {
  const optimisticId = body.dropId;
  if (!optimisticId) {
    return;
  }
  // The composer adds its optimistic row after it hears the answer,
  // inserting it on a task it queues then. Waiting a task first queues the
  // removal after that insert.
  await nextTask();
  await nextTask();
  processDropRemoved(body.drop.wave_id, optimisticId);
}

/**
 * Sends one entry and answers whether it went out: true once the signed
 * entry is on its way, false when it failed before that.
 */
function sendEntry(
  submit: ChainEntrySubmit,
  body: DropMutationBody,
  context: SendContext
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let sent = false;
    const markSent = () => {
      if (!sent) {
        sent = true;
        resolve(true);
      }
    };
    const succeeded = (toast: AppToastInput) => {
      markSent();
      context.setToast(toast);
      body.onSuccess?.();
      context.onAllDropsAdded?.();
    };
    const run = async () => {
      if (await context.heldNow()) {
        const held = inBlockWords(context.locale).held;
        takeBackRefusedDrop(body, new ChainOperationError("rejected", held), {
          queryClient: context.queryClient,
          processDropRemoved: context.processDropRemoved,
        });
        context.setToast({ message: held, type: "error" });
        context.release();
        resolve(false);
        return;
      }
      // The hold protects against a second signature. It does not delay display.
      let txId: Hex | null = null;
      try {
        const receipt = await submit({
          request: body.drop,
          terms: context.terms,
          onStage: (stage) => {
            context.setStage(stage);
            if (stage === "sending") {
              markSent();
            }
          },
        });
        txId = txIdOf(receipt);
        succeeded(chainEntryDone(context.locale));
      } catch (error) {
        if (error instanceof ChainEntryPendingError) {
          // Sent, in no block yet: it may still land, so no retry is offered.
          succeeded({ message: error.message, type: "warning" });
        } else if (body.onError?.(error) !== true) {
          const toast = failureToast(
            context.locale,
            error,
            sent,
            body.keepsDraftWhenRefused === true
          );
          if (toast) {
            context.setToast(toast);
          }
        }
      } finally {
        if (txId !== null) {
          context.setStage("in_block");
          context.setHeld(true);
          const remove = removeOptimisticRow(body, context.processDropRemoved);
          void remove
            .then(() =>
              context.queryClient.invalidateQueries({
                queryKey: [
                  QueryKey.DROPS,
                  {
                    waveId: body.drop.wave_id,
                    context: "network-pending-entries",
                  },
                ],
              })
            )
            .catch(() => undefined);
          await whenIndexHasRead(txId, (phase, refused) => {
            if (refused) {
              // A block not final refused it: not done, and not held. If
              // the refusal doesn't stand, the wave holds it again.
              context.release();
            } else if (phase === "in_block" || phase === "waiting") {
              context.setStage(phase);
            }
          }).catch(() => null);
        }
        context.release();
        resolve(sent);
        if (txId === null)
          await removeOptimisticRow(body, context.processDropRemoved);
        await invalidateChainEntryQueries(
          context.queryClient,
          body.drop.wave_id
        ).catch(() => undefined);
      }
    };
    void run();
  });
}

interface ChainEntrySender {
  /** Where the entry on its way stands, or null with none. */
  readonly stage: ChainEntryStage | null;
  /**
   * Sends an entry to the 6529 Network; null unless entries go there now.
   * Refuses one (false) while another is on its way: the wallet prompt can
   * stay open for a while, and a second entry sent beside it would be a
   * second entry on the chain. Otherwise answers whether the entry went
   * out. A sender that waits for the answer (the composer) keeps its draft
   * until then, so a declined wallet prompt or a refusal before anything
   * was sent leaves the entry in place.
   */
  readonly send: ((body: DropMutationBody) => false | Promise<boolean>) | null;
}

/**
 * The composer's entries on the 6529 Network: their own signatures, no
 * 6529.io drop to accept.
 */
export function useChainEntrySender({
  waveId,
  competition,
  terms,
  onAllDropsAdded,
}: {
  /** The wave (6529.io's id): an entry held there holds the next one. */
  readonly waveId: string;
  readonly competition: ApiCompetition | null;
  readonly terms: string | null;
  readonly onAllDropsAdded: (() => void) | undefined;
}): ChainEntrySender {
  const submit = useChainEntrySubmit(competition);
  // An entry in this wave a block took, sent from here or from another
  // composer, form or tab of this browser, until its block is final; only
  // while entries go to the 6529 Network.
  const heldEntry = useHeldChainEntry(submit ? waveId : null);
  const viewer = useChainViewer();
  const { setToast } = useAuth();
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const { processDropRemoved } = useMyStreamActions();
  const inFlightRef = useRef(false);
  // The entry the composer's stage and hold belong to now.
  const sendSeqRef = useRef(0);
  // In a block and held until 6529.io lists it.
  const heldRef = useRef(false);
  const [stage, setStage] = useState<ChainEntryStage | null>(null);

  const send = useCallback(
    (body: DropMutationBody): false | Promise<boolean> => {
      if (!submit) {
        return false;
      }
      if (inFlightRef.current || heldEntry !== null) {
        const refusal =
          heldRef.current || (!inFlightRef.current && heldEntry !== null)
            ? inBlockWords(locale).held
            : CHAIN_ENTRY_IN_FLIGHT;
        takeBackRefusedDrop(
          body,
          new ChainOperationError("rejected", refusal),
          { queryClient, processDropRemoved }
        );
        setToast({ message: refusal, type: "error" });
        return false;
      }
      inFlightRef.current = true;
      sendSeqRef.current += 1;
      const seq = sendSeqRef.current;
      const current = () => sendSeqRef.current === seq;
      setStage("preparing");
      return sendEntry(submit, body, {
        locale,
        terms,
        setStage: (next) => {
          if (current()) {
            setStage(next);
          }
        },
        setToast,
        onAllDropsAdded,
        processDropRemoved,
        queryClient,
        heldNow: async () => {
          try {
            const { followedInBlock, resumeInBlock } =
              await import("@/lib/chain-waves/inBlockWatch");
            resumeInBlock();
            return heldEntryIn(followedInBlock(), waveId, viewer) !== null;
          } catch {
            // The follower didn't load: nothing followed here holds it.
            return false;
          }
        },
        setHeld: (held) => {
          if (current()) {
            heldRef.current = held;
          }
        },
        release: () => {
          if (current()) {
            inFlightRef.current = false;
            heldRef.current = false;
            setStage(null);
          }
        },
      });
    },
    [
      heldEntry,
      locale,
      onAllDropsAdded,
      processDropRemoved,
      queryClient,
      setToast,
      submit,
      terms,
      viewer,
      waveId,
    ]
  );

  // A composer opened anew shows the entry held elsewhere in this browser.
  let heldStage: ChainEntryStage | null = null;
  if (heldEntry !== null) {
    heldStage = heldEntry.phase === "waiting" ? "waiting" : "in_block";
  }
  return { stage: stage ?? heldStage, send: submit ? send : null };
}
