"use client";

import "@/i18n/namespaces/profile-display";
import WavesIcon from "@/components/common/icons/WavesIcon";
import Button from "@/components/utils/button/Button";
import ButtonLink from "@/components/utils/button/ButtonLink";
import { Spinner } from "@/components/dotLoader/DotLoader";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-curation";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { formatWaveCount } from "@/i18n/wave-counts";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import {
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ChevronDownIcon,
} from "@heroicons/react/24/outline";
import Image from "next/image";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { CREATE_WAVE_HREF, getWaveHref } from "./userPageProfileWave.helpers";
import type { resolveWavePickerViewState } from "./userPageProfileWave.helpers";

type WavePickerVariant = "panel" | "dropdown" | "mobile-sheet";
type WavePickerState = ReturnType<typeof resolveWavePickerViewState>;
type ReadyWavePickerState = Extract<WavePickerState, { kind: "ready" }>;

function formatWaveSummary(locale: MessageLocale, metrics: ApiWave["metrics"]) {
  return t(locale, "profileDisplay.waveCounts", {
    posts: formatWaveCount(
      locale,
      "profileDisplay.wavePosts",
      metrics.drops_count
    ),
    joined: t(locale, "profileDisplay.waveParticipants", {
      count: formatInteger(locale, metrics.subscribers_count),
    }),
  });
}

function CompactCandidateWaveRow({
  wave,
  isSelected,
  isSubmitting,
  onSelect,
  isMobileSheet,
}: {
  readonly wave: ApiWave;
  readonly isSelected: boolean;
  readonly isSubmitting: boolean;
  readonly onSelect: (waveId: string) => void;
  readonly isMobileSheet: boolean;
}) {
  const uiLocale = useBrowserLocale();

  let trailingIndicator: ReactNode = null;

  if (isSubmitting) {
    trailingIndicator = <Spinner dimension={14} />;
  } else if (isSelected) {
    trailingIndicator = (
      <CheckCircleIcon
        className={`tw-flex-shrink-0 tw-text-emerald-400 ${
          isMobileSheet ? "tw-h-6 tw-w-6" : "tw-h-5 tw-w-5"
        }`}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={isSelected ? undefined : () => onSelect(wave.id)}
      aria-current={isSelected ? "true" : undefined}
      aria-disabled={isSelected || undefined}
      aria-busy={isSubmitting}
      disabled={isSubmitting}
      className={`tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-x-3 tw-rounded-xl tw-border-0 tw-text-start tw-font-medium tw-text-iron-100 tw-transition tw-duration-200 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-primary-300 disabled:tw-cursor-default ${
        isMobileSheet ? "tw-px-3 tw-py-3" : "tw-px-3 tw-py-2.5"
      } ${
        isSelected
          ? "tw-cursor-default tw-bg-transparent"
          : "tw-bg-transparent desktop-hover:hover:tw-bg-white/5"
      }`}
    >
      <div className="tw-min-w-0 tw-flex-1 tw-space-y-0.5">
        <h3 className="tw-m-0 tw-truncate tw-text-sm tw-font-medium">
          {wave.name}
        </h3>
        <p className="tw-mb-0 tw-break-words tw-text-meta tw-font-normal tw-tabular-nums tw-text-iron-400">
          {formatWaveSummary(uiLocale, wave.metrics)}
        </p>
      </div>

      {trailingIndicator}
    </button>
  );
}

function PanelCandidateWaveRow({
  wave,
  isSelected,
  isSubmitting,
  onSelect,
}: {
  readonly wave: ApiWave;
  readonly isSelected: boolean;
  readonly isSubmitting: boolean;
  readonly onSelect: (waveId: string) => void;
}) {
  const locale = useBrowserLocale();
  const nameId = useId();
  const imageSrc = wave.picture
    ? getScaledImageUri(wave.picture, ImageScale.W_AUTO_H_50)
    : null;

  return (
    <div
      role="group"
      aria-labelledby={nameId}
      aria-current={isSelected ? "true" : undefined}
      className={`tw-relative tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-p-3 tw-transition tw-duration-300 tw-ease-out sm:tw-flex-row sm:tw-items-center sm:tw-justify-between ${
        isSelected
          ? "tw-border-emerald-500/20 tw-bg-emerald-500/5"
          : "tw-border-white/5 tw-bg-iron-950 desktop-hover:hover:tw-border-white/10 desktop-hover:hover:tw-bg-iron-900"
      }`}
    >
      {isSelected && (
        <span
          aria-hidden="true"
          className="tw-absolute tw-start-0 tw-top-1/2 tw-h-8 tw-w-1 -tw-translate-y-1/2 tw-rounded-full tw-bg-emerald-400 tw-shadow-sm"
        />
      )}

      <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-start tw-gap-3">
        <div className="tw-flex tw-h-10 tw-w-10 tw-flex-shrink-0 tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-full tw-bg-iron-900 tw-ring-1 tw-ring-white/10">
          {imageSrc ? (
            <Image
              src={imageSrc}
              alt={
                wave.name
                  ? t(locale, "waves.namedImage", { name: wave.name })
                  : t(locale, "waves.imageFallback")
              }
              width={40}
              height={40}
              className="tw-h-full tw-w-full tw-rounded-full tw-object-cover"
            />
          ) : (
            <WavesIcon className="tw-h-4 tw-w-4 tw-text-iron-300" />
          )}
        </div>

        <div className="tw-min-w-0">
          <h3
            id={nameId}
            className="tw-m-0 tw-truncate tw-text-sm tw-font-medium tw-leading-5 tw-text-iron-100"
          >
            {wave.name}
          </h3>
          <p className="tw-mb-0 tw-mt-1 tw-break-words tw-text-meta tw-font-normal tw-tabular-nums tw-leading-5 tw-text-iron-400">
            {formatWaveSummary(locale, wave.metrics)}
          </p>
        </div>
      </div>

      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-ps-[52px] sm:tw-justify-end sm:tw-ps-0">
        <Link
          href={getWaveHref(wave)}
          prefetch={false}
          className="tw-inline-flex tw-min-h-9 tw-items-center tw-gap-1.5 tw-rounded-lg tw-bg-transparent tw-text-sm tw-font-medium tw-text-iron-400 tw-no-underline tw-transition tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-iron-400 desktop-hover:hover:tw-text-iron-200 desktop-hover:hover:tw-no-underline"
        >
          <span>{t(locale, "common.view")}</span>
          <ArrowTopRightOnSquareIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0" />
        </Link>

        {isSelected ? (
          <span className="tw-inline-flex tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-emerald-500/25 tw-bg-emerald-500/10 tw-px-4 tw-py-2 tw-text-sm tw-font-semibold tw-text-emerald-300">
            <CheckCircleIcon className="-tw-ms-1.5 tw-h-4 tw-w-4 tw-flex-shrink-0" />
            {t(locale, "profileDisplay.controls.statusActive")}
          </span>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onSelect(wave.id)}
            loading={isSubmitting}
          >
            <span>
              {isSubmitting
                ? t(locale, "profileDisplay.settingActiveStatus")
                : t(locale, "profileDisplay.setActiveAction")}
            </span>
          </Button>
        )}
      </div>
    </div>
  );
}

function CandidateWaveRow({
  wave,
  isSelected,
  isSubmitting,
  onSelect,
  variant,
}: {
  readonly wave: ApiWave;
  readonly isSelected: boolean;
  readonly isSubmitting: boolean;
  readonly onSelect: (waveId: string) => void;
  readonly variant: WavePickerVariant;
}) {
  if (variant === "panel") {
    return (
      <PanelCandidateWaveRow
        wave={wave}
        isSelected={isSelected}
        isSubmitting={isSubmitting}
        onSelect={onSelect}
      />
    );
  }

  return (
    <CompactCandidateWaveRow
      wave={wave}
      isSelected={isSelected}
      isSubmitting={isSubmitting}
      onSelect={onSelect}
      isMobileSheet={variant === "mobile-sheet"}
    />
  );
}

export default function UserPageProfileWavePickerReady({
  state,
  title,
  selectedWaveId,
  submittingWaveId,
  onCreateProfileCuration,
  onSelectWave,
  variant,
}: {
  readonly state: ReadyWavePickerState;
  readonly title: string | undefined;
  readonly selectedWaveId: string | null;
  readonly submittingWaveId: string | null;
  readonly onCreateProfileCuration: () => void;
  readonly onSelectWave: (waveId: string) => void;
  readonly variant: WavePickerVariant;
}) {
  const locale = useBrowserLocale();
  const [showExistingWaves, setShowExistingWaves] = useState(false);
  const existingWavesId = useId();
  const renderCandidateWaveRow = (candidateWave: ApiWave) => (
    <CandidateWaveRow
      key={candidateWave.id}
      wave={candidateWave}
      isSelected={selectedWaveId === candidateWave.id}
      isSubmitting={submittingWaveId === candidateWave.id}
      onSelect={onSelectWave}
      variant={variant}
    />
  );

  if (variant === "dropdown") {
    return (
      <section className="tw-w-full tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-py-2 tw-shadow-2xl">
        <div className="tw-no-scrollbar tw-flex tw-max-h-96 tw-flex-col tw-gap-1 tw-overflow-y-auto tw-overflow-x-hidden tw-px-1.5">
          <p className="tw-mb-0 tw-px-3 tw-pb-1 tw-pt-2 tw-text-label tw-font-medium tw-uppercase tw-text-iron-500">
            {t(locale, "profileDisplay.controls.profileWaveLabel")}
          </p>
          <div className="tw-flex tw-flex-col tw-gap-1">
            {state.waves.map(renderCandidateWaveRow)}
          </div>
        </div>
      </section>
    );
  }

  if (variant === "mobile-sheet") {
    return (
      <div className="tw-px-4 sm:tw-px-6">
        <div className="tw-flex tw-flex-col tw-gap-2">
          <Button variant="primary" size="md" onClick={onCreateProfileCuration}>
            {t(locale, "profileCuration.entry.create")}
          </Button>
          {state.waves.map(renderCandidateWaveRow)}
        </div>
      </div>
    );
  }

  return (
    <section className="tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-black lg:tw-rounded-3xl">
      <div className="tw-p-5">
        <div className="tw-max-w-2xl">
          <h2 className="tw-m-0 tw-text-[17px] tw-font-semibold tw-text-iron-400 lg:tw-text-sm lg:tw-font-medium">
            {title}
          </h2>
          <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-font-normal tw-leading-relaxed tw-text-iron-500 md:tw-mt-2 lg:tw-text-meta">
            {t(locale, "profileCuration.entry.noEligibleNone")}
          </p>
        </div>

        <div className="tw-mt-5">
          <Button
            variant="primary"
            size="md"
            onClick={onCreateProfileCuration}
            className="tw-w-full max-lg:tw-h-11 sm:tw-w-auto"
          >
            {t(locale, "profileCuration.entry.create")}
          </Button>
        </div>

        <div className="tw-mt-2 lg:tw-hidden">
          <ButtonLink href={CREATE_WAVE_HREF} variant="ghost" size="sm">
            {t(locale, "profileCuration.entry.advancedWave")}
          </ButtonLink>
        </div>

        <div className="tw-mt-2">
          <button
            type="button"
            aria-expanded={showExistingWaves}
            aria-controls={showExistingWaves ? existingWavesId : undefined}
            onClick={() => setShowExistingWaves((isVisible) => !isVisible)}
            className="tw-group tw-inline-flex tw-min-h-11 tw-items-center tw-gap-1.5 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-0 tw-py-2 tw-text-meta tw-font-medium tw-text-iron-500 tw-transition-colors tw-duration-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-iron-200"
          >
            <span>{t(locale, "profileCuration.entry.existingWave")}</span>
            <ChevronDownIcon
              aria-hidden="true"
              className={`tw-h-4 tw-w-4 tw-flex-shrink-0 tw-transition-transform tw-duration-200 ${
                showExistingWaves ? "tw-rotate-180" : ""
              }`}
            />
          </button>

          {showExistingWaves && (
            <div
              id={existingWavesId}
              className="tw-mt-2 tw-flex tw-flex-col tw-gap-2"
            >
              {state.waves.map(renderCandidateWaveRow)}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
