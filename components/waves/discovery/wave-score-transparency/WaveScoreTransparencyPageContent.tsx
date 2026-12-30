"use client";

import "@/i18n/namespaces/wave-discovery-score";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useRef, useState, type FormEvent } from "react";

import { useSetTitle } from "@/contexts/TitleContext";
import type { ApiWave } from "@/generated/models/ApiWave";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { fetchWaveById, searchWavesByName } from "@/services/api/waves-v2-api";
import type { SidebarWave } from "@/types/waves.types";
import { ArrowLongLeftIcon } from "@heroicons/react/24/outline";
import Link from "next/link";

import {
  CalculatorPanel,
  FormulaPipeline,
  FormulaSummary,
} from "./OverviewPanels";
import { WaveScoreResult } from "./WaveScoreResult";
import {
  DEFAULT_BACK_HREF,
  getBackLinkLabel,
  formatScore,
  getCalculatorError,
  type CalculatorError,
  hasFormulaMetadata,
  parseWaveIdFromInput,
  sanitizeReturnTo,
  scrollElementIntoNearestView,
} from "./scoreUtils";
import type { CalculatorStatus } from "./types";

export function WaveScoreTransparencyPage({
  initialReturnTo,
}: {
  readonly initialReturnTo?: string | null | undefined;
}) {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "waveDiscoveryScore.labels.pageTitle"));

  const [input, setInput] = useState("");
  const [status, setStatus] = useState<CalculatorStatus>("idle");
  const [error, setError] = useState<CalculatorError | null>(null);
  const errorMessage =
    error && ("key" in error ? t(locale, error.key) : error.message);
  const [wave, setWave] = useState<ApiWave | null>(null);
  const [matches, setMatches] = useState<SidebarWave[]>([]);
  const returnTo = sanitizeReturnTo(initialReturnTo) ?? DEFAULT_BACK_HREF;
  const resultContainerRef = useRef<HTMLDivElement>(null);

  const currentScore = wave?.wave_score ?? null;
  const apiHasFormulaMetadata =
    currentScore !== null && hasFormulaMetadata(currentScore);
  const backLinkLabel = getBackLinkLabel(returnTo, locale);

  const loadWave = async (waveId: string) => {
    setStatus("loading");
    setError(null);
    setWave(null);
    try {
      const nextWave = await fetchWaveById({ waveId });
      setWave(nextWave);
      setStatus("success");
      if (typeof globalThis.requestAnimationFrame === "function") {
        globalThis.requestAnimationFrame(() => {
          scrollElementIntoNearestView(resultContainerRef.current);
        });
      } else {
        setTimeout(() => {
          scrollElementIntoNearestView(resultContainerRef.current);
        }, 0);
      }
    } catch (loadError) {
      setStatus("error");
      setError(getCalculatorError(loadError));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedInput = input.trim();
    setWave(null);
    if (trimmedInput.length < 2) {
      setStatus("error");
      setError({ key: "waves.discoveryScore.calculator.enterReference" });
      return;
    }

    setStatus("loading");
    setError(null);
    setMatches([]);

    const waveId = parseWaveIdFromInput(trimmedInput);
    if (waveId) {
      await loadWave(waveId);
      return;
    }

    try {
      const searchMatches = await searchWavesByName({
        name: trimmedInput,
        pageSize: 5,
      });
      if (searchMatches.length === 0) {
        setStatus("error");
        setError({ key: "waves.discoveryScore.calculator.noMatches" });
        return;
      }

      setMatches(searchMatches);
      const exactMatch =
        searchMatches.find(
          (match) => match.name.toLowerCase() === trimmedInput.toLowerCase()
        ) ?? searchMatches[0];

      if (exactMatch) {
        await loadWave(exactMatch.id);
      }
    } catch (searchError) {
      setStatus("error");
      setError(getCalculatorError(searchError));
    }
  };

  return (
    <div className="tw-pb-4">
      <div className="tw-mx-auto tw-max-w-7xl tw-space-y-8">
        <section className="tw-grid tw-gap-6 xl:tw-grid-cols-[minmax(0,0.9fr)_minmax(380px,1.1fr)]">
          <div className="tw-rounded-lg tw-bg-iron-950/50 tw-p-5 tw-ring-1 tw-ring-inset tw-ring-white/10 md:tw-p-6">
            <Link
              href={returnTo}
              className="tw-text-primary-200 desktop-hover:hover:tw-text-primary-100 tw-inline-flex tw-items-center tw-gap-2 tw-text-sm tw-font-medium tw-no-underline tw-transition focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
            >
              <ArrowLongLeftIcon className="tw-size-4" aria-hidden="true" />
              {backLinkLabel}
            </Link>
            <p className="tw-mt-5 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-500">
              {t(locale, "waveScore.navigation.breadcrumb")}
            </p>
            <h1 className="tw-mt-5 tw-text-3xl tw-font-semibold tw-leading-tight tw-text-white md:tw-text-4xl">
              {t(locale, "waves.discoveryScore.transparency.heading")}
            </h1>
            <p className="tw-mt-4 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
              {t(locale, "waveScore.navigation.description")}
            </p>
          </div>

          <CalculatorPanel
            input={input}
            status={status}
            error={errorMessage}
            matches={matches}
            onInputChange={setInput}
            onSubmit={handleSubmit}
            onSelectMatch={(waveId) => {
              void loadWave(waveId);
            }}
          />
        </section>

        <p role="status" aria-atomic="true" className="tw-sr-only">
          {wave &&
            currentScore &&
            t(locale, "waveDiscoveryScore.labels.resultLoaded", {
              waveName: wave.name,
              score: formatScore(currentScore.visibility_score, locale),
            })}
          {wave &&
            !currentScore &&
            t(locale, "waveDiscoveryScore.labels.noScoreLoaded", {
              waveName: wave.name,
            })}
        </p>

        {wave && (
          <div
            ref={resultContainerRef}
            className="tw-animate-slideUp tw-space-y-3 motion-reduce:tw-animate-none"
          >
            {currentScore && (
              <div
                className={`tw-rounded-lg tw-p-4 tw-text-sm tw-ring-1 tw-ring-inset ${
                  apiHasFormulaMetadata
                    ? "tw-bg-emerald-500/10 tw-text-emerald-100 tw-ring-emerald-400/25"
                    : "tw-bg-amber-500/10 tw-text-amber-100 tw-ring-amber-400/25"
                }`}
              >
                {apiHasFormulaMetadata
                  ? t(
                      locale,
                      "waves.discoveryScore.transparency.apiConstantsNotice"
                    )
                  : t(
                      locale,
                      "waves.discoveryScore.transparency.fallbackConstantsNotice"
                    )}
              </div>
            )}
            <WaveScoreResult wave={wave} />
          </div>
        )}

        <FormulaPipeline />

        <FormulaSummary />
      </div>
    </div>
  );
}
