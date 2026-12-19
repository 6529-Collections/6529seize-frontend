"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { Address, Hex, TransactionReceipt } from "viem";
import { useConfig, useSignTypedData, useWriteContract } from "wagmi";
import { getAccount } from "wagmi/actions";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";

import { CreateRunError } from "@/lib/stream/createErrors";
import { getStreamInstance } from "@/lib/stream/instances";
import { STREAM_CHAIN } from "@/lib/stream/clientSource";

import { sendCreation } from "./sendCreation";
import { sepoliaTxUrl } from "./format";
import { runAfterReplacement } from "./replacedRetry";
import { markRunActive } from "./runInProgress";
import { runStepList } from "./runStepList";
import { TxStatus } from "./TxStatus";
import { errorNameOf, sendStreamTx, StreamTxError, type TxRequest, type TxState } from "./sendStreamTx";
import { useWalletTransaction } from "./useWalletTransaction";
import { useStreamWallet, WalletGate } from "./WalletGate";

export interface StepIo {
  readonly account: Address;
  /** Simulates, sends, waits for the block. Throws when it fails. */
  send(request: TxRequest, calls?: readonly string[]): Promise<TransactionReceipt>;
  /** Asks the wallet for an EIP-712 signature. */
  signTypedData(data: unknown): Promise<Hex>;
}

export interface Step<Context> {
  readonly id: string;
  /** What this step does, in a few words. */
  readonly label: string;
  /** One line: what it costs or why it is needed. */
  readonly help?: string | undefined;
  /** Runs the step. Returns false when the chain already has it (nothing sent). */
  run(context: Context, io: StepIo): Promise<boolean | void>;
  /**
   * Steps of one group depend on each other but not on other groups: when one
   * fails (other than a wallet rejection), the rest of its group waits and the
   * run goes on with the next group. Steps without a group stop the run.
   */
  readonly group?: string | undefined;
}

// Deterministic refusals explain the pause. Only the stopped call
// indicates that reconciliation reached a new wallet request.
function checkMessage(error: unknown, blocked: StreamTxError): string {
  if (error === blocked) return "creationChecked";
  if (error instanceof CreateRunError && ["gateClosed", "contentMinted", "packageRevoked"].includes(error.errorName)) {
    return error.errorName;
  }
  return "creationUnknown";
}

type StepStatus = "waiting" | "running" | "done" | "skipped" | "failed";

const STATUS_TONE: Record<StepStatus, string> = {
  done: "tw-bg-emerald-400/15 tw-text-emerald-400",
  skipped: "tw-bg-emerald-400/15 tw-text-emerald-400",
  failed: "tw-bg-red/15 tw-text-red",
  running: "tw-bg-primary-500/20 tw-text-primary-300",
  waiting: "tw-bg-white/[0.06] tw-text-iron-400",
};

/**
 * Runs a list of transactions in order with visible progress. Each step checks
 * the chain first, so "Continue" after a failure resumes where it stopped.
 */
export function StepRunner<Context>({
  steps,
  context,
  startLabel,
  onFinished,
  onDeferred,
  disabled = false,
  protectCreation = false,
}: {
  readonly steps: readonly Step<Context>[];
  readonly context: Context;
  readonly startLabel: string;
  readonly onFinished?: ((context: Context) => void) | undefined;
  readonly disabled?: boolean | undefined;
  readonly onDeferred?: (context: Context, owner: { account: Address; instance: Address }) => void;
  readonly protectCreation?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const { writeContractAsync } = useWriteContract();
  const { signTypedDataAsync } = useSignTypedData();
  const walletTransaction = useWalletTransaction();
  const config = useConfig();
  const owner = useRef<{ account: Address; instance: Address } | null>(null);
  const active = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [statuses, setStatuses] = useState<Record<string, StepStatus>>({});
  const [hashes, setHashes] = useState<Record<string, Hex[]>>({});
  const [current, setCurrent] = useState<{ id: string; tx: TxState; checking?: boolean } | null>(null);
  const [running, setRunning] = useState(false);
  const [completion, setCompletion] = useState<{ context: Context } | null>(null);
  const finished = completion === null && steps.every((step) => {
    const status = statuses[step.id];
    return status === "done" || status === "skipped";
  });

  const checking = protectCreation && current !== null && (current.checking === true || current.tx.error === "creationUnknown" || current.tx.error === "creationWallet");
  const resumeLabel = checking ? t(locale, "streamSepolia.steps.check") : t(locale, "streamSepolia.steps.continue");
  const runAll = async (account: Address) => {
    if (active.current) return;
    const instance = getStreamInstance().addresses.stream;
    owner.current ??= { account, instance };
    active.current = true;
    const checkWallet = () => {
      const wallet = getAccount(config);
      if (!mounted.current || owner.current?.account !== account || !wallet.isConnected || wallet.address?.toLowerCase() !== account.toLowerCase()) throw new StreamTxError("wrongAccount");
      if (owner.current.instance !== instance || wallet.chainId !== STREAM_CHAIN.id || getStreamInstance().addresses.stream !== instance) throw new StreamTxError("chain");
    };
    const ownsRun = () => {
      try {
        checkWallet();
        return true;
      } catch {
        return false;
      }
    };
    const finish = () => {
      if (protectCreation && !ownsRun()) {
        // The run is complete. Only the original owner may resume navigation.
        if (mounted.current) setCompletion({ context });
        if (owner.current) onDeferred?.(context, owner.current);
        return;
      }
      if (mounted.current) onFinished?.(context);
    };
    setRunning(true);
    const rememberHash = (id: string, hash: Hex) => {
      setHashes((all) => ((all[id] ?? []).includes(hash) ? all : { ...all, [id]: [...(all[id] ?? []), hash] }));
    };
    const ioFor = (step: Step<Context>): StepIo => ({
      account,
      send: (request, calls) => {
        const args: Parameters<typeof sendStreamTx>[0] = {
          account,
          request,
          writeContractAsync: writeContractAsync as never,
          walletTransaction,
          onState: (tx) => {
            if (tx.hash) rememberHash(step.id, tx.hash);
            setCurrent({ id: step.id, tx });
          },
        };
        return protectCreation ? sendCreation(args, { instance, calls, checkWallet }) : sendStreamTx(args);
      },
      signTypedData: async (data) => {
        if (protectCreation) checkWallet();
        setCurrent({ id: step.id, tx: { phase: "wallet" } });
        // Signed by the run's account, never whichever account the wallet has selected now.
        return signTypedDataAsync({ ...(data as object), account } as never);
      },
    });
    const failureOf = (step: Step<Context>, error: unknown, previousHash?: Hex) => ({
      id: step.id,
      tx: {
        phase: "error" as const,
        hash: error instanceof StreamTxError ? (error.hash ?? previousHash) : previousHash,
        error: errorNameOf(error),
      },
    });
    const checkStep = async (pending: NonNullable<typeof current>) => {
      const pause = () => setCurrent({ id: pending.id, tx: { ...pending.tx, error: "creationWallet" } });
      if (!ownsRun()) { pause(); return; }
      const step = steps.find((entry) => entry.id === pending.id);
      if (!step) return;
      // Even a missing hash can be reconciled by the contract's lookup.
      // No other step runs, and neither signature nor transaction can open.
      // Keep the explorer link on pending.tx. The stopped call has no hash
      // and must not bind an earlier transaction to a rebuilt request.
      const blocked = new StreamTxError("creationUnknown");
      const stop = () => Promise.reject(blocked);
      try {
        await step.run(context, { account, send: stop, signTypedData: stop });
      } catch (error) {
        if (!ownsRun()) { pause(); return; }
        const message = checkMessage(error, blocked);
        setCurrent({ id: step.id, tx: { ...pending.tx, error: message }, checking: error !== blocked });
        return;
      }
      if (!ownsRun()) { pause(); return; }
      if (pending.tx.hash) rememberHash(step.id, pending.tx.hash);
      setStatuses((all) => ({ ...all, [step.id]: "skipped" }));
      setCurrent(null);
      await queryClient.invalidateQueries({ queryKey: [QueryKey.STREAM_SEPOLIA] });
      if (steps.every(({ id }) => id === step.id || statuses[id] === "done" || statuses[id] === "skipped")) finish();
    };
    try {
      if (completion) {
        if (ownsRun()) {
          setCompletion(null);
          onFinished?.(completion.context);
        }
        return;
      }
      if (checking) {
        await checkStep(current);
        return;
      }
      const result = await runStepList(steps, {
        isDone: (step) => statuses[step.id] === "done" || statuses[step.id] === "skipped",
        onStart: (step) => {
          setStatuses((all) => ({ ...all, [step.id]: "running" }));
          setCurrent({ id: step.id, tx: { phase: "idle" } });
        },
        run: (step) =>
          runAfterReplacement({
            // Either way the same call may be on chain under another hash: read before showing the error.
            isReplaced: (error) => ["replaced", "outcomeUnknown"].includes(errorNameOf(error)),
            run: (canSend) => {
              const io = ioFor(step);
              if (protectCreation) checkWallet();
              if (canSend) return step.run(context, io);
              // After a replaced transaction the step only reads: a prompt it would open stops it.
              const stop = () => Promise.reject(new StreamTxError("replaced"));
              return step.run(context, { account: io.account, send: stop, signTypedData: stop });
            },
          }),
        onDone: (step, sent) => setStatuses((all) => ({ ...all, [step.id]: sent ? "done" : "skipped" })),
        onFail: (step, error) => {
          setStatuses((all) => ({ ...all, [step.id]: "failed" }));
          setCurrent((previous) => failureOf(step, error, previous?.tx.hash));
        },
      });
      if (result.status !== "finished") {
        // The failure that stopped the run, or the first group that failed. Steps that went
        // through changed the chain: refresh so they show without a reload.
        setCurrent((previous) => (result.status === "partial" ? failureOf(result.step, result.error) : previous));
        await queryClient.invalidateQueries({ queryKey: [QueryKey.STREAM_SEPOLIA] });
        return;
      }
      setCurrent(null);
      await queryClient.invalidateQueries({ queryKey: [QueryKey.STREAM_SEPOLIA] });
      finish();
    } finally {
      active.current = false;
      setRunning(false);
    }
  };

  const anyStarted = Object.keys(statuses).length > 0;
  const inProgress = anyStarted && !finished;
  // An instance switch asks first while this run has started and not finished.
  useEffect(() => (inProgress ? markRunActive() : undefined), [inProgress]);
  return (
    <StepRunnerView
      steps={steps}
      statuses={statuses}
      hashes={hashes}
      current={current}
      running={running}
      disabled={disabled && !completion}
      finished={finished}
      label={anyStarted ? resumeLabel : startLabel}
      onRun={runAll}
    />
  );
}

function StepRunnerView<Context>({
  steps,
  statuses,
  hashes,
  current,
  running,
  disabled,
  finished,
  label,
  onRun,
}: {
  readonly steps: readonly Step<Context>[];
  readonly statuses: Record<string, StepStatus>;
  readonly hashes: Record<string, Hex[]>;
  readonly current: { id: string; tx: TxState } | null;
  readonly running: boolean;
  readonly disabled: boolean;
  readonly finished: boolean;
  readonly label: string;
  readonly onRun: (account: Address) => void;
}) {
  const locale = useBrowserLocale();
  const account = useStreamWallet().address;
  return (
    <div>
      <ol className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0">
        {steps.map((step, index) => {
          const status = statuses[step.id] ?? "waiting";
          return (
            <li
              key={step.id}
              className="tw-grid tw-grid-cols-[1.75rem_minmax(0,1fr)] tw-gap-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-py-3"
            >
              <span
                aria-hidden="true"
                className={`tw-flex tw-h-7 tw-w-7 tw-items-center tw-justify-center tw-rounded-md tw-text-xs tw-font-semibold ${STATUS_TONE[status]}`}
              >
                {status === "done" || status === "skipped" ? "âœ“" : index + 1}
              </span>
              <div className="tw-min-w-0">
                <p className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-100">
                  {step.label}
                  <span className="tw-sr-only">
                    {" "}
                    {t(locale, `streamSepolia.steps.status.${status}`)}
                  </span>
                </p>
                {step.help ? <p className="tw-m-0 tw-mt-0.5 tw-text-xs tw-text-iron-500">{step.help}</p> : null}
                {status === "skipped" ? (
                  <p className="tw-m-0 tw-mt-0.5 tw-text-xs tw-text-iron-500">{t(locale, "streamSepolia.steps.already")}</p>
                ) : null}
                {(hashes[step.id] ?? []).length > 0 && current?.id !== step.id ? (
                  <p className="tw-m-0 tw-mt-1 tw-flex tw-flex-wrap tw-gap-x-3 tw-text-xs">
                    {(hashes[step.id] ?? []).map((hash) => (
                      <a key={hash} href={sepoliaTxUrl(hash)} target="_blank" rel="noreferrer" className="tw-text-primary-300 tw-underline tw-underline-offset-4">
                        {t(locale, "streamSepolia.tx.view")}
                      </a>
                    ))}
                  </p>
                ) : null}
                {current?.id === step.id ? <TxStatus state={current.tx} /> : null}
              </div>
            </li>
          );
        })}
      </ol>
      {finished ? null : (
        <div className="tw-mt-4">
          {/* The wallet is asked for here, when the steps are about to start. */}
          <WalletGate reason={t(locale, "streamSepolia.steps.connect")}>
            <Button
              variant="action"
              size="md"
              loading={running}
              disabled={running || disabled || !account}
              onClick={() => account && onRun(account)}
            >
              {label}
            </Button>
          </WalletGate>
        </div>
      )}
    </div>
  );
}
