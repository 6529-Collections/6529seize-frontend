"use client";

import "@/i18n/namespaces/chain-identity";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useAuth } from "@/components/auth/Auth";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import { useChainViewer } from "@/components/chain-waves/useChainViewer";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { t } from "@/i18n/messages";
import {
  ChainOperationError,
  isRefusedNotFinal,
} from "@/lib/chain-identity/operation";
import {
  lostFrom,
  newReader,
  noteHolder,
  readNote,
  sentElsewhereOf,
  sentStepOneOf,
  sharedRead,
  stampRead,
  stepOneLost,
  tooLateOf,
  withdrawRead,
  type SentStage,
  type StepOne,
} from "@/lib/chain-waves/decisionNote";
import type { ChainDecisionStep } from "@/lib/chain-waves/decisionWriters";
import {
  heldDecisionIn,
  heldDecisionOpenIn,
} from "@/lib/chain-waves/heldWrites";
import { COMPETITION_BUTTON } from "./CompetitionState";
import { stageWords, type StepStage } from "./chainDecisionSteps";

/**
 * Publishing a decision in a wave that moved to the 6529 Network: two
 * wallet signatures, said up front, with each step's progress, and a way to
 * open a draft step 1 left on the chain. The writer loads on the first
 * publish, so the editor's first load doesn't carry it.
 */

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

/**
 * How often, and how many times, a visible page reads a step 1 sent but not
 * in a block; then SLOWER times as often, until a read can say whether it
 * can't land any more (`stepOneLost`). A read another tab made less than
 * one wait ago (SENT_CHECK_MS at least) is taken instead.
 */
const SENT_CHECK_MS = 15_000;
const SENT_CHECKS = 40;
const SLOWER = 20;
/**
 * Past the hour after step 1's time, how many times a read with no answer is
 * tried again.
 */
const FAILED_RETRIES = 3;

const hidden = (): boolean =>
  typeof document !== "undefined" && document.visibilityState === "hidden";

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
   * Step 1 may land, or is in a block: publishing again would make a
   * second decision, so at most step 2 is offered. Taken back once step 1
   * can't land, and publishing is offered again.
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
 * step 1 it signed (decisionNote.ts); `checkEveryMs` how often a step 1
 * sent but not in a block is read again.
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
  const notes = useMemo(() => noteHolder(remember), [remember]);
  /**
   * The decision step 1 made, which step 2 opens. A step 1 this browser
   * noted for the draft before this page opened is that decision, once a
   * read says where it stands.
   */
  const [createdId, setCreatedId] = useState<Hex | null>(() =>
    stepTwoOnly ? null : (notes.read()?.decisionId ?? null)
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
  /**
   * Each watch's own token: an earlier watch stops when a later one starts,
   * a publish begins, or the page closes.
   */
  const watching = useRef(0);
  const sentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  /** Ends a watch's wait for a hidden page to be shown again. */
  const unpark = useRef<(() => void) | null>(null);
  /** Takes back the watch's read stamp while its read is still under way. */
  const withdraw = useRef<(() => void) | null>(null);
  /**
   * A step 1 refused in a block not final: that refusal may not stand, so
   * Publish stays away, with no Open, until it's final.
   */
  const [refused, setRefused] = useState(false);
  /** The step 1 the wallet signed last, from its signature on. */
  const signedOne = useRef<StepOne | null>(null);
  /** Set once the page is closed: a read begun before then stops there. */
  const unmounted = useRef(false);
  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);
  const latestWhenFinal = useRef(whenFinal);
  useEffect(() => {
    latestWhenFinal.current = whenFinal;
  }, [whenFinal]);
  const stopReads = useCallback(() => {
    watching.current += 1;
    clearTimeout(sentTimer.current);
    unpark.current?.();
    unpark.current = null;
    withdraw.current?.();
    withdraw.current = null;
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
        notes.write(null);
      }
      if (step === 2 && phase === "final") {
        notes.write(null);
        const run = onFinal.current;
        onFinal.current = null;
        run?.();
      }
    },
    [notes]
  );
  /**
   * Takes one read of a step 1 sent but not in a block; true once the watch
   * is over. Publish comes back only when it can't land any more: refused
   * once final, or unknown to the node an hour past its expiresAt
   * (`stepOneLost`). A step 1 whose refusal wasn't final keeps its stage
   * shown until it is.
   */
  const sentRead = useCallback(
    (sent: StepOne, stage: SentStage, wasRefused: boolean): boolean => {
      if (stepOneLost(stage, sent.expiresAt)) {
        notes.write(null);
        setCreatedId(null);
        setRefused(false);
        setError(null);
        setStep(1, stage === "failed" ? "failed" : "error");
        return true;
      }
      // A block holds it: the message that it isn't in one goes.
      if (stage === "final") {
        setCreatedId(sent.decisionId);
        setRefused(false);
        setError(null);
        settle(1, "final");
        return true;
      }
      if (stage === "in_block" && !wasRefused) {
        setError(null);
        setStep(1, "in_block");
      }
      return false;
    },
    [notes, setStep, settle]
  );
  /**
   * Reads a step 1 sent but not in a block until a block holds it final or
   * it can't land any more (`sentRead`). Only a visible page reads: a
   * hidden one reads once when it's shown again, and those waits don't
   * count. A read another tab made less than one wait ago is taken rather
   * than made again, so N tabs make one read a wait.
   */
  const watchSent = useCallback(
    (sent: StepOne, wasRefused = false) => {
      stopReads();
      // A write that ends after the page closed starts no reads there.
      if (unmounted.current) {
        return;
      }
      const token = watching.current;
      const reader = newReader();
      // A page the browser closes stops no watch, so its read is taken back
      // as the page goes, too.
      const leave = () => withdrawRead(sent.createTxId, reader);
      globalThis.addEventListener("pagehide", leave);
      withdraw.current = () => {
        globalThis.removeEventListener("pagehide", leave);
        leave();
      };
      const lostAt = lostFrom(sent.expiresAt);
      let checks = 0;
      let retries = 0;
      const live = () => watching.current === token;
      const after = (ms: number) => {
        sentTimer.current = setTimeout(() => {
          void check().catch(() => undefined);
        }, ms);
      };
      /** The wait between reads now: slower after SENT_CHECKS of them. */
      const pace = () =>
        checks < SENT_CHECKS ? checkEveryMs : checkEveryMs * SLOWER;
      const next = (failed: boolean) => {
        checks += 1;
        // Both phases end once the hour past step 1's time is over; a read
        // with no answer then is tried again at the slower pace.
        const open = lostAt === null || Date.now() <= lostAt;
        if (!open && failed && retries < FAILED_RETRIES) {
          retries += 1;
          after(checkEveryMs * SLOWER);
        } else if (open && (checks < SENT_CHECKS || lostAt !== null)) {
          after(pace());
        }
      };
      const check = async (): Promise<void> => {
        if (!live()) {
          return;
        }
        if (hidden()) {
          const shown = () => {
            if (!hidden()) {
              unpark.current?.();
              unpark.current = null;
              void check().catch(() => undefined);
            }
          };
          document.addEventListener("visibilitychange", shown);
          unpark.current = () =>
            document.removeEventListener("visibilitychange", shown);
          return;
        }
        // Another tab's read counts for one wait at this page's pace, and
        // for SENT_CHECK_MS at least.
        const shared = sharedRead(
          remember,
          sent.createTxId,
          reader,
          Math.max(SENT_CHECK_MS, pace())
        );
        let stage = shared?.checked ?? null;
        if (shared === null) {
          stampRead(remember, sent.createTxId, reader, null);
          const { sentStepOne } = await import(
            "@/lib/chain-waves/decisionWriters"
          );
          stage = await sentStepOne(sent.createTxId).catch(() => null);
          if (!live()) {
            return;
          }
          if (stage !== null) {
            stampRead(remember, sent.createTxId, reader, stage);
          }
        }
        if (stage !== null && sentRead(sent, stage, wasRefused)) {
          return;
        }
        next(stage === null);
      };
      after(checkEveryMs);
    },
    [checkEveryMs, remember, sentRead, stopReads]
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
    notes.write(null);
    setOpenAtHead(true);
    latestWhenFinal.current?.();
  }, [notes]);
  /**
   * The draft step 1 made can't be opened any more: its first result time
   * has passed. Its note goes, the page says so, and Publish comes back; a
   * second decision isn't a duplicate then.
   */
  const dropTooLate = useCallback(() => {
    stopReads();
    txOf.current.clear();
    notes.write(null);
    setCreatedId(null);
    setSteps(IDLE);
    setError(t(locale, "chainIdentity.waves.decision.tooLate"));
  }, [locale, notes, stopReads]);
  /**
   * Where the step 1 this browser noted stands, when it follows no block of
   * it: a draft is offered for step 2 alone; a decision already published
   * is done, and the copy and the note go; a draft past its first result
   * time brings Publish back; so does one the head doesn't hold when its
   * step 1 can't land any more (`stepOneLost`). Else step 1 is read on. A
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
      if (now === "too_late") {
        dropTooLate();
        return;
      }
      const stage = await sentStepOne(note.createTxId).catch(
        () => "pending" as const
      );
      if (left()) {
        return;
      }
      const gone = stage === "gone" || stage === "failed";
      if (now === null && stepOneLost(stage, note.expiresAt)) {
        notes.write(null);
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
      watchSent(note);
    },
    [doneAtHead, dropTooLate, notes, setStep, watchSent]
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
        if (!left() && now === "too_late") {
          dropTooLate();
        }
      }
      const noted = notes.read();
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
    notes,
    followFinal,
    setStep,
    lookUpNoted,
    doneAtHead,
    dropTooLate,
  ]);
  // Another tab of this browser notes a step 1 for this draft: this one
  // shows no Publish, and reads it as a page opened again does.
  useEffect(() => {
    if (!active || stepTwoOnly || busy || refused || createdId !== null) {
      return;
    }
    return notes.watch((noted) => {
      stopReads();
      setCreatedId(noted.decisionId);
      void lookUpNoted(noted, () => unmounted.current);
    });
  }, [
    active,
    stepTwoOnly,
    busy,
    refused,
    createdId,
    notes,
    lookUpNoted,
    stopReads,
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
    if (tooLateOf(failure) && !stepTwoOnly) {
      dropTooLate();
      return;
    }
    if (sentElsewhereOf(failure)) {
      // Nothing went out: the page reads the other tab's step 1 instead.
      setSteps(IDLE);
      setError(t(locale, "chainIdentity.waves.decision.sentElsewhere"));
      return;
    }
    const pending =
      failure instanceof ChainOperationError && failure.reason === "timeout";
    setStep(current.current, pending ? "pending" : "error");
    const sent = sentStepOneOf(failure);
    if (sent !== null) {
      // Step 1 may still land: its decision is the one to open, noted for a
      // page opened again, and read until a block holds it or it can't land.
      setCreatedId(sent.decisionId);
      notes.write(sent);
      watchSent(sent);
      setError((failure as ChainOperationError).message);
      return;
    }
    const signed = signedOne.current;
    if (current.current === 1 && signed !== null) {
      if (isRefusedNotFinal(failure)) {
        // The refusal may not stand: no Publish until it's final.
        setRefused(true);
        watchSent(signed, true);
      } else {
        // Refused for good, or never sent: the note made at the signature goes.
        notes.write(null);
      }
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
      // A watch of an earlier step 1 ends; Open leaves it reading.
      stopReads();
      const noted = notes.read();
      if (noted !== null) {
        // Another tab of this browser sent step 1 for this draft: it may
        // land, so it's read, as on a page opened again, not sent twice.
        setCreatedId(noted.decisionId);
        await lookUpNoted(noted, () => unmounted.current);
        return;
      }
      signedOne.current = null;
      setRefused(false);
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
        // Another tab may have sent its step 1 while this wallet asked.
        mayStillSend: () => readNote(remember) === null,
        onSigned: (sent) => {
          // Noted from the signature on, so a page closed before a block
          // holds step 1 opens again without Publish.
          signedOne.current = sent;
          notes.write(sent);
        },
        onCreated: (receipt) => {
          // A block holds step 1: step 2 is offered on its decision.
          setCreatedId(receipt.decisionId);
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
  return {
    publish,
    open,
    busy,
    done,
    created: created !== null || refused,
    status,
  };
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
