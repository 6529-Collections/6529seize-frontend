"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/museum-catalogue";
import { useEffect, useRef, useState } from "react";
import { publicEnv } from "@/config/env";
import { formatInteger } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import { getMediaResolverSource } from "@/lib/media/decentralized-media";
import type { RegistryTrustFailure } from "@/lib/museum/onchain/registry";
import type {
  VerifyFailure,
  VerifyFailureReason,
  VerifyProgress,
  VerifyResult,
} from "./verifyInBrowser";

/** Failed records listed by name; the rest are counted. */
const LISTED_FAILURES = 10;

type VerifyState =
  | { readonly kind: "idle" }
  | { readonly kind: "running"; readonly progress: VerifyProgress }
  | { readonly kind: "done"; readonly result: VerifyResult }
  | { readonly kind: "stopped"; readonly done: number; readonly total: number }
  | { readonly kind: "untrusted"; readonly failure: RegistryTrustFailure }
  | { readonly kind: "failed" };

const UNTRUSTED: Readonly<Record<RegistryTrustFailure, MessageKey>> = {
  code: "museum.catalogue.home.verifyUntrusted.code",
  interface: "museum.catalogue.home.verifyUntrusted.interface",
  owner: "museum.catalogue.home.verifyUntrusted.owner",
};

const REASON: Readonly<Record<VerifyFailureReason, MessageKey>> = {
  unavailable: "museum.catalogue.home.verifyReason.unavailable",
  digest: "museum.catalogue.home.verifyReason.digest",
  cidMismatch: "museum.catalogue.home.verifyReason.cidMismatch",
  cidUnchecked: "museum.catalogue.home.verifyReason.cidUnchecked",
  arweave: "museum.catalogue.home.verifyReason.arweave",
  unsupported: "museum.catalogue.home.verifyReason.unsupported",
  record: "museum.catalogue.home.verifyReason.record",
  declaration: "museum.catalogue.home.verifyReason.declaration",
  textMismatch: "museum.catalogue.home.verifyReason.textMismatch",
  textUnchecked: "museum.catalogue.home.verifyReason.textUnchecked",
};

/** The result's sentence when the registry has no declaration that verified. */
const DECLARATION: Readonly<
  Record<Exclude<VerifyResult["declaration"], "verified">, MessageKey>
> = {
  missing: "museum.catalogue.home.verifyDeclaration.missing",
  mismatch: "museum.catalogue.home.verifyDeclaration.mismatch",
  multiple: "museum.catalogue.home.verifyDeclaration.multiple",
};

const BUTTON =
  "tw-inline-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-solid tw-px-5 tw-text-sm tw-font-semibold tw-transition-colors tw-duration-150 motion-reduce:tw-transition-none focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-black";
const PRIMARY = `${BUTTON} tw-border-primary-500 tw-bg-primary-600 tw-text-white hover:tw-border-primary-400 hover:tw-bg-primary-500`;
const SECONDARY = `${BUTTON} tw-border-iron-600 tw-bg-transparent tw-text-iron-100 hover:tw-border-iron-400`;

/**
 * The verification result as one sentence. A registry without a declaration
 * that verified says why no record counts; a partial result says how many
 * failed.
 */
function verifyResultText(
  result: VerifyResult,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (result.declaration !== "verified") {
    return t(locale, DECLARATION[result.declaration]);
  }
  if (result.failed.length > 0) {
    return t(locale, "museum.catalogue.home.verifyPartial", {
      failed: formatInteger(locale, result.failed.length),
      total: formatInteger(locale, result.total),
    });
  }
  const seconds = Math.max(1, Math.round(result.elapsedMs / 1000));
  const params = {
    verified: formatInteger(locale, result.verified),
    total: formatInteger(locale, result.total),
  };
  return seconds === 1
    ? t(locale, "museum.catalogue.home.verifyDoneOneSecond", params)
    : t(locale, "museum.catalogue.home.verifyDone", {
        ...params,
        seconds: formatInteger(locale, seconds),
      });
}

function progressText(
  progress: VerifyProgress,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (progress.phase === "registry") {
    return t(locale, "museum.catalogue.home.verifyReading");
  }
  if (progress.phase === "texts") {
    return t(locale, "museum.catalogue.home.verifyTexts");
  }
  return t(locale, "museum.catalogue.home.verifyProgress", {
    done: formatInteger(locale, progress.done),
    total: formatInteger(locale, progress.total),
  });
}

function statusText(
  state: VerifyState,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  switch (state.kind) {
    case "idle":
      return "";
    case "running":
      return progressText(state.progress, locale);
    case "done":
      return verifyResultText(state.result, locale);
    case "stopped":
      return t(locale, "museum.catalogue.home.verifyStopped", {
        done: formatInteger(locale, state.done),
        total: formatInteger(locale, state.total),
      });
    case "untrusted":
      return t(locale, UNTRUSTED[state.failure]);
    case "failed":
      return t(locale, "museum.catalogue.home.verifyFailed");
  }
}

/**
 * A passing result reads bright; a partial result, a registry without a
 * declaration that verified, or a refused registry reads as a failure.
 */
function statusTone(state: VerifyState): string {
  if (state.kind === "untrusted") return "tw-text-error";
  if (state.kind !== "done") return "tw-text-iron-300";
  const { declaration, failed } = state.result;
  return declaration !== "verified" || failed.length > 0
    ? "tw-text-error"
    : "tw-text-iron-50";
}

/** A record as the failure list names it: its label, else its shortened ID. */
function failureName(failure: VerifyFailure): string {
  if (failure.label.trim() !== "") return failure.label;
  const id = failure.subjectId;
  return `${id.slice(0, 10)}…${id.slice(-8)}`;
}

/** The records that did not verify, with their reasons; the first few by name. */
function FailureList({
  failed,
}: {
  readonly failed: readonly VerifyFailure[];
}) {
  const locale = useBrowserLocale();

  const listed = failed.slice(0, LISTED_FAILURES);
  const more = failed.length - listed.length;
  return (
    <ul
      aria-label={t(locale, "museum.catalogue.home.verifyFailuresLabel")}
      className="tw-m-0 tw-mt-3 tw-list-none tw-space-y-1 tw-p-0 tw-text-sm tw-leading-6 tw-text-iron-300"
    >
      {listed.map((failure) => (
        <li key={failure.subjectId} className="tw-break-words">
          {t(locale, "museum.catalogue.home.verifyFailure", {
            record: failureName(failure),
            reason: t(locale, REASON[failure.reason]),
          })}
        </li>
      ))}
      {more > 0 ? (
        <li>
          {t(locale, "museum.catalogue.home.verifyFailuresMore", {
            count: formatInteger(locale, more),
          })}
        </li>
      ) : null}
    </ul>
  );
}

function progressValue(progress: VerifyProgress): {
  value: number;
  max: number;
} | null {
  if (progress.phase === "records") {
    return { value: progress.done, max: Math.max(progress.total, 1) };
  }
  if (progress.phase === "texts") {
    return { value: progress.total, max: Math.max(progress.total, 1) };
  }
  return null;
}

/**
 * Verify: reads the registry from the visitor's browser and checks every
 * record against its on-chain digest. A contract that is not the registry the
 * Museum names, a registry without a declaration that verified, or a record
 * that fails, is reported as a failure, with the failed records and their
 * reasons. It runs only on request, can be stopped, and never holds up the
 * page.
 */
export function HomeVerify() {
  const locale = useBrowserLocale();

  const [state, setState] = useState<VerifyState>({ kind: "idle" });
  const [announcement, setAnnouncement] = useState("");
  const controller = useRef<AbortController | null>(null);
  const lastProgress = useRef<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  useEffect(() => () => controller.current?.abort(), []);

  const start = async () => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    lastProgress.current = { done: 0, total: 0 };
    setState({ kind: "running", progress: { phase: "registry" } });
    setAnnouncement(t(locale, "museum.catalogue.home.verifyReading"));
    try {
      const { verifyInBrowser, isAbortError, registryTrustFailureOf } =
        await import("./verifyInBrowser");
      try {
        const result = await verifyInBrowser({
          signal: abort.signal,
          resolverEndpoint: getMediaResolverSource(
            publicEnv.MEDIA_RESOLVER_ENDPOINT
          ),
          onProgress: (progress) => {
            if (abort.signal.aborted) return;
            if (progress.phase === "records") {
              lastProgress.current = {
                done: progress.done,
                total: progress.total,
              };
            }
            setState({ kind: "running", progress });
          },
        });
        if (abort.signal.aborted) return;
        setState({ kind: "done", result });
        setAnnouncement(verifyResultText(result, locale));
      } catch (error) {
        if (isAbortError(error)) {
          // A run that a newer one replaced leaves the newer run's state alone.
          if (controller.current !== abort) return;
          const { done, total } = lastProgress.current;
          const stopped: VerifyState =
            total === 0 ? { kind: "idle" } : { kind: "stopped", done, total };
          setState(stopped);
          setAnnouncement(statusText(stopped, locale));
          return;
        }
        const failure = registryTrustFailureOf(error);
        if (failure !== null && controller.current === abort) {
          const untrusted: VerifyState = { kind: "untrusted", failure };
          setState(untrusted);
          setAnnouncement(statusText(untrusted, locale));
          return;
        }
        throw error;
      }
    } catch {
      if (controller.current !== abort) return;
      setState({ kind: "failed" });
      setAnnouncement(t(locale, "museum.catalogue.home.verifyFailed"));
    } finally {
      if (controller.current === abort) controller.current = null;
    }
  };

  const stop = () => controller.current?.abort();
  const running = state.kind === "running";
  const bar = running ? progressValue(state.progress) : null;
  const text = statusText(state, locale);

  return (
    <div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-4">
        {running ? (
          <button type="button" onClick={stop} className={SECONDARY}>
            {t(locale, "museum.catalogue.home.verifyStop")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              void start();
            }}
            className={PRIMARY}
          >
            {t(
              locale,
              state.kind === "idle"
                ? "museum.catalogue.home.verify"
                : "museum.catalogue.home.verifyAgain"
            )}
          </button>
        )}
        {text === "" ? null : (
          <p
            className={`tw-m-0 tw-text-sm tw-tabular-nums tw-leading-6 ${statusTone(
              state
            )}`}
          >
            {text}
          </p>
        )}
      </div>
      {state.kind === "done" && state.result.failed.length > 0 ? (
        <FailureList failed={state.result.failed} />
      ) : null}
      {running ? (
        <div className="tw-mt-4 tw-h-px tw-w-full tw-max-w-md tw-bg-iron-800">
          {bar === null ? null : (
            <progress
              aria-label={t(
                locale,
                "museum.catalogue.home.verifyProgressLabel"
              )}
              value={bar.value}
              max={bar.max}
              className="tw-block tw-h-px tw-w-full tw-appearance-none tw-overflow-hidden tw-border-0 tw-bg-iron-800 [&::-moz-progress-bar]:tw-bg-primary-400 [&::-webkit-progress-bar]:tw-bg-iron-800 [&::-webkit-progress-value]:tw-bg-primary-400 [&::-webkit-progress-value]:tw-transition-[width] [&::-webkit-progress-value]:tw-duration-300 motion-reduce:[&::-webkit-progress-value]:tw-transition-none"
            />
          )}
        </div>
      ) : null}
      <p aria-live="polite" className="tw-sr-only">
        {announcement}
      </p>
    </div>
  );
}
