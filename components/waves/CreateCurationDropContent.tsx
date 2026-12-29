"use client";

import "@/i18n/namespaces/wave-composition";
import { presentationCompetition } from "@/helpers/competition-presentation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";

import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useDropSignature } from "@/hooks/drops/useDropSignature";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { useEditingDrop } from "@/contexts/EditingDropContext";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import { ActiveDropAction } from "@/types/dropInteractionTypes";
import dynamic from "next/dynamic";
import React, {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AuthContext } from "../auth/Auth";
import { useSeizeConnectContext } from "../auth/SeizeConnectContext";
import { ReactQueryWrapperContext } from "../react-query-wrapper/ReactQueryWrapper";
import { ProcessIncomingDropType } from "@/contexts/wave/hooks/useWaveRealtimeUpdater";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import type { DropMutationBody } from "./create-drop-content/drop-submission.types";
import CreateDropReplyingWrapper from "./CreateDropReplyingWrapper";
import { useEntryRequestSigner } from "./create-drop-content/signEntryRequest";
import { CreateDropSubmit } from "./CreateDropSubmit";
import CreateCurationDropUrlInput from "./CreateCurationDropUrlInput";
import Button from "../utils/button/Button";
import type { CurationComposerVariant } from "./dropComposer.types";
import {
  normalizeCurationDropInput,
  SUPPORTED_CURATION_URL_EXAMPLES,
  validateCurationDropInput,
} from "./utils/validateCurationDropUrl";
import { getOptimisticDrop } from "./utils/getOptimisticDrop";
import { withClientDropId } from "@/services/api/client-drop-ids";

// Use next/dynamic for lazy loading with SSR support
const TermsSignatureFlow = dynamic(
  () => import("../terms/TermsSignatureFlow"),
  { loading: () => null }
);

interface CreateCurationDropContentProps {
  readonly activeDrop: ActiveDropState | null;
  readonly onCancelReplyQuote: () => void;
  readonly wave: ApiWave;
  readonly dropId: string | null;
  readonly isDropMode: boolean;
  readonly initialUrl: string | null;
  readonly submitDrop: (dropRequest: DropMutationBody) => void;
  readonly curationComposerVariant?: CurationComposerVariant | undefined;
  readonly termsSignatureFlowEnabled?: boolean | undefined;
}

const CreateCurationDropContent: React.FC<CreateCurationDropContentProps> = ({
  activeDrop,
  onCancelReplyQuote,
  wave,
  dropId,
  isDropMode,
  initialUrl,
  submitDrop,
  curationComposerVariant = "default",
  termsSignatureFlowEnabled = true,
}) => {
  const { isApp } = useDeviceInfo();
  const locale = useBrowserLocale();
  const termsId = useId();
  const examplesId = useId();
  const nativeCompetition = presentationCompetition(wave);
  const termsKey = nativeCompetition
    ? JSON.stringify([
        nativeCompetition.wave_id,
        nativeCompetition.id,
        nativeCompetition.config_version,
      ])
    : null;
  const latestTermsKey = useRef<string | null | undefined>(termsKey);
  useLayoutEffect(() => {
    latestTermsKey.current = termsKey;
    return () => {
      latestTermsKey.current = undefined;
    };
  }, [termsKey]);
  const [acceptedTermsKey, setAcceptedTermsKey] = useState<string | null>(null);
  const [attemptedTermsKey, setAttemptedTermsKey] = useState<string | null>(
    null
  );
  const nativeTerms = nativeCompetition?.participation.terms ?? null;
  const termsAccepted = !nativeTerms || acceptedTermsKey === termsKey;
  const termsInvalid = !termsAccepted && attemptedTermsKey === termsKey;
  const termsDescription = termsInvalid
    ? `${termsId} ${termsId}-error`
    : termsId;
  const { editingDropId } = useEditingDrop();
  const { isSafeWallet, address } = useSeizeConnectContext();
  const { requestAuth, setToast, connectedProfile } = useContext(AuthContext);
  const { addOptimisticDrop } = useContext(ReactQueryWrapperContext);
  const { processIncomingDrop } = useMyStreamActions();
  const { signDrop } = useDropSignature();
  const chainWaves = useChainWavesActive();

  const [urlInput, setUrlInput] = useState(() => ({
    initialUrl,
    value: initialUrl ?? "",
  }));
  const [submitting, setSubmitting] = useState(false);
  const [showLiveValidation, setShowLiveValidation] = useState(false);
  const [isSupportedUrlsExpanded, setIsSupportedUrlsExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isInitialMountRef = useRef(true);
  const isLeaderboardVariant = curationComposerVariant === "leaderboard";

  let urlValue = urlInput.value;
  if (urlInput.initialUrl !== initialUrl) {
    urlValue = initialUrl ?? urlInput.value;
    setUrlInput({
      initialUrl,
      value: urlValue,
    });
  }

  const setUrlValue = useCallback((value: string) => {
    setUrlInput((current) => ({
      ...current,
      value,
    }));
  }, []);

  const curationValidation = useMemo(() => {
    return validateCurationDropInput(urlValue, locale);
  }, [urlValue, locale]);

  const normalizedCurationUrl = useMemo(() => {
    return normalizeCurationDropInput(urlValue);
  }, [urlValue]);

  const canSubmit = !!normalizedCurationUrl && !submitting && termsAccepted;
  const isInvalid = showLiveValidation && !!curationValidation;
  const helperText = isInvalid
    ? curationValidation.helperText
    : t(locale, "waveComposition.curation.urlHint");

  const getUpdatedDropRequest = useEntryRequestSigner({
    participation: wave.participation,
    unsigned: nativeCompetition !== null,
    signDrop,
    toChain: chainWaves,
    locale,
    setToast,
  });

  const submitCurationDrop = useCallback(async () => {
    if (submitting) {
      return;
    }
    if (!termsAccepted) {
      setAttemptedTermsKey(termsKey);
      return;
    }

    const normalizedUrl = normalizeCurationDropInput(urlValue);
    if (!normalizedUrl) {
      setShowLiveValidation(true);
      return;
    }

    setSubmitting(true);

    try {
      const { success } = await requestAuth();
      if (!success || latestTermsKey.current !== termsKey) {
        return;
      }

      const quotedDrop =
        activeDrop?.action === ActiveDropAction.QUOTE
          ? {
              drop_id: activeDrop.drop.id,
              drop_part_id: activeDrop.partId,
            }
          : null;
      const replyTo =
        activeDrop?.action === ActiveDropAction.REPLY
          ? {
              drop_id: activeDrop.drop.id,
              drop_part_id: activeDrop.partId,
            }
          : undefined;

      // The client_drop_id is part of the signed payload.
      const requestBody = withClientDropId({
        wave_id: wave.id,
        ...(replyTo ? { reply_to: replyTo } : {}),
        drop_type: isDropMode ? ApiDropType.Participatory : ApiDropType.Chat,
        title: null,
        parts: [
          {
            content: normalizedUrl,
            quoted_drop: quotedDrop,
            media: [],
          },
        ],
        referenced_nfts: [],
        mentioned_users: [],
        mentioned_waves: [],
        metadata: [],
        signature: null,
        is_safe_signature: isSafeWallet,
        signer_address: address ?? "",
      });

      const updatedDropRequest = await getUpdatedDropRequest(requestBody);
      if (!updatedDropRequest || latestTermsKey.current !== termsKey) {
        return;
      }

      const optimisticDrop = getOptimisticDrop(
        updatedDropRequest,
        connectedProfile,
        wave,
        activeDrop,
        isDropMode ? ApiDropType.Participatory : ApiDropType.Chat
      );

      if (optimisticDrop) {
        void addOptimisticDrop({ drop: optimisticDrop });
        setTimeout(
          () =>
            processIncomingDrop(
              optimisticDrop,
              ProcessIncomingDropType.DROP_INSERT
            ),
          0
        );
      }

      const active = document.activeElement;
      if (active instanceof HTMLElement) {
        active.blur();
      }
      if (isApp) {
        void (async () => {
          try {
            const { Capacitor } = await import("@capacitor/core");
            if (Capacitor.getPlatform() !== "android") {
              return;
            }
            const { Keyboard } = await import("@capacitor/keyboard");
            await Keyboard.hide();
          } catch {
            // Ignore keyboard cleanup failures.
          }
        })();
      }

      setUrlValue("");
      setShowLiveValidation(false);

      submitDrop({
        drop: updatedDropRequest,
        dropId: optimisticDrop?.id ?? null,
      });
    } catch (error) {
      setToast({
        type: "error",
        title: t(locale, "waves.curation.submitFailedTitle"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    } finally {
      setSubmitting(false);
    }
  }, [
    locale,
    submitting,
    termsAccepted,
    termsKey,
    urlValue,
    requestAuth,
    activeDrop,
    wave,
    isDropMode,
    isSafeWallet,
    address,
    connectedProfile,
    getUpdatedDropRequest,
    addOptimisticDrop,
    processIncomingDrop,
    isApp,
    submitDrop,
    setToast,
    setUrlValue,
  ]);

  const onDrop = useCallback(() => {
    void submitCurationDrop();
  }, [submitCurationDrop]);

  // Clear active reply/quote when entering edit mode on mobile
  useEffect(() => {
    if (isApp && editingDropId && activeDrop) {
      onCancelReplyQuote();
    }
  }, [isApp, editingDropId, activeDrop, onCancelReplyQuote]);

  useEffect(() => {
    if (!activeDrop) {
      return;
    }

    // Skip auto-focus on initial mount in app to prevent keyboard from opening
    if (isApp && isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    isInitialMountRef.current = false;

    const timer = setTimeout(
      () => inputRef.current?.focus(),
      isApp ? 400 : 100
    );

    return () => clearTimeout(timer);
  }, [activeDrop, isApp]);

  const isChatClosed =
    wave.wave.type === ApiWaveType.Chat && !wave.chat.enabled;

  if (isChatClosed) {
    return (
      <div className="tw-w-full tw-flex-grow tw-rounded-lg tw-bg-iron-900 tw-p-4 tw-text-center tw-text-sm tw-font-medium tw-text-iron-400">
        {t(locale, "waves.composition.curatedSubmission.waveClosed")}
      </div>
    );
  }

  return (
    <div
      lang={locale}
      className="tw-[overflow-wrap:anywhere] tw-min-w-0 tw-flex-grow"
    >
      <CreateDropReplyingWrapper
        activeDrop={activeDrop}
        submitting={submitting}
        onCancelReplyQuote={onCancelReplyQuote}
        dropId={dropId}
      />
      {nativeTerms && (
        <div className="tw-mb-4 tw-space-y-3 tw-text-sm tw-text-iron-300">
          <p id={termsId} className="tw-whitespace-pre-wrap">
            {nativeTerms}
          </p>
          <label className="tw-flex tw-items-start tw-gap-3">
            <input
              type="checkbox"
              aria-describedby={termsDescription}
              aria-invalid={termsInvalid || undefined}
              checked={termsAccepted}
              disabled={submitting}
              onChange={(event) => {
                setAcceptedTermsKey(event.target.checked ? termsKey : null);
                setAttemptedTermsKey(null);
              }}
            />
            <span>{t(locale, "competitions.terms")}</span>
          </label>
          {termsInvalid && (
            <p
              id={`${termsId}-error`}
              role="alert"
              className="tw-m-0 tw-text-red"
            >
              {t(locale, "competitions.termsRequired")}
            </p>
          )}
        </div>
      )}
      {isLeaderboardVariant ? (
        <div className="tw-flex tw-w-full tw-flex-col tw-gap-3.5">
          <CreateCurationDropUrlInput
            ref={inputRef}
            value={urlValue}
            disabled={submitting}
            isInvalid={isInvalid}
            helperText={helperText}
            scrollMarginTopClassName="tw-scroll-mt-24"
            canonicalUrl={normalizedCurationUrl}
            placeholder="https://..."
            onChange={setUrlValue}
            onBlur={() => setShowLiveValidation(true)}
            onSubmit={onDrop}
          />
          <div className="tw-flex tw-flex-col tw-gap-2">
            <button
              type="button"
              onClick={() => setIsSupportedUrlsExpanded((current) => !current)}
              aria-expanded={isSupportedUrlsExpanded}
              aria-controls={isSupportedUrlsExpanded ? examplesId : undefined}
              className="tw-min-h-6 tw-self-start tw-rounded tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-semibold tw-text-primary-300 tw-transition focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-text-white motion-reduce:tw-transition-none"
            >
              {isSupportedUrlsExpanded
                ? t(
                    locale,
                    "waves.composition.curatedSubmission.hideSupportedUrls"
                  )
                : t(
                    locale,
                    "waves.composition.curatedSubmission.viewSupportedUrls"
                  )}
            </button>
            {isSupportedUrlsExpanded && (
              <div
                id={examplesId}
                className="tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900/60 tw-p-3"
              >
                <p className="tw-mb-3 tw-text-sm tw-text-iron-300">
                  {t(
                    locale,
                    "waves.composition.curatedSubmission.singleUrlInstruction"
                  )}
                </p>
                <ul className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0">
                  {SUPPORTED_CURATION_URL_EXAMPLES.map(
                    ({ labelKey, example }) => (
                      <li key={example} className="tw-space-y-1">
                        <p className="tw-mb-0 tw-text-xs tw-font-semibold tw-text-iron-100">
                          {t(locale, labelKey)}
                        </p>
                        <code className="tw-[overflow-wrap:anywhere] tw-block tw-whitespace-normal tw-rounded-md tw-bg-iron-950 tw-px-2 tw-py-1 tw-text-[11px] tw-text-iron-300">
                          {example}
                        </code>
                      </li>
                    )
                  )}
                </ul>
              </div>
            )}
          </div>
          <Button
            onClick={onDrop}
            loading={submitting}
            disabled={!canSubmit}
            aria-label={
              submitting
                ? t(
                    locale,
                    "waves.composition.curatedSubmission.submittingToCuration"
                  )
                : t(
                    locale,
                    "waves.composition.curatedSubmission.submitToCuration"
                  )
            }
            variant="primary"
            size="md"
            fullWidth
            className="!tw-whitespace-normal"
          >
            <span>
              {t(
                locale,
                "waves.composition.curatedSubmission.submitToCuration"
              )}
            </span>
          </Button>
        </div>
      ) : (
        <div className="tw-flex tw-w-full tw-items-start">
          <div className="tw-flex tw-w-full tw-min-w-0 tw-items-center tw-gap-x-2 lg:tw-gap-x-3">
            <div className="tw-w-full tw-min-w-0 tw-flex-grow">
              <CreateCurationDropUrlInput
                ref={inputRef}
                value={urlValue}
                disabled={submitting}
                isInvalid={isInvalid}
                helperText={helperText}
                canonicalUrl={normalizedCurationUrl}
                onChange={setUrlValue}
                onBlur={() => setShowLiveValidation(true)}
                onSubmit={onDrop}
              />
            </div>
          </div>
          <div className="tw-ml-2 tw-self-start lg:tw-ml-3">
            <div className="tw-flex tw-items-center tw-gap-x-3">
              <CreateDropSubmit
                submitting={submitting}
                canSubmit={canSubmit}
                onDrop={onDrop}
                isDropMode={isDropMode}
              />
            </div>
          </div>
        </div>
      )}
      <TermsSignatureFlow enabled={termsSignatureFlowEnabled} />
    </div>
  );
};

export default CreateCurationDropContent;
