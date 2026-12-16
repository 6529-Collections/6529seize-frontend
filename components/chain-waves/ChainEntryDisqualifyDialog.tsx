"use client";

import "@/i18n/namespaces/chain-identity";
import { useQueryClient } from "@tanstack/react-query";
import { useContext, useId, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import { useChainSigner } from "@/components/chain-identity/useChainSigner";
import { stageWords } from "@/components/competitions/chainDecisionSteps";
import { COMPETITION_INPUT } from "@/components/competitions/CompetitionState";
import { useChainResultCount } from "@/components/competitions/useChainResultCount";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import {
  ChainResultPendingError,
  disqualifyChainEntry,
  MAX_REASON_LENGTH,
} from "@/lib/chain-waves/moderationWriters";
import ChainDisqualifyCount from "./ChainDisqualifyCount";
import { chainIdentityPointer } from "./chainIdentityPointer";
import { chainWavesErrorMessage } from "./chainWavesErrorMessage";
import { invalidateChainEntryQueries } from "./useChainEntryWriters";

/**
 * The confirmation for disqualifying an entry on the 6529 Network: what it
 * does, the moderator's reason, which the reason document keeps, and where
 * the write stands while it runs. The connected wallet signs it, one
 * prompt with a fee. A refusal before anything was signed, or the chain's
 * refusal, shows in the dialog, which stays open; a declined prompt shows
 * nothing. Once a block holds it, or it was sent and no block holds it
 * yet, the dialog closes with a toast. While the entry's decision has a
 * result waiting to be counted, the chain refuses it: the dialog then
 * offers to count that result first (ChainDisqualifyCount.tsx).
 */
export default function ChainEntryDisqualifyDialog({
  drop,
  onClose,
}: {
  readonly drop: {
    readonly id: string;
    readonly wave: { readonly id: string };
  };
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const { setToast } = useAuth();
  const { invalidateDrops } = useContext(ReactQueryWrapperContext);
  const client = useQueryClient();
  const config = useContext(WagmiContext);
  const signer = useChainSigner();
  const inDesktop = useIsDesktopBrowserWallet();
  const reasonId = useId();
  const hintId = useId();
  const [reason, setReason] = useState("");
  const [stage, setStage] = useState<ChainEntryStage | null>(null);
  const [error, setError] = useState<ReactNode>(null);
  // The entry's decision, once the chain would refuse the disqualification
  // until its waiting result is counted.
  const [pending, setPending] = useState<Hex | null>(null);
  const count = useChainResultCount({
    decisionId: pending,
    scope: drop.wave.id,
    queryScope: { wave_id: drop.wave.id },
  });
  const busy = stage !== null || count.stage !== null;

  const run = async () => {
    if (busy || config === undefined) {
      return;
    }
    setStage("preparing");
    setError(null);
    setPending(null);
    try {
      const wallet = signer(config);
      await disqualifyChainEntry(config, wallet, {
        dropId: drop.id,
        reason,
        inDesktop,
        onStage: setStage,
      });
      // A block holds it; its block is final later.
      setToast({
        title: t(locale, "chainIdentity.waves.disqualify.done"),
        description: inBlockWords(locale).note,
        type: "warning",
      });
      invalidateDrops();
      void invalidateChainEntryQueries(client, drop.wave.id).catch(
        () => undefined
      );
      onClose();
    } catch (caught) {
      if (
        caught instanceof ChainOperationError &&
        caught.reason === "timeout"
      ) {
        // It was sent and may still land: no second one from this dialog.
        setToast({ message: caught.message, type: "warning" });
        onClose();
        return;
      }
      if (caught instanceof ChainResultPendingError) {
        // The count goes first: the dialog offers it in place of the line.
        setPending(caught.decisionId);
        return;
      }
      // Null when the wallet declined it: the dialog stays, with no line.
      setError(
        chainIdentityPointer(locale, caught) ??
          chainWavesErrorMessage(locale, caught, "disqualify")
      );
    } finally {
      setStage(null);
    }
  };

  return (
    <MobileWrapperConfirmationDialog
      isOpen
      isConfirming={busy}
      confirmDisabled={reason.trim() === ""}
      confirmVariant="destructive"
      title={t(locale, "chainIdentity.waves.disqualify.title")}
      message={t(locale, "chainIdentity.waves.disqualify.text")}
      confirmText={t(locale, "chainIdentity.waves.disqualify.action")}
      onClose={() => {
        if (!busy) {
          onClose();
        }
      }}
      onConfirm={() => {
        void run();
      }}
    >
      <div className="tw-mt-5">
        <label
          className="tw-mb-2 tw-block tw-text-sm tw-font-medium tw-text-iron-200"
          htmlFor={reasonId}
        >
          {t(locale, "chainIdentity.waves.disqualify.reasonLabel")}
        </label>
        <textarea
          id={reasonId}
          className={`${COMPETITION_INPUT} tw-min-h-28 tw-resize-y tw-text-sm`}
          value={reason}
          required
          maxLength={MAX_REASON_LENGTH}
          rows={3}
          disabled={busy}
          aria-describedby={hintId}
          onChange={(event) => setReason(event.target.value)}
        />
        <p
          id={hintId}
          className="tw-mb-0 tw-mt-2 tw-text-xs tw-leading-5 tw-text-iron-400"
        >
          {t(locale, "chainIdentity.waves.disqualify.reasonHint", {
            max: MAX_REASON_LENGTH,
          })}
        </p>
      </div>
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
      {pending !== null && <ChainDisqualifyCount state={count} />}
    </MobileWrapperConfirmationDialog>
  );
}
