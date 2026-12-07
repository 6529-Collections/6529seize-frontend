"use client";

import "@/i18n/namespaces/chain-identity";
import { useContext, useRef, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useAuth } from "@/components/auth/Auth";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type {
  ChainDecisionReceipt,
  ChainDecisionStep,
} from "@/lib/chain-waves/decisionWriters";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";
import { COMPETITION_BUTTON } from "./CompetitionState";

/**
 * Publishing a decision in a wave that moved to the 6529 Network: two
 * wallet signatures, said up front, with each step's progress, and a way to
 * open a draft step 1 left on the chain. The writer loads on the first
 * publish, so the editor's first load doesn't carry it.
 */

/** Where one step stands. */
type StepStage =
  | "idle"
  | ChainEntryStage
  | "final"
  | "failed"
  | "lapsed"
  | "pending"
  | "error";

type Steps = Readonly<Record<ChainDecisionStep, StepStage>>;

const IDLE: Steps = { 1: "idle", 2: "idle" };

function stageWords(locale: SupportedLocale, stage: StepStage): string {
  switch (stage) {
    case "idle":
      return t(locale, "chainIdentity.waves.decision.stage.idle");
    case "preparing":
      return t(locale, "chainIdentity.waves.decision.stage.preparing");
    case "wallet":
      return t(locale, "chainIdentity.waves.decision.stage.wallet");
    case "sending":
      return t(locale, "chainIdentity.waves.decision.stage.sending");
    case "waiting":
      return t(locale, "chainIdentity.waves.decision.stage.waiting");
    case "in_block":
      return t(locale, "chainIdentity.waves.decision.stage.inBlock");
    case "final":
      return t(locale, "chainIdentity.waves.decision.stage.final");
    case "lapsed":
      return t(locale, "chainIdentity.waves.decision.stage.notKept");
    case "pending":
      return t(locale, "chainIdentity.waves.decision.stage.pending");
    case "failed":
    case "error":
      return t(locale, "chainIdentity.waves.decision.stage.failed");
  }
}

export interface ChainDecisionPublisher {
  /** Publishes `draft`; true once step 2 is in a block. */
  readonly publish: (draft: ApiCompetitionDraftInput) => Promise<boolean>;
  /** Opens a DRAFT decision on the chain (step 2 alone). */
  readonly open: (decisionId: Hex) => Promise<boolean>;
  readonly busy: boolean;
  readonly done: boolean;
  /**
   * Step 1 is in a block: publishing again would make a second decision,
   * so only step 2 is offered.
   */
  readonly created: boolean;
  /** The up-front lines and each step's progress. */
  readonly status: ReactNode;
}

/**
 * The 6529 Network publisher for `wave`, or null when its writes don't go
 * to the 6529 Network (6529.io's own API publishes then). `stepTwoOnly`:
 * for a draft step 1 already made, which needs one signature, not two.
 */
export function useChainDecisionPublisher(
  wave: ApiWave,
  { stepTwoOnly = false }: { readonly stepTwoOnly?: boolean } = {}
): ChainDecisionPublisher | null {
  const active = useChainWavesActive();
  const locale = useBrowserLocale();
  const config = useContext(WagmiContext);
  const { activeProfileProxy } = useAuth();
  const [steps, setSteps] = useState<Steps>(IDLE);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ChainDecisionReceipt | null>(null);
  const current = useRef<ChainDecisionStep>(1);
  if (!active || !config) {
    return null;
  }

  const setStep = (step: ChainDecisionStep, stage: StepStage) => {
    current.current = step;
    setSteps((previous) => ({ ...previous, [step]: stage }));
  };
  const followFinal = (step: ChainDecisionStep, txId: Hex) => {
    setStep(step, "in_block");
    void import("@/lib/chain-waves/inBlockWatch")
      .then(({ inBlockOutcome }) => inBlockOutcome(txId))
      .then((phase) => {
        if (phase === "final" || phase === "failed" || phase === "lapsed") {
          setSteps((previous) => ({ ...previous, [step]: phase }));
        }
      })
      .catch(() => undefined);
  };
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
  const fail = (failure: unknown) => {
    const pending =
      failure instanceof ChainOperationError && failure.reason === "timeout";
    setStep(current.current, pending ? "pending" : "error");
    setError(
      chainWavesErrorMessage(locale, failure, "decision") ??
        t(locale, "chainIdentity.action.declined")
    );
  };
  const run = async (work: () => Promise<void>): Promise<boolean> => {
    if (busy) {
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      await work();
      setDone(true);
      return true;
    } catch (failure) {
      fail(failure);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const publish = (draft: ApiCompetitionDraftInput) =>
    run(async () => {
      setSteps({ 1: "preparing", 2: "idle" });
      const wallet = connectedWallet();
      const { writeChainDecision } = await import(
        "@/lib/chain-waves/decisionWriters"
      );
      await writeChainDecision(config, wallet, {
        waveId: wave.chain_id ?? wave.id,
        scope: wave.id,
        draft,
        onProgress: setStep,
        onCreated: setCreated,
        onInBlock: followFinal,
      });
    });

  const open = (decisionId: Hex) =>
    run(async () => {
      setSteps((previous) => ({
        1: previous[1] === "idle" ? "final" : previous[1],
        2: "preparing",
      }));
      const wallet = connectedWallet();
      const { openChainDecision } = await import(
        "@/lib/chain-waves/decisionWriters"
      );
      await openChainDecision(config, wallet, {
        decisionId,
        scope: wave.id,
        onProgress: setStep,
        onInBlock: followFinal,
      });
    });

  const stepTwoLeft =
    created !== null && !done && (steps[2] === "error" || steps[2] === "idle");
  const status = (
    <div className="tw-space-y-3 tw-text-sm tw-text-iron-300">
      {!stepTwoOnly && (
        <p className="tw-m-0">
          {t(locale, "chainIdentity.waves.decision.twoSignatures")}
        </p>
      )}
      {steps[1] !== "idle" && (
        <ol
          aria-live="polite"
          className="tw-m-0 tw-list-none tw-space-y-1 tw-p-0"
        >
          {([1, 2] as const).map((step) => (
            <li key={step}>
              {t(
                locale,
                step === 1
                  ? "chainIdentity.waves.decision.step1"
                  : "chainIdentity.waves.decision.step2"
              )}
              {": "}
              <span className="tw-text-iron-100">
                {stageWords(locale, steps[step])}
              </span>
            </li>
          ))}
        </ol>
      )}
      {done && (
        <p role="status" className="tw-m-0 tw-text-iron-100">
          {t(locale, "chainIdentity.waves.decision.done")}
        </p>
      )}
      {error !== null && (
        <p role="alert" className="tw-m-0 tw-text-red">
          {error}
        </p>
      )}
      {stepTwoLeft && (
        <button
          type="button"
          className={COMPETITION_BUTTON}
          disabled={busy}
          onClick={() => {
            void open(created.decisionId);
          }}
        >
          {t(locale, "chainIdentity.waves.decision.open")}
        </button>
      )}
    </div>
  );
  return { publish, open, busy, done, created: created !== null, status };
}

/**
 * A decision step 1 left on the 6529 Network as a DRAFT, as 6529.io lists
 * it once final: its settings read only, and step 2 to open it.
 */
export function ChainDecisionDraftPanel({
  wave,
  decisionId,
  actions,
}: {
  readonly wave: ApiWave;
  readonly decisionId: Hex;
  readonly actions?: ReactNode;
}) {
  const locale = useBrowserLocale();
  const publisher = useChainDecisionPublisher(wave, { stepTwoOnly: true });
  if (publisher === null) {
    return null;
  }
  return (
    <section className="tw-space-y-4">
      {actions}
      <h2 className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-50">
        {t(locale, "chainIdentity.waves.decision.draftHeading")}
      </h2>
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "chainIdentity.waves.decision.draftText")}
      </p>
      {publisher.status}
      {!publisher.done && (
        <button
          type="button"
          className={COMPETITION_BUTTON}
          disabled={publisher.busy}
          onClick={() => {
            void publisher.open(decisionId);
          }}
        >
          {t(locale, "chainIdentity.waves.decision.open")}
        </button>
      )}
    </section>
  );
}
