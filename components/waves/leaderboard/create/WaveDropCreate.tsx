import React from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-curation";
import { t } from "@/i18n/messages";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiWave } from "@/generated/models/ApiWave";
import PrivilegedDropCreator from "@/components/waves/PrivilegedDropCreator";
import {
  type CurationComposerVariant,
  DropMode,
  type IdentityPickerPlacement,
} from "@/components/waves/dropComposer.types";

interface WaveDropCreateProps {
  readonly autoFocus?: boolean | undefined;
  readonly onAutoFocusRoot?: ((root: HTMLElement | null) => void) | undefined;
  readonly wave: ApiWave;
  readonly onCancel?: (() => void) | undefined;
  readonly onSuccess: () => void;
  readonly onDropAddedToQueue?: (() => void) | undefined;
  readonly onDropQueueFailed?: (() => void) | undefined;
  readonly onSavedDropWithoutReadback?:
    | ((error: unknown) => Promise<void>)
    | undefined;
  readonly onServerDropCreated?:
    | ((drop: ApiDrop) => Promise<void> | void)
    | undefined;
  readonly isCurationLeaderboard?: boolean | undefined;
  readonly initialCurationUrl?: string | null | undefined;
  readonly title?: string | undefined;
  readonly isModalContent?: boolean | undefined;
  readonly onExitFixedDropMode?: (() => void) | undefined;
  readonly termsSignatureFlowEnabled?: boolean | undefined;
  readonly identityPickerPlacement?: IdentityPickerPlacement | undefined;
  readonly forceStandardDropComposer?: boolean | undefined;
  readonly fixedDropMode?: DropMode | undefined;
}

export const WaveDropCreate: React.FC<WaveDropCreateProps> = ({
  autoFocus = false,
  onAutoFocusRoot,
  wave,
  onCancel,
  onSuccess,
  onDropAddedToQueue,
  onDropQueueFailed,
  onSavedDropWithoutReadback,
  onServerDropCreated,
  isCurationLeaderboard = false,
  initialCurationUrl = null,
  title,
  isModalContent = false,
  onExitFixedDropMode = onCancel,
  termsSignatureFlowEnabled = true,
  identityPickerPlacement = "modal",
  forceStandardDropComposer = false,
  fixedDropMode = DropMode.PARTICIPATION,
}) => {
  const locale = useBrowserLocale();
  const curationComposerVariant: CurationComposerVariant = isCurationLeaderboard
    ? "leaderboard"
    : "default";
  const containerClassName = isCurationLeaderboard
    ? "tw-mb-4"
    : "tw-mb-4 tw-rounded-xl tw-bg-iron-950 tw-p-4 tw-ring-1 tw-ring-inset tw-ring-iron-800";

  const renderInlineComposer = (content: React.ReactNode) => (
    <div className={containerClassName}>
      {!isCurationLeaderboard && (
        <div className="tw-mb-3 tw-flex tw-items-center tw-justify-between">
          <span className="tw-text-base tw-font-semibold tw-text-iron-200">
            {title ?? t(locale, "profileCuration.quickPost.defaultTitle")}
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label={t(locale, "profileCuration.quickPost.close")}
              className="tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-1 tw-text-iron-400 tw-transition-all tw-duration-300 tw-ease-out desktop-hover:hover:tw-text-iron-200"
            >
              <svg
                className="tw-size-6"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M5.47 5.47a.75.75 0 011.06 0L12 10.94l5.47-5.47a.75.75 0 111.06 1.06L13.06 12l5.47 5.47a.75.75 0 11-1.06 1.06L12 13.06l-5.47 5.47a.75.75 0 01-1.06-1.06L10.94 12 5.47 6.53a.75.75 0 010-1.06z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          )}
        </div>
      )}
      {content}
    </div>
  );

  const creator = (
    <PrivilegedDropCreator
      autoFocus={autoFocus}
      onAutoFocusRoot={onAutoFocusRoot}
      wave={wave}
      onCancelReplyQuote={() => {}}
      onDropAddedToQueue={onDropAddedToQueue ?? (() => {})}
      onAllDropsAdded={onSuccess}
      onDropQueueFailed={onDropQueueFailed}
      onSavedDropWithoutReadback={onSavedDropWithoutReadback}
      onServerDropCreated={onServerDropCreated}
      onExitFixedDropMode={onExitFixedDropMode}
      dropId={null}
      activeDrop={null}
      fixedDropMode={fixedDropMode}
      curationComposerVariant={curationComposerVariant}
      initialCurationUrl={initialCurationUrl}
      termsSignatureFlowEnabled={termsSignatureFlowEnabled}
      identityPickerPlacement={identityPickerPlacement}
      forceStandardDropComposer={forceStandardDropComposer}
      renderRestriction={isModalContent ? renderInlineComposer : undefined}
    />
  );
  return isModalContent ? creator : renderInlineComposer(creator);
};
