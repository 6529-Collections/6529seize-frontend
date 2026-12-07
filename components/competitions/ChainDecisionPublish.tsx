"use client";

import "@/i18n/namespaces/chain-identity";
import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { isHex, type Hex } from "viem";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useAuth } from "@/components/auth/Auth";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import { useChainViewer } from "@/components/chain-waves/useChainViewer";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { ChainDecisionStep } from "@/lib/chain-waves/decisionWriters";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";
import {
  heldDecisionIn,
  heldDecisionOpenIn,
} from "@/lib/chain-waves/heldWrites";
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

/**
 * A block held the step, then it didn't stand: refused once final, or its
 * block wasn't kept and its time to go into another passed.
 */
const fell = (stage: StepStage): boolean =>
  stage === "failed" || stage === "lapsed";

/**
 * Whether step 2 can be sent (again): it hasn't been, it didn't go in, or
 * its block didn't stand while step 1's is final.
 */
const stepTwoOpen = (steps: Steps): boolean =>
  steps[2] === "idle" ||
  steps[2] === "error" ||
  (steps[1] === "final" && fell(steps[2]));

/** A step 1 this browser sent: the decision it makes, and its transaction. */
interface StepOne {
  readonly decisionId: Hex;
  readonly createTxId: Hex;
}

const stepOneOf = (value: unknown): StepOne | null => {
  const { decisionId, createTxId } = (value ?? {}) as {
    readonly decisionId?: unknown;
    readonly createTxId?: unknown;
  };
  return isHex(decisionId) && isHex(createTxId)
    ? { decisionId, createTxId }
    : null;
};

/**
 * The step 1 that no block held yet when the wait ended, from the error
 * that says so: it may still land, so step 2 is offered on its decision,
 * never a second step 1.
 */
function sentStepOneOf(failure: unknown): StepOne | null {
  if (
    !(failure instanceof ChainOperationError) ||
    failure.reason !== "timeout"
  ) {
    return null;
  }
  const { step, receipt } = failure as ChainOperationError & {
    readonly step?: unknown;
    readonly receipt?: unknown;
  };
  return step === 1 ? stepOneOf(receipt) : null;
}

/**
 * This browser's note of a step 1, kept under the draft's key apart from
 * its copy (6529.io doesn't save a draft in a wave that moved). A page
 * opened again reads it, so "New decision" never offers the published
 * settings for a second step 1.
 */
const noteKey = (draftKey: string): string => `chain-decision:${draftKey}`;

function readNote(draftKey: string | undefined): StepOne | null {
  if (draftKey === undefined) {
    return null;
  }
  try {
    return stepOneOf(
      JSON.parse(globalThis.localStorage.getItem(noteKey(draftKey)) ?? "null")
    );
  } catch {
    return null;
  }
}

function writeNote(draftKey: string | undefined, note: StepOne | null): void {
  if (draftKey === undefined) {
    return;
  }
  try {
    if (note === null) {
      globalThis.localStorage.removeItem(noteKey(draftKey));
    } else {
      globalThis.localStorage.setItem(
        noteKey(draftKey),
        JSON.stringify({
          decisionId: note.decisionId,
          createTxId: note.createTxId,
        })
      );
    }
  } catch {
    // Storage that throws: nothing is noted.
  }
}

/** How often, and how many times, a step 1 sent but not in a block is read. */
const SENT_CHECK_MS = 15_000;
const SENT_CHECKS = 40;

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

interface ChainDecisionPublisher {
  /** Publishes `draft`; true once step 2 is in a block. */
  readonly publish: (draft: ApiCompetitionDraftInput) => Promise<boolean>;
  /** Opens a DRAFT decision on the chain (step 2 alone). */
  readonly open: (decisionId: Hex) => Promise<boolean>;
  readonly busy: boolean;
  /**
   * Step 2 is in a block or final. Taken back if that block doesn't
   * stand, and step 2 is offered again.
   */
  readonly done: boolean;
  /**
   * Step 1 is in a block: publishing again would make a second decision,
   * so only step 2 is offered. Taken back if that block doesn't stand,
   * and publishing is offered again.
   */
  readonly created: boolean;
  /** The up-front lines and each step's progress. */
  readonly status: ReactNode;
}

/**
 * The 6529 Network publisher for `wave`, or null when its writes don't go
 * to the 6529 Network (6529.io's own API publishes then). `stepTwoOnly`:
 * for a draft step 1 already made, which needs one signature, not two.
 * `whenFinal` runs once step 2's block is final, or step 2 finds the
 * decision already open; not while it is only in a block, which may not
 * stand. `remember`: the draft's storage key, under which the page notes a
 * step 1 it sent (see `readNote`); `checkEveryMs` how often a step 1 sent
 * but not in a block is read again.
 */
export function useChainDecisionPublisher(
  wave: ApiWave,
  {
    stepTwoOnly = false,
    whenFinal,
    remember,
    checkEveryMs = SENT_CHECK_MS,
  }: {
    readonly stepTwoOnly?: boolean;
    readonly whenFinal?: (() => void) | undefined;
    readonly remember?: string | undefined;
    readonly checkEveryMs?: number;
  } = {}
): ChainDecisionPublisher | null {
  const active = useChainWavesActive();
  const locale = useBrowserLocale();
  const config = useContext(WagmiContext);
  const { activeProfileProxy } = useAuth();
  const viewer = useChainViewer();
  const [steps, setSteps] = useState<Steps>(IDLE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * The decision step 1 made, which step 2 opens. A step 1 this browser
   * noted for the draft before this page opened is that decision, once a
   * read says where it stands.
   */
  const [createdId, setCreatedId] = useState<Hex | null>(() =>
    stepTwoOnly ? null : (readNote(remember)?.decisionId ?? null)
  );
  /**
   * Reading where a step under way stands when the page opens: Open isn't
   * offered meanwhile.
   */
  const [checking, setChecking] = useState(!stepTwoOnly);
  /** Step 2 found done at the head with no block here to follow. */
  const [openAtHead, setOpenAtHead] = useState(false);
  const current = useRef<ChainDecisionStep>(1);
  /** Each step's transaction now: an outcome for an earlier one is dropped. */
  const txOf = useRef(new Map<ChainDecisionStep, Hex>());
  /** What runs once step 2 is final, taken from the last publish or open. */
  const onFinal = useRef<(() => void) | null>(null);
  /** A publish or open has started: a step 1 found after a reload is left. */
  const started = useRef(false);
  /** Bumps with each publish or open, and on unmount: older reads stop. */
  const generation = useRef(0);
  const sentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const latestWhenFinal = useRef(whenFinal);
  useEffect(() => {
    latestWhenFinal.current = whenFinal;
  }, [whenFinal]);
  const stopReads = useCallback(() => {
    generation.current += 1;
    clearTimeout(sentTimer.current);
  }, []);
  useEffect(() => stopReads, [stopReads]);

  const setStep = useCallback((step: ChainDecisionStep, stage: StepStage) => {
    current.current = step;
    setSteps((previous) => ({ ...previous, [step]: stage }));
  }, []);
  const settle = useCallback(
    (step: ChainDecisionStep, phase: StepStage) => {
      setSteps((previous) => ({ ...previous, [step]: phase }));
      if (step === 1 && fell(phase)) {
        writeNote(remember, null);
      }
      if (step === 2 && phase === "final") {
        writeNote(remember, null);
        const run = onFinal.current;
        onFinal.current = null;
        run?.();
      }
    },
    [remember]
  );
  /**
   * Reads a step 1 sent but not in a block until a block holds it or the
   * node no longer has it. Publish comes back only then: refused, or gone
   * on two reads in a row.
   */
  const watchSent = useCallback(
    (createTxId: Hex) => {
      const run = generation.current;
      let gone = 0;
      let checks = 0;
      const check = async (): Promise<void> => {
        const { sentStepOne } = await import(
          "@/lib/chain-waves/decisionWriters"
        );
        const stage = await sentStepOne(createTxId).catch(
          () => "pending" as const
        );
        if (generation.current !== run) {
          return;
        }
        gone = stage === "gone" ? gone + 1 : 0;
        if (stage === "failed" || gone >= 2) {
          writeNote(remember, null);
          setCreatedId(null);
          setError(null);
          setStep(1, stage === "failed" ? "failed" : "error");
          return;
        }
        // A block holds it: the message that it isn't in one goes.
        if (stage === "final") {
          setError(null);
          settle(1, "final");
          return;
        }
        if (stage === "in_block") {
          setError(null);
          setStep(1, "in_block");
        }
        checks += 1;
        if (checks < SENT_CHECKS) {
          sentTimer.current = setTimeout(() => {
            void check().catch(() => undefined);
          }, checkEveryMs);
        }
      };
      clearTimeout(sentTimer.current);
      sentTimer.current = setTimeout(() => {
        void check().catch(() => undefined);
      }, checkEveryMs);
    },
    [checkEveryMs, remember, setStep, settle]
  );
  const followFinal = useCallback(
    (
      step: ChainDecisionStep,
      txId: Hex,
      stage: "in_block" | "waiting" = "in_block"
    ) => {
      txOf.current.set(step, txId);
      setStep(step, stage);
      void import("@/lib/chain-waves/inBlockWatch")
        .then(({ inBlockOutcome }) => inBlockOutcome(txId))
        .then((phase) => {
          if (
            txOf.current.get(step) === txId &&
            (phase === "final" || phase === "failed" || phase === "lapsed")
          ) {
            settle(step, phase);
          }
        })
        .catch(() => undefined);
    },
    [setStep, settle]
  );
  /**
   * Step 2 found in at the head with no block of it followed here: the
   * decision is done, and the copy and the note go.
   */
  const doneAtHead = useCallback(() => {
    writeNote(remember, null);
    setOpenAtHead(true);
    latestWhenFinal.current?.();
  }, [remember]);
  /**
   * Where the step 1 this browser noted stands, when it follows no block of
   * it: a draft is offered for step 2 alone; a decision already published
   * is done, and the copy and the note go; one the 6529 Network doesn't
   * hold and whose transaction is gone or refused brings Publish back. A
   * read that fails leaves the decision as the one to open.
   */
  const lookUpNoted = useCallback(
    async (note: StepOne, left: () => boolean): Promise<void> => {
      const { chainDecisionNow, sentStepOne } = await import(
        "@/lib/chain-waves/decisionWriters"
      );
      const now = await chainDecisionNow(note.decisionId).catch(
        () => undefined
      );
      if (left() || now === undefined) {
        return;
      }
      if (now === "published") {
        doneAtHead();
        return;
      }
      const stage = await sentStepOne(note.createTxId).catch(
        () => "pending" as const
      );
      if (left()) {
        return;
      }
      const gone = stage === "gone" || stage === "failed";
      if (now === null && gone) {
        writeNote(remember, null);
        setCreatedId(null);
        return;
      }
      if (stage === "final" || (now === "draft" && gone)) {
        setStep(1, "final");
        return;
      }
      setStep(
        1,
        now === "draft" || stage === "in_block" ? "in_block" : "pending"
      );
      watchSent(note.createTxId);
    },
    [doneAtHead, remember, setStep, watchSent]
  );
  useEffect(() => {
    // A page opened again while a step of this decision is under way: the
    // steps this browser follows, else the step 1 it noted, say where it
    // stands. Publish comes back only when neither the 6529 Network nor
    // this browser knows of a step 1.
    if (!active || stepTwoOnly) {
      return;
    }
    let closed = false;
    // Read after each wait: the page may have closed, or a publish begun.
    const left = () => closed || started.current;
    const blockStage = (phase: string): "waiting" | "in_block" =>
      phase === "waiting" ? "waiting" : "in_block";
    const look = async (): Promise<void> => {
      const { followedInBlock, resumeInBlock } = await import(
        "@/lib/chain-waves/inBlockWatch"
      );
      if (closed) {
        return;
      }
      resumeInBlock();
      const followed = viewer === null ? [] : followedInBlock();
      const heldCreate = heldDecisionIn(followed, wave.id, viewer);
      const heldOpen = heldDecisionOpenIn(followed, wave.id, viewer);
      const writers = await import("@/lib/chain-waves/decisionWriters");
      if (left()) {
        return;
      }
      if (heldOpen !== null) {
        // Step 2 is in a block: it shows its own stage, and the copy goes
        // once it's final.
        onFinal.current = latestWhenFinal.current ?? null;
        setStep(1, "final");
        followFinal(2, heldOpen.txId, blockStage(heldOpen.phase));
      }
      if (heldCreate !== null) {
        const decisionId = writers.createdDecisionId(heldCreate.txId);
        setCreatedId(decisionId);
        followFinal(1, heldCreate.txId, blockStage(heldCreate.phase));
        // Step 2 may be in from a write this browser doesn't follow.
        const now =
          heldOpen === null
            ? await writers.chainDecisionNow(decisionId).catch(() => null)
            : null;
        if (!left() && now === "published") {
          doneAtHead();
        }
      }
      const noted = readNote(remember);
      if (heldCreate === null && heldOpen === null && noted !== null) {
        await lookUpNoted(noted, left);
      }
    };
    look()
      .catch(() => undefined)
      .finally(() => {
        if (!closed) {
          setChecking(false);
        }
      });
    return () => {
      closed = true;
    };
  }, [
    active,
    stepTwoOnly,
    viewer,
    wave.id,
    remember,
    followFinal,
    setStep,
    lookUpNoted,
    doneAtHead,
  ]);
  if (!active || !config) {
    return null;
  }

  const connectedWallet = (): Hex => {
    if (activeProfileProxy) {
      throw new ChainOperationError(
        "signer_mismatch",
        "A proxy can't act on the 6529 Network. Switch back to your own identity."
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
    const sent = sentStepOneOf(failure);
    if (sent !== null) {
      // Step 1 may still land: its decision is the one to open, noted for a
      // page opened again, and read until a block holds it or it's gone.
      setCreatedId(sent.decisionId);
      writeNote(remember, sent);
      watchSent(sent.createTxId);
      setError((failure as ChainOperationError).message);
      return;
    }
    setError(
      chainWavesErrorMessage(locale, failure, "decision") ??
        t(locale, "chainIdentity.action.declined")
    );
  };
  const run = async (work: () => Promise<void>): Promise<boolean> => {
    if (busy) {
      return false;
    }
    stopReads();
    started.current = true;
    setBusy(true);
    setError(null);
    onFinal.current = whenFinal ?? null;
    try {
      await work();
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
      txOf.current.clear();
      setCreatedId(null);
      // Step 1 is the one under way, so a wallet missing now fails it.
      setSteps(IDLE);
      setStep(1, "preparing");
      const wallet = connectedWallet();
      const { writeChainDecision } = await import(
        "@/lib/chain-waves/decisionWriters"
      );
      const { openTxId } = await writeChainDecision(config, wallet, {
        waveId: wave.chain_id ?? wave.id,
        scope: wave.id,
        draft,
        onProgress: setStep,
        onCreated: (receipt) => {
          // A block holds step 1: noted, so a page opened again offers
          // step 2 on this decision rather than a second step 1.
          setCreatedId(receipt.decisionId);
          writeNote(remember, receipt);
        },
        onInBlock: followFinal,
      });
      if (openTxId === null) {
        // Already open: nothing more goes in a block.
        settle(2, "final");
      }
    });

  const open = (decisionId: Hex) =>
    run(async () => {
      txOf.current.delete(2);
      setSteps((previous) => ({
        ...previous,
        1: previous[1] === "idle" ? "final" : previous[1],
      }));
      // Step 2 is the one under way, so a wallet missing now fails it.
      setStep(2, "preparing");
      const wallet = connectedWallet();
      const { openChainDecision } = await import(
        "@/lib/chain-waves/decisionWriters"
      );
      const openTxId = await openChainDecision(config, wallet, {
        decisionId,
        scope: wave.id,
        onProgress: setStep,
        onInBlock: followFinal,
      });
      if (openTxId === null) {
        settle(2, "final");
      }
    });

  const done = openAtHead || steps[2] === "in_block" || steps[2] === "final";
  const created = fell(steps[1]) ? null : createdId;
  const stepTwoLeft =
    created !== null && !checking && !done && stepTwoOpen(steps);
  const status = (
    <div className="tw-space-y-3 tw-text-sm tw-text-iron-300">
      {!stepTwoOnly && (
        <p className="tw-m-0">
          {t(locale, "chainIdentity.waves.decision.twoSignatures")}
        </p>
      )}
      {steps[1] !== "idle" && !openAtHead && (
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
            void open(created);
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
