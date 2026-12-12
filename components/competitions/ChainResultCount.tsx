"use client";

import "@/i18n/namespaces/chain-identity";
import { useQuery } from "@tanstack/react-query";
import { useContext, useState } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { useChainSigner } from "@/components/chain-identity/useChainSigner";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import { settleRefusalWords } from "@/components/chain-waves/settleRefusalWords";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useCompetition } from "@/contexts/CompetitionContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useVisibleInterval } from "@/hooks/usePageVisibility";
import { formatDate, formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  entriesLeft,
  entriesToCount,
  needsMoreThanOne,
  readSettlement,
} from "@/lib/chain-waves/settlement";
import { competitionScope } from "@/services/api/competitions-api";
import { stageWords, type StepStage } from "./chainDecisionSteps";
import { COMPETITION_BUTTON } from "./CompetitionState";

/**
 * A decision's result that is waiting to be counted on the 6529 Network,
 * where pausing and resuming wait for it, and the action that counts it.
 * The chain counts a due result only when someone asks; until then it
 * refuses a pause, a resume or a disqualification. Counting is one wallet
 * signature with a fee, said in its dialog; the writer loads on the first
 * one. A large result can take more than one count, and the line says how
 * far it has got.
 */

const WAIT_TIME: Intl.DateTimeFormatOptions = { timeStyle: "short" };
/** How often the page reads the clock again, so a sent count's wait ends. */
const CLOCK_TICK_MS = 15_000;

export default function ChainResultCount({
  decisionId,
  onCounted,
}: {
  readonly decisionId: Hex;
  /** Reads the decision again once a count is in a block. */
  readonly onCounted: () => Promise<unknown>;
}) {
  const { competition } = useCompetition();
  const locale = useBrowserLocale();
  const config = useContext(WagmiContext);
  const signer = useChainSigner();
  const settlement = useQuery({
    queryKey: [
      QueryKey.COMPETITION_RESOURCE,
      competitionScope({
        waveId: competition.wave_id,
        competitionId: competition.id,
      }),
      "chain-settlement",
      decisionId,
    ],
    queryFn: ({ signal }) => readSettlement(decisionId, signal),
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: false,
  });
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<{ occurrence: number } | undefined>();
  const [stage, setStage] = useState<StepStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // A count sent from here that no block took in time: none is offered
  // again until it expires, so two can't both land and one pay for nothing.
  const [sentUntil, setSentUntil] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  useVisibleInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
  const busy = stage !== null;
  const head = settlement.data ?? null;
  const waiting = sentUntil !== null && now < sentUntil;
  const action = t(locale, "chainIdentity.waves.settle.action");

  const begin = () => {
    setError(null);
    setNote(null);
    setShown(head === null ? undefined : { occurrence: head.occurrence });
    setOpen(true);
  };

  const run = async () => {
    if (busy || config === undefined) return;
    const signed: { expiresAt: number | null } = { expiresAt: null };
    setStage("preparing");
    setError(null);
    try {
      const wallet = signer(config);
      const writer = await import("@/lib/chain-waves/settlementWriter");
      await writer.countChainResult(config, wallet, {
        decisionId,
        scope: competition.wave_id,
        onStage: setStage,
        onSigned: (_txId, expiresAt) => {
          signed.expiresAt = expiresAt;
        },
        shown,
      });
      setOpen(false);
      setSentUntil(null);
      setNote(t(locale, "chainIdentity.waves.decisionAdmin.done"));
      await Promise.all([settlement.refetch(), onCounted()]);
    } catch (caught) {
      if (
        caught instanceof ChainOperationError &&
        caught.reason === "timeout"
      ) {
        // It was sent and can still land: no second count from here
        // until it expires.
        setOpen(false);
        setNote(caught.message);
        if (signed.expiresAt !== null) {
          setSentUntil(signed.expiresAt);
        }
      } else {
        // Null when the wallet declined it: the dialog stays, with no line.
        setError(
          chainWavesErrorMessage(
            locale,
            caught,
            "decisionAdmin",
            settleRefusalWords(locale)
          )
        );
      }
      await settlement.refetch();
    } finally {
      setStage(null);
    }
  };

  return (
    <div className="tw-flex tw-max-w-xs tw-flex-col tw-items-start tw-gap-2">
      <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
        {t(locale, "chainIdentity.waves.decisionAdmin.waitCounting")}
        {head !== null && head.due && head.scored > 0 && (
          <>
            {" "}
            {t(locale, "chainIdentity.waves.settle.progress", {
              scored: formatInteger(locale, head.scored),
              total: formatInteger(locale, head.activeEntries),
            })}
          </>
        )}
      </p>
      {waiting && sentUntil !== null && (
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
          {t(locale, "chainIdentity.waves.settle.waitSent", {
            time: formatDate(locale, sentUntil, WAIT_TIME),
          })}
        </p>
      )}
      {!waiting && head?.due === true && (
        <button
          type="button"
          className={COMPETITION_BUTTON}
          disabled={busy || config === undefined}
          onClick={begin}
        >
          {action}
        </button>
      )}
      {note !== null && (
        <p role="status" className="tw-m-0 tw-text-xs tw-text-iron-300">
          {note}
        </p>
      )}
      {open && (
        <MobileWrapperConfirmationDialog
          isConfirming={busy}
          confirmVariant="primary"
          isOpen
          title={t(locale, "competitions.confirmAction", {
            action,
            title: competition.title,
          })}
          message={t(locale, "chainIdentity.waves.settle.text")}
          confirmText={t(locale, "competitions.confirm")}
          cancelText={t(locale, "competitions.dismiss")}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
          onConfirm={() => {
            void run();
          }}
        >
          {head !== null && needsMoreThanOne(head) && (
            <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300">
              {t(locale, "chainIdentity.waves.settle.more", {
                left: formatInteger(locale, entriesLeft(head)),
                count: formatInteger(locale, entriesToCount(head)),
              })}
            </p>
          )}
          {stage !== null && (
            <p
              aria-live="polite"
              className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300"
            >
              {stageWords(locale, stage)}
            </p>
          )}
          {error !== null && (
            <p role="alert" className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-red">
              {error}
            </p>
          )}
        </MobileWrapperConfirmationDialog>
      )}
    </div>
  );
}
