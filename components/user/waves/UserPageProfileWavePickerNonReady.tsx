"use client";
import "@/i18n/namespaces/profile-display";

import { Spinner } from "@/components/dotLoader/DotLoader";
import Button from "@/components/utils/button/Button";
import ButtonLink from "@/components/utils/button/ButtonLink";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import "@/i18n/namespaces/profile-curation";
import { t } from "@/i18n/messages";
import type { SupportedLocale } from "@/i18n/locales";
import { CREATE_WAVE_HREF } from "./userPageProfileWave.helpers";
import type { resolveWavePickerViewState } from "./userPageProfileWave.helpers";
import {
  CurationEmptyPanel,
  InfoPanel,
  LoadingPanel,
  RetryButton,
} from "./UserPageProfileWaveShared";

type WavePickerVariant = "panel" | "dropdown" | "mobile-sheet";
type WavePickerState = ReturnType<typeof resolveWavePickerViewState>;
type NonReadyWavePickerState = Exclude<WavePickerState, { kind: "ready" }>;
const DROPDOWN_VARIANT = "dropdown";
const MOBILE_SHEET_VARIANT = "mobile-sheet";

function CreateWaveLink({
  variant = "secondary",
  compactOnMobile = false,
}: {
  readonly variant?: "primary" | "secondary";
  readonly compactOnMobile?: boolean;
}) {
  const locale = useBrowserLocale();
  const isMobile = useIsMobileLayoutViewport();
  return (
    <ButtonLink
      href={CREATE_WAVE_HREF}
      variant={compactOnMobile && isMobile ? "ghost" : variant}
      size="sm"
    >
      {t(locale, "profileCuration.entry.advancedWave")}
    </ButtonLink>
  );
}

function CreateProfileCurationButton({
  onClick,
  largeOnMobile = false,
}: {
  readonly onClick: () => void;
  readonly largeOnMobile?: boolean;
}) {
  const locale = useBrowserLocale();
  const isMobile = useIsMobileLayoutViewport();
  return (
    <Button
      onClick={onClick}
      variant="primary"
      size={largeOnMobile && isMobile ? "lg" : "sm"}
    >
      {t(locale, "profileCuration.entry.create")}
    </Button>
  );
}

function renderNotOwnProfileState(
  variant: WavePickerVariant,
  locale: SupportedLocale
) {
  const title = t(locale, "profileDisplay.settings.noFeaturedWave");
  const message = t(locale, "profileDisplay.settings.noFeaturedWaveDetails");

  if (variant === "panel") {
    return <CurationEmptyPanel title={title} message={message} />;
  }

  return (
    <p className="tw-mb-0 tw-text-meta tw-font-normal tw-text-iron-500">
      {message}
    </p>
  );
}

function renderProxyMode(variant: WavePickerVariant, locale: SupportedLocale) {
  const message = t(locale, "profileDisplay.settings.exitProxyModeDetails");

  if (variant === DROPDOWN_VARIANT) {
    return (
      <section className="tw-w-full tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-py-2 tw-shadow-2xl">
        <div className="tw-px-4 tw-py-4">
          <p className="tw-mb-0 tw-text-meta tw-font-normal tw-text-iron-500">
            {message}
          </p>
        </div>
      </section>
    );
  }

  if (variant === MOBILE_SHEET_VARIANT) {
    return (
      <div className="tw-px-4 sm:tw-px-6">
        <p className="tw-mb-0 tw-text-meta tw-font-normal tw-text-iron-500">
          {message}
        </p>
      </div>
    );
  }

  return (
    <InfoPanel
      title={t(locale, "profileDisplay.settings.exitProxyMode")}
      message={message}
    />
  );
}

function renderMissingProfileState(
  variant: WavePickerVariant,
  profileHref: string,
  locale: SupportedLocale
) {
  const title = t(locale, "profileCuration.entry.missingProfileTitle");
  const message = t(locale, "profileCuration.entry.missingProfileMessage");

  if (variant === "panel") {
    return (
      <CurationEmptyPanel
        title={title}
        message={message}
        primaryAction={
          <ButtonLink href={profileHref} variant="primary" size="sm">
            {t(locale, "profileCuration.entry.goIdentity")}
          </ButtonLink>
        }
      />
    );
  }

  if (variant === DROPDOWN_VARIANT) {
    return (
      <section className="tw-w-full tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-py-2 tw-shadow-2xl">
        <div className="tw-space-y-2 tw-px-4 tw-py-4">
          <p className="tw-mb-0 tw-text-sm tw-font-medium tw-text-iron-400">
            {title}
          </p>
          <p className="tw-mb-0 tw-text-meta tw-font-normal tw-text-iron-500">
            {message}
          </p>
          <ButtonLink href={profileHref} variant="primary" size="sm">
            {t(locale, "profileCuration.entry.goIdentity")}
          </ButtonLink>
        </div>
      </section>
    );
  }

  return (
    <div className="tw-space-y-2 tw-px-4 sm:tw-px-6">
      <p className="tw-mb-0 tw-text-sm tw-font-medium tw-text-iron-400">
        {title}
      </p>
      <p className="tw-mb-0 tw-text-meta tw-font-normal tw-text-iron-500">
        {message}
      </p>
      <ButtonLink href={profileHref} variant="primary" size="sm">
        {t(locale, "profileCuration.entry.goIdentity")}
      </ButtonLink>
    </div>
  );
}

function renderLoadingState(
  variant: WavePickerVariant,
  locale: SupportedLocale
) {
  if (variant === DROPDOWN_VARIANT) {
    return (
      <section className="tw-w-full tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-py-2 tw-shadow-2xl">
        <div className="tw-flex tw-items-center tw-gap-3 tw-px-4 tw-py-4 tw-text-meta tw-font-normal tw-text-iron-500">
          <Spinner dimension={14} />
          <span>{t(locale, "waves.loadingWaves")}</span>
        </div>
      </section>
    );
  }

  if (variant === MOBILE_SHEET_VARIANT) {
    return (
      <div className="tw-flex tw-items-center tw-gap-3 tw-px-4 tw-text-meta tw-font-normal tw-text-iron-500 sm:tw-px-6">
        <Spinner dimension={14} />
        <span>{t(locale, "waves.loadingWaves")}</span>
      </div>
    );
  }

  return (
    <LoadingPanel
      label={t(locale, "profileDisplay.settings.loadingYourWaves")}
    />
  );
}

function renderErrorState({
  onRetry,
  variant,
  locale,
}: {
  readonly locale: SupportedLocale;
  readonly onRetry: () => void;
  readonly variant: WavePickerVariant;
}) {
  if (variant === DROPDOWN_VARIANT) {
    return (
      <section className="tw-w-full tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-py-2 tw-shadow-2xl">
        <div className="tw-space-y-3 tw-px-4 tw-py-4">
          <p className="tw-mb-0 tw-text-sm tw-font-medium tw-text-iron-400">
            {t(locale, "waves.unableToLoad")}
          </p>
          <p className="tw-mb-0 tw-text-meta tw-font-normal tw-text-iron-500">
            {t(locale, "profileDisplay.settings.wavesLoadError")}
          </p>
          <RetryButton isLoading={false} onClick={onRetry} />
        </div>
      </section>
    );
  }

  if (variant === MOBILE_SHEET_VARIANT) {
    return (
      <div className="tw-space-y-3 tw-px-4 sm:tw-px-6">
        <p className="tw-mb-0 tw-text-sm tw-font-medium tw-text-iron-400">
          {t(locale, "waves.unableToLoad")}
        </p>
        <p className="tw-mb-0 tw-text-meta tw-font-normal tw-text-iron-500">
          {t(locale, "profileDisplay.settings.wavesLoadError")}
        </p>
        <RetryButton isLoading={false} onClick={onRetry} />
      </div>
    );
  }

  return (
    <InfoPanel
      title={t(locale, "waves.unableToLoad")}
      message={t(locale, "profileDisplay.settings.wavesLoadError")}
      actions={<RetryButton isLoading={false} onClick={onRetry} />}
    />
  );
}

function renderNoPublicWavesState({
  hasCreatedWaves,
  onCreateProfileCuration,
  locale,
  variant,
}: {
  readonly hasCreatedWaves: boolean;
  readonly onCreateProfileCuration: () => void;
  readonly locale: SupportedLocale;
  readonly variant: WavePickerVariant;
}) {
  const title = t(locale, "profileCuration.entry.title");
  const message = hasCreatedWaves
    ? t(locale, "profileCuration.entry.noEligibleSome")
    : t(locale, "profileCuration.entry.noEligibleNone");
  const actions = (
    <div className="tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-3 lg:tw-flex-row lg:tw-flex-wrap">
      <CreateProfileCurationButton
        onClick={onCreateProfileCuration}
        largeOnMobile
      />
      <CreateWaveLink compactOnMobile />
    </div>
  );

  if (variant === "panel") {
    return (
      <CurationEmptyPanel
        title={title}
        message={message}
        primaryAction={actions}
      />
    );
  }

  if (variant === DROPDOWN_VARIANT) {
    return (
      <section className="tw-w-full tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-py-2 tw-shadow-2xl">
        <div className="tw-space-y-3 tw-px-4 tw-py-4">
          <p className="tw-mb-0 tw-text-sm tw-font-medium tw-text-iron-400">
            {title}
          </p>
          <p className="tw-mb-0 tw-text-meta tw-font-normal tw-text-iron-500">
            {message}
          </p>
          <div className="tw-flex tw-flex-wrap tw-gap-2">
            <CreateProfileCurationButton onClick={onCreateProfileCuration} />
            <CreateWaveLink />
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="tw-space-y-3 tw-px-4 sm:tw-px-6">
      <p className="tw-mb-0 tw-text-sm tw-font-medium tw-text-iron-400">
        {title}
      </p>
      <p className="tw-mb-0 tw-text-meta tw-font-normal tw-text-iron-500">
        {message}
      </p>
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <CreateProfileCurationButton onClick={onCreateProfileCuration} />
        <CreateWaveLink />
      </div>
    </div>
  );
}

export default function UserPageProfileWavePickerNonReady({
  state,
  variant,
  profileHref,
  onCreateProfileCuration,
  onRetry,
}: {
  readonly state: NonReadyWavePickerState;
  readonly variant: WavePickerVariant;
  readonly profileHref: string;
  readonly onCreateProfileCuration: () => void;
  readonly onRetry: () => void;
}) {
  const locale = useBrowserLocale();
  switch (state.kind) {
    case "not_own_profile":
      return renderNotOwnProfileState(variant, locale);
    case "proxy_mode":
      return renderProxyMode(variant, locale);
    case "missing_profile":
      return renderMissingProfileState(variant, profileHref, locale);
    case "loading":
      return renderLoadingState(variant, locale);
    case "error":
      return renderErrorState({ onRetry, variant, locale });
    case "no_public_waves":
      return renderNoPublicWavesState({
        hasCreatedWaves: state.hasCreatedWaves,
        onCreateProfileCuration,
        locale,
        variant,
      });
  }
}
