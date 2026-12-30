"use client";

import "@/i18n/namespaces/chain-identity";
import { PauseIcon, PlayIcon } from "@heroicons/react/24/outline";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useContext, useState, type ReactNode } from "react";
import { WagmiContext } from "wagmi";
import { useChainSigner } from "@/components/chain-identity/useChainSigner";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import { useCompetition } from "@/contexts/CompetitionContext";
import { getCompetitionsRoute } from "@/helpers/competition.helpers";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate } from "@/i18n/format";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { invalidateCompetition } from "@/services/api/competitions-api";
import { stageWords, type StepStage } from "./chainDecisionSteps";
import ChainResultCount from "./ChainResultCount";
import CompetitionAppearance from "./CompetitionAppearance";
import CompetitionArchiveFields, {
  confirmationTitle,
} from "./CompetitionArchiveFields";
import CompetitionPauseHistory from "./CompetitionPauseHistory";
import {
  COMPETITION_BUTTON,
  COMPETITION_DESTRUCTIVE_BUTTON,
} from "./CompetitionState";
import {
  useChainDecisionAdmin,
  type ChainDecisionAdminState,
  type ChainPauseWait,
} from "./useChainDecisionAdmin";

/**
 * A decision's pause history, appearance and admin actions in a wave that
 * moved to the 6529 Network. Everyone sees its pauses as the chain holds
 * them. A wave manager pauses and resumes its results there and archives a
 * draft; the wave's controller archives a published or ended decision.
 * Each action is one wallet signature with a fee, said in its dialog; the
 * writers load on the first one.
 */

type ChainAdminAction = "pause" | "resume" | "archive";

const WAIT_TIME: Intl.DateTimeFormatOptions = { timeStyle: "short" };

/**
 * The dialog for `command` shows this as it opens: the pause Resume
 * removes, or the decision Archive acts on. The writer checks it against
 * the head before anything is signed.
 */
function shownFor(command: ChainAdminAction, chain: ChainDecisionAdminState) {
  if (command === "resume" && chain.resumable !== null) {
    return {
      pauseId: chain.resumable.pauseId,
      pauseVersion: chain.resumable.version,
    };
  }
  if (command === "archive" && chain.decision !== null) {
    return {
      status: chain.decision.status,
      configVersion: chain.decision.configVersion,
    };
  }
  return undefined;
}

export default function ChainDecisionAdmin({
  archiveOnly = false,
  renderActions,
}: {
  readonly archiveOnly?: boolean | undefined;
  readonly renderActions?: ((actions: ReactNode) => ReactNode) | undefined;
}) {
  const { competition } = useCompetition();
  const locale = useBrowserLocale();
  const router = useRouter();
  const client = useQueryClient();
  const config = useContext(WagmiContext);
  const signer = useChainSigner();
  // In 6529 Desktop a request its forwarding won't sign gets its own words.
  const inDesktop = useIsDesktopBrowserWallet();
  // A pause sent from here that no block took in time: none is offered
  // again until it expires, so two can't both land.
  const [pauseSentUntil, setPauseSentUntil] = useState<number | null>(null);
  const chain = useChainDecisionAdmin(competition, { pauseSentUntil });
  const [action, setAction] = useState<ChainAdminAction | null>(null);
  const [shown, setShown] = useState<ReturnType<typeof shownFor>>(undefined);
  const [title, setTitle] = useState(() =>
    confirmationTitle(competition.title)
  );
  const [typed, setTyped] = useState("");
  const [stage, setStage] = useState<StepStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const busy = stage !== null;
  const published = chain.decision?.status === "published";
  // Without wagmi's config nothing can be signed, so nothing is offered.
  const ready = config !== undefined;
  let pauseCommand: "pause" | "resume" | null = null;
  if (ready && chain.resumable !== null) pauseCommand = "resume";
  else if (ready && chain.canPause) pauseCommand = "pause";

  const label = (command: ChainAdminAction): string => {
    if (command === "pause") return t(locale, "competitions.pause");
    if (command === "resume")
      return t(
        locale,
        chain.resumeCancels
          ? "chainIdentity.waves.decisionAdmin.cancelPause"
          : "competitions.resume"
      );
    return t(
      locale,
      published ? "competitions.archiveAndStop" : "competitions.archive"
    );
  };
  const consequences = (command: ChainAdminAction): string => {
    if (command === "pause")
      return t(locale, "chainIdentity.waves.decisionAdmin.pauseText");
    if (command === "resume")
      return t(
        locale,
        chain.resumeCancels
          ? "chainIdentity.waves.decisionAdmin.cancelText"
          : "chainIdentity.waves.decisionAdmin.resumeText"
      );
    return t(
      locale,
      published
        ? "competitions.archiveStopConsequences"
        : "competitions.archiveConsequences"
    );
  };
  const waitLine = (wait: ChainPauseWait): string => {
    if (wait.kind === "counting")
      return t(locale, "chainIdentity.waves.decisionAdmin.waitCounting");
    if (wait.kind === "result")
      return t(locale, "chainIdentity.waves.decisionAdmin.waitResult", {
        time: formatDate(locale, wait.at, WAIT_TIME),
      });
    return t(locale, "chainIdentity.waves.decisionAdmin.waitSent", {
      time: formatDate(locale, wait.until, WAIT_TIME),
    });
  };
  const open = (command: ChainAdminAction) => {
    setTitle(confirmationTitle(competition.title));
    setTyped("");
    setError(null);
    setNote(null);
    setShown(shownFor(command, chain));
    setAction(command);
  };

  const run = async (command: ChainAdminAction) => {
    const decisionId = chain.decisionId;
    if (busy || decisionId === null || config === undefined) return;
    const wasDraft = chain.decision?.status === "draft";
    // The signed write's expiry, once the wallet has signed it.
    const signed: { expiresAt: number | null } = { expiresAt: null };
    setStage("preparing");
    setError(null);
    try {
      const wallet = signer(config);
      const writers = await import("@/lib/chain-waves/decisionAdminWriters");
      const input = {
        decisionId,
        scope: competition.wave_id,
        inDesktop,
        onStage: setStage,
        onSigned: (_txId: string, expiresAt: number | null) => {
          signed.expiresAt = expiresAt;
        },
        locale,
        shown,
      };
      if (command === "pause") {
        await writers.pauseChainDecision(config, wallet, input);
      } else if (command === "resume") {
        await writers.resumeChainDecision(config, wallet, input);
      } else {
        await writers.archiveChainDecision(config, wallet, input);
      }
      setAction(null);
      setPauseSentUntil(null);
      setNote(t(locale, "chainIdentity.waves.decisionAdmin.done"));
      await Promise.all([
        chain.refetch(),
        invalidateCompetition(client, {
          waveId: competition.wave_id,
          competitionId: competition.id,
        }),
      ]);
      if (command === "archive" && wasDraft) {
        router.push(getCompetitionsRoute(competition.wave_id));
      }
    } catch (caught) {
      if (
        caught instanceof ChainOperationError &&
        caught.reason === "timeout"
      ) {
        // It was sent and can still land: no second one from this dialog,
        // nor a second pause until this one expires at its start.
        setAction(null);
        setNote(caught.message);
        if (command === "pause" && signed.expiresAt !== null) {
          setPauseSentUntil(signed.expiresAt);
        }
      } else {
        // Null when the wallet declined it: the dialog stays, with no line.
        setError(chainWavesErrorMessage(locale, caught, "decisionAdmin"));
      }
      await chain.refetch();
    } finally {
      setStage(null);
    }
  };

  // Why Pause or Resume waits; a result waiting to be counted offers the
  // count, which anyone can send.
  let pauseWaitLine: ReactNode = null;
  if (chain.pauseWait?.kind === "counting" && chain.decisionId !== null) {
    pauseWaitLine = (
      <ChainResultCount
        decisionId={chain.decisionId}
        onCounted={chain.refetch}
      />
    );
  } else if (chain.pauseWait !== null) {
    pauseWaitLine = (
      <p className="tw-m-0 tw-max-w-xs tw-text-xs tw-leading-5 tw-text-iron-400">
        {waitLine(chain.pauseWait)}
      </p>
    );
  }

  const content = (
    <>
      {!archiveOnly && (
        <CompetitionPauseHistory
          chain={{
            pauses: chain.pauses,
            loading: chain.loading,
            error: chain.error,
            retry: () => void chain.refetch(),
          }}
          action={
            pauseCommand === null ? (
              pauseWaitLine
            ) : (
              <button
                type="button"
                className={`${COMPETITION_BUTTON} tw-gap-2`}
                disabled={busy}
                onClick={() => open(pauseCommand)}
              >
                {pauseCommand === "resume" ? (
                  <PlayIcon className="tw-size-4" aria-hidden="true" />
                ) : (
                  <PauseIcon className="tw-size-4" aria-hidden="true" />
                )}
                {label(pauseCommand)}
              </button>
            )
          }
        />
      )}
      {!archiveOnly && <CompetitionAppearance />}
      {note !== null && (
        <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {note}
        </p>
      )}
      {ready && chain.canArchive && (
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          <button
            type="button"
            className={COMPETITION_DESTRUCTIVE_BUTTON}
            disabled={busy}
            onClick={() => open("archive")}
          >
            {label("archive")}
          </button>
        </div>
      )}
      {action !== null && (
        <MobileWrapperConfirmationDialog
          isConfirming={busy}
          confirmDisabled={action === "archive" && typed !== title}
          confirmVariant={
            action === "archive" ? "destructiveOutline" : "primary"
          }
          isOpen
          title={t(locale, "competitions.confirmAction", {
            action: label(action),
            title,
          })}
          message={consequences(action)}
          confirmText={t(locale, "competitions.confirm")}
          cancelText={t(locale, "competitions.dismiss")}
          onClose={() => {
            if (!busy) setAction(null);
          }}
          onConfirm={() => {
            void run(action);
          }}
        >
          {action === "archive" && (
            <>
              <CompetitionArchiveFields
                title={title}
                value={typed}
                disabled={busy}
                onChange={setTyped}
              />
              <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300">
                {t(locale, "chainIdentity.waves.decisionAdmin.archiveNote")}
              </p>
            </>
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
    </>
  );
  return <>{renderActions ? renderActions(content) : content}</>;
}

/**
 * The line that says a decision's results are paused, read from the 6529
 * Network: 6529.io doesn't copy the pauses made there.
 */
export function ChainPausedNotice() {
  const { competition } = useCompetition();
  const locale = useBrowserLocale();
  const chain = useChainDecisionAdmin(competition, { readRights: false });
  return chain.pausedNow ? (
    <output className="tw-block tw-rounded-lg tw-bg-iron-900 tw-p-4 tw-text-sm tw-text-amber-300">
      {t(locale, "competitions.paused")}
    </output>
  ) : null;
}
