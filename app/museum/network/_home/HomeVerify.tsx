"use client";

import "@/i18n/namespaces/museum-catalogue";
import { useEffect, useRef, useState } from "react";
import { publicEnv } from "@/config/env";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { getMediaResolverSource } from "@/lib/media/decentralized-media";
import type { VerifyProgress, VerifyResult } from "./verifyInBrowser";

const locale = DEFAULT_LOCALE;

type VerifyState =
  | { readonly kind: "idle" }
  | { readonly kind: "running"; readonly progress: VerifyProgress }
  | { readonly kind: "done"; readonly result: VerifyResult }
  | { readonly kind: "stopped"; readonly done: number; readonly total: number }
  | { readonly kind: "failed" };

const BUTTON =
  "tw-inline-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-solid tw-px-5 tw-text-sm tw-font-semibold tw-transition-colors tw-duration-150 motion-reduce:tw-transition-none focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-black";
const PRIMARY = `${BUTTON} tw-border-primary-500 tw-bg-primary-600 tw-text-white hover:tw-border-primary-400 hover:tw-bg-primary-500`;
const SECONDARY = `${BUTTON} tw-border-iron-600 tw-bg-transparent tw-text-iron-100 hover:tw-border-iron-400`;

/** The verification result as one sentence. */
function verifyResultText(result: VerifyResult): string {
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

function progressText(progress: VerifyProgress): string {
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

function statusText(state: VerifyState): string {
  switch (state.kind) {
    case "idle":
      return "";
    case "running":
      return progressText(state.progress);
    case "done":
      return verifyResultText(state.result);
    case "stopped":
      return t(locale, "museum.catalogue.home.verifyStopped", {
        done: formatInteger(locale, state.done),
        total: formatInteger(locale, state.total),
      });
    case "failed":
      return t(locale, "museum.catalogue.home.verifyFailed");
  }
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
 * record against its on-chain digest. It runs only on request, can be
 * stopped, and never holds up the page.
 */
export function HomeVerify() {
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
      const { verifyInBrowser, isAbortError } =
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
        setAnnouncement(verifyResultText(result));
      } catch (error) {
        if (isAbortError(error)) {
          const { done, total } = lastProgress.current;
          const stopped: VerifyState =
            total === 0 ? { kind: "idle" } : { kind: "stopped", done, total };
          setState(stopped);
          setAnnouncement(statusText(stopped));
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
  const text = statusText(state);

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
            className={`tw-m-0 tw-text-sm tw-tabular-nums tw-leading-6 ${
              state.kind === "done" ? "tw-text-iron-50" : "tw-text-iron-300"
            }`}
          >
            {text}
          </p>
        )}
      </div>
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
