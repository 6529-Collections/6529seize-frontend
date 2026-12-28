"use client";

/* istanbul ignore file */
import "@/i18n/namespaces/wave-stream-controls";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import WaveReceipt from "./WaveReceipt";
import isEqual from "lodash/isEqual";
import { usePathname } from "next/navigation";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  useWaveCreationOnChain,
  useWaveCreationPaused,
} from "@/hooks/useWavesMovePhase";
import "@/i18n/namespaces/chain-identity";
import WavesMoveNotice from "@/components/waves-move/WavesMoveNotice";
import "@/i18n/namespaces/wave-creation";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import { getCreateSubwaveTitle } from "@/helpers/waves/create-subwave-title.helpers";
import type { CreateDropConfig } from "@/entities/IDrop";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import CreateWaveDescription from "./description/CreateWaveDescription";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";
import { CreateWaveStep } from "@/types/waves.types";
import type {
  CreateWaveGroupConfigType,
  WaveOverviewConfig,
} from "@/types/waves.types";
import CreateWaveFlow from "./CreateWaveFlow";
import CreateWaveLayout from "./CreateWaveLayout";
import NetworkWaveAccess from "./groups/NetworkWaveAccess";
import CreateWaveStepContent from "./CreateWaveStepContent";
import type { CreateWaveDescriptionHandles } from "./description/CreateWaveDescription";
import type { CreateWaveDraft } from "@/helpers/waves/create-wave-draft.helpers";
import { isCreateWavePathname } from "@/helpers/waves/create-wave-route.helpers";
import { useCreateWaveDrafts } from "./hooks/useCreateWaveDrafts";
import { chainWaveCreateStageWords } from "./hooks/useChainWaveCreate";
import { useCreateWaveSubmission } from "./hooks/useCreateWaveSubmission";
import useKeyboardFocusScroll from "./hooks/useKeyboardFocusScroll";
import { useSubwaveWaveConfig } from "./hooks/useSubwaveWaveConfig";
import CreateWaveDraftsSection from "./overview/CreateWaveDraftsSection";
import {
  CreateWaveQuickChatHeader,
  CreateWaveQuickChatOptions,
} from "./overview/CreateWaveQuickChat";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { getCreateWaveValidationErrors } from "@/helpers/waves/create-wave.validation";
import {
  getCreateWaveTextDraft,
  hasCreateWaveDraftMedia,
} from "@/helpers/waves/create-wave-draft.helpers";
import SubwaveAccessWarningDialog from "@/components/waves/groups/SubwaveAccessWarningDialog";

export interface CreateWaveHandles {
  readonly requestClose: () => void;
}

export default function CreateWave({
  ref,
  profile,
  onBack,
  onSuccess,
  parentWaveId,
  parentWaveName,
  parentAdminGroupId,
  parentViewGroupId,
}: {
  readonly ref?: Ref<CreateWaveHandles> | undefined;
  readonly profile: ApiIdentity;
  readonly onBack: () => void;
  readonly onSuccess?: (() => void) | undefined;
  readonly parentWaveId?: string | null | undefined;
  readonly parentWaveName?: string | null | undefined;
  readonly parentAdminGroupId?: string | null | undefined;
  readonly parentViewGroupId?: string | null | undefined;
}) {
  const locale = useBrowserLocale();
  // New waves move to the 6529 Network; while paused the form does not go
  // past its first step. From the switch-on, in builds with the chain flows
  // on, they are made there.
  const creationOnChain = useWaveCreationOnChain();
  const wavesWritesPaused = useWaveCreationPaused() && !creationOnChain;
  const isSubwave = !!parentWaveId;
  const waveConfig = useSubwaveWaveConfig({
    parentAdminGroupId,
    parentViewGroupId,
  });
  const {
    config,
    step,
    selectedOutcomeType,
    onStep,
    errorFocusRequest,
    replaceConfig,
    endDateConfig,
    setEndDateConfig,
  } = waveConfig;
  // Config updates are immutable. Keep the starting values, including inherited
  // subwave settings, and compare only when the user asks to leave.
  const initialForm = useRef({ config, endDateConfig });
  const [showDiscardConfirmation, setShowDiscardConfirmation] = useState(false);
  const waveTitle = config.overview.name
    ? t(locale, "waveStreamControls.remaining.createNamed", {
        name: config.overview.name,
      })
    : t(locale, "waves.create.dialog.waveTitle");
  const imageUrl = useObjectUrl(config.overview.image);
  const [descriptionVisited, setDescriptionVisited] = useState(false);
  const [descriptionSnapshot, setDescriptionSnapshot] =
    useState<CreateDropConfig | null>(null);
  const quickChat = !isSubwave && config.overview.type === ApiWaveType.Chat;
  const isQuickChatOverview = quickChat && step === CreateWaveStep.OVERVIEW;
  const showDescription =
    step === CreateWaveStep.DESCRIPTION || isQuickChatOverview;
  const [initialDescription, setInitialDescription] =
    useState<CreateDropConfig | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [descriptionDraft, setDescriptionDraft] =
    useState<CreateDropConfig | null>(null);
  const [mediaOmitted, setMediaOmitted] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [pendingOverview, setPendingOverview] =
    useState<WaveOverviewConfig | null>(null);
  const descriptionRef = useRef<CreateWaveDescriptionHandles | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [criteriaReplacementByGroup, setCriteriaReplacementByGroup] = useState<
    Partial<Record<CreateWaveGroupConfigType, boolean>>
  >({});
  const [groupResolutionByGroup, setGroupResolutionByGroup] = useState<
    Partial<Record<CreateWaveGroupConfigType, boolean>>
  >({});
  useKeyboardFocusScroll(containerRef);

  // On the native /waves/create route the create flow has no height-bounding
  // ancestor, so we hand CreateWaveFlow the layout system's measured content
  // height: the viewport minus the measured app header (create-wave hides the
  // bottom nav, so nothing else is subtracted). This bounds the scrollport
  // EXACTLY to the space below the header, so the surface never grows past the
  // viewport and the app-shell scroller can't ride the header (its back arrow)
  // up under the status bar.
  //
  // Deliberately NOT keyboard-aware (contentContainerStyle, not the wave views'
  // keyboard-following height): that height is stable regardless of keyboard
  // state, so the sticky footer sits in the SAME place whether or not the
  // keyboard has been opened — no shrink that gets stuck short and leaves a
  // black gap under the footer after moving between steps. Focused inputs are
  // kept visible by useKeyboardFocusScroll inside the scrollport; the bottom
  // safe-area is handled by the footer's own inset. The web modal bounds its
  // own height (no style); 100dvh is a brief pre-measurement fallback.
  const pathname = usePathname();
  const { isApp } = useDeviceInfo();
  const { contentContainerStyle } = useLayout();
  const isNativeRoute = isApp && isCreateWavePathname(pathname);
  // Flex sizing can outgrow height alone when a criteria editor expands.
  // Keep the measured limit so this region remains the native scroll owner.
  const measuredOrFallbackStyle: CSSProperties =
    contentContainerStyle.height !== undefined
      ? { ...contentContainerStyle, maxHeight: contentContainerStyle.height }
      : { height: "100dvh", maxHeight: "100dvh" };
  const nativeBoundedStyle: CSSProperties | undefined = isNativeRoute
    ? measuredOrFallbackStyle
    : undefined;

  // On step change, snap the create-wave scrollport back to its top so a new
  // (taller) step doesn't start mid-page. This is handled inside CreateWaveFlow
  // via scrollResetKey={step} — it resets THAT scrollport, not the app-shell
  // scroller. (The old approach, containerRef.scrollIntoView({block:"start"}),
  // scrolled the shell instead — riding the app header up under the status bar
  // and leaving a black gap at the bottom.)

  // The Next button can sit a full screen below the offending field on
  // phones, where a validation failure with no visible reaction reads as a
  // dead button. Effects run after the error state commits, so the invalid
  // field is in the DOM by now — and scoping to the container keeps stray
  // aria-invalid fields elsewhere on the page from stealing the focus.
  useEffect(() => {
    if (!errorFocusRequest) {
      return;
    }
    const invalidField = containerRef.current?.querySelector(
      '[aria-invalid="true"], [data-wave-group-invalid="true"]'
    );
    if (!(invalidField instanceof HTMLElement)) {
      return;
    }
    invalidField.focus({ preventScroll: true });
    invalidField.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [errorFocusRequest]);
  const onDescriptionDraftChange = useCallback(() => {
    const snapshot = descriptionRef.current?.getDropSnapshot() ?? null;
    const text = getCreateWaveTextDraft(snapshot);
    setDescriptionDraft((current) => (isEqual(current, text) ? current : text));
    if (hasCreateWaveDraftMedia(snapshot)) setMediaOmitted(true);
  }, []);
  const { drafts, loadDraft, deleteDraft, clearActiveDraft, saveNow } =
    useCreateWaveDrafts({
      config,
      endDateConfig,
      step,
      scope: `${profile.primary_wallet.toLowerCase()}:${profile.id ?? ""}`,
      description: descriptionDraft,
      mediaOmitted,
      enabled: !isSubwave,
    });

  const resetTransientGroupState = useCallback(() => {
    setCriteriaReplacementByGroup({});
    setGroupResolutionByGroup({});
  }, []);

  const onLoadDraft = (draft: CreateWaveDraft) => {
    setDescriptionVisited(false);
    setDescriptionSnapshot(null);
    const description = getCreateWaveTextDraft(draft.description ?? null);
    setInitialDescription(description);
    setDescriptionDraft(description);
    setMediaOmitted(!!draft.mediaOmitted);
    setDraftLoaded(true);
    setEditorKey((key) => key + 1);
    resetTransientGroupState();
    replaceConfig(draft.config);
    setEndDateConfig(draft.endDateConfig);
    loadDraft(draft);
    void onStep({ step: CreateWaveStep.OVERVIEW, direction: "backward" });
  };

  const {
    submitting,
    chainStage,
    waveReceipt,
    desktopUnsupported,
    showDropError,
    onHaveDropToSubmitChange,
    onInlineGroupCreate,
    onComplete,
    getDescriptionForReview,
    subwaveAccessConfirmation,
  } = useCreateWaveSubmission({
    config,
    descriptionRef,
    // The draft is discarded only once the server has confirmed the wave —
    // a failed submit keeps the work recoverable.
    onSuccess: () => {
      clearActiveDraft();
      onSuccess?.();
    },
    parentWaveId,
    parentAdminGroupId,
    // On its own page nothing else closes the form once a wave is made.
    onLeave: onSuccess === undefined ? onBack : undefined,
  });

  const requestClose = () => {
    const description = descriptionRef.current?.getDropSnapshot();
    saveNow(description ?? null);
    const hasChanges =
      !isEqual(config, initialForm.current.config) ||
      !isEqual(endDateConfig, initialForm.current.endDateConfig) ||
      !!description?.parts.some(
        (part) =>
          !!part.content?.trim() ||
          part.media.length > 0 ||
          (part.attachments?.length ?? 0) > 0 ||
          (part.uploaded_attachments?.length ?? 0) > 0 ||
          !!part.quoted_drop
      ) ||
      !!description?.title ||
      (description?.metadata.length ?? 0) > 0;

    if (hasChanges) {
      setShowDiscardConfirmation(true);
    } else {
      onBack();
    }
  };
  useImperativeHandle(ref, () => ({ requestClose }));

  const setStep = async (
    targetStep: CreateWaveStep,
    direction: "forward" | "backward"
  ): Promise<void> => {
    if (step === CreateWaveStep.DESCRIPTION) {
      setDescriptionVisited(true);
    }
    if (targetStep === CreateWaveStep.REVIEW) {
      if (quickChat && getCreateWaveValidationErrors({ config, step }).length) {
        // onStep validates the current screen and blocks navigation while
        // surfacing its errors and focus request. Do not snapshot invalid input.
        await onStep({ step: targetStep, direction });
        return;
      }
      const snapshot = getDescriptionForReview();
      if (!snapshot) {
        return;
      }
      setDescriptionSnapshot(snapshot);
    }
    if (targetStep !== CreateWaveStep.GROUPS) {
      resetTransientGroupState();
    }
    return onStep({
      step: targetStep,
      direction,
      ...(isQuickChatOverview && direction === "forward"
        ? { validateGroups: true }
        : {}),
    });
  };

  const onCriteriaReplacementChange = useCallback(
    (groupType: CreateWaveGroupConfigType, active: boolean) => {
      setCriteriaReplacementByGroup((current) => {
        if (!!current[groupType] === active) {
          return current;
        }
        return { ...current, [groupType]: active };
      });
    },
    []
  );
  const onGroupResolutionChange = useCallback(
    (groupType: CreateWaveGroupConfigType, active: boolean) => {
      setGroupResolutionByGroup((current) => {
        if (!!current[groupType] === active) {
          return current;
        }
        return { ...current, [groupType]: active };
      });
    },
    []
  );
  const hasPendingCriteriaReplacement = Object.values(
    criteriaReplacementByGroup
  ).some(Boolean);
  const hasUnresolvedSelectedGroup = Object.values(groupResolutionByGroup).some(
    Boolean
  );

  const actionInProgress =
    submitting ||
    ((step === CreateWaveStep.GROUPS || quickChat) &&
      waveConfig.groupValidation.isFetching);
  const controller = {
    ...waveConfig,
    setOverview: (overview: WaveOverviewConfig) => {
      if (!isSubwave && overview.type !== config.overview.type)
        setPendingOverview(overview);
      else waveConfig.setOverview(overview);
    },
  };
  const contentProps = {
    controller,
    isSubwave,
    parentWaveName,
    descriptionSnapshot,
    overviewLeading: !isSubwave && (
      <CreateWaveDraftsSection
        drafts={drafts}
        onLoad={onLoadDraft}
        onDelete={deleteDraft}
      />
    ),
    onCriteriaReplacementChange,
    onGroupResolutionChange,
    onInlineGroupCreate,
    inlineGroupCreateOff: creationOnChain
      ? t(locale, "chainIdentity.waves.create.groupCreateOff")
      : null,
  };

  let footerNote: ReactNode = null;
  if (desktopUnsupported) {
    // From the first step, so nothing is filled in for nothing.
    footerNote = (
      <p className="tw-mb-3 tw-mt-0 tw-text-sm tw-text-iron-400">
        {t(locale, "chainIdentity.waves.create.inDesktop")}
      </p>
    );
  } else if (
    creationOnChain &&
    (step === CreateWaveStep.REVIEW || isQuickChatOverview)
  ) {
    const message =
      chainStage === null
        ? t(locale, "chainIdentity.waves.create.onChainNote")
        : chainWaveCreateStageWords(locale, chainStage);
    footerNote = (
      <div className="tw-mb-3 tw-text-sm tw-text-iron-400">
        {waveReceipt ? (
          <WaveReceipt waveId={waveReceipt} />
        ) : (
          <output>{message}</output>
        )}
      </div>
    );
  }

  return (
    // The bottom safe-area region is inside the viewport (viewport-fit=cover)
    // and iOS Safari's floating bottom chrome overlays it; without this
    // padding the last row (Previous/Next) renders half-hidden behind it.
    // The native-keyboard inset extends the scrollable area by the software
    // keyboard's height so the page can scroll the footer (and a focused
    // field) up above the keyboard instead of trapping it underneath.
    <div
      ref={containerRef}
      className="create-wave-flow tw-flex tw-min-h-0 tw-flex-1 tw-flex-col"
    >
      <CreateWaveFlow
        title={
          isSubwave ? getCreateSubwaveTitle(locale, parentWaveName) : waveTitle
        }
        onBack={requestClose}
        nativeBoundedStyle={nativeBoundedStyle}
        scrollResetKey={step}
      >
        <WavesMoveNotice className="tw-mb-4" siteWide />
        {wavesWritesPaused && (
          <p className="tw-mb-4 tw-mt-0 tw-text-sm tw-text-iron-400">
            {t(locale, "wavesMove.newWavesClosed")}
          </p>
        )}
        {creationOnChain &&
          (step === CreateWaveStep.GROUPS ||
            step === CreateWaveStep.REVIEW ||
            step === CreateWaveStep.DESCRIPTION ||
            isQuickChatOverview) && (
            <NetworkWaveAccess
              config={config}
              subwave={isSubwave}
              selecting={step === CreateWaveStep.GROUPS || isQuickChatOverview}
            />
          )}
        <CreateWaveLayout
          quickChat={quickChat}
          config={config}
          step={step}
          showActions={selectedOutcomeType === null}
          submitting={actionInProgress}
          nextDisabled={
            wavesWritesPaused ||
            hasPendingCriteriaReplacement ||
            hasUnresolvedSelectedGroup
          }
          setStep={setStep}
          onComplete={onComplete}
          footerNote={footerNote}
        >
          {isQuickChatOverview ? (
            <CreateWaveQuickChatHeader {...contentProps} />
          ) : (
            <CreateWaveStepContent {...contentProps} />
          )}
          {/* Keep the composer mounted after its first visit: hiding it preserves
              Lexical state, unsaved text, uploads, and its snapshot handle. */}
          {(quickChat ||
            descriptionVisited ||
            step === CreateWaveStep.DESCRIPTION ||
            step === CreateWaveStep.REVIEW) && (
            <div hidden={!showDescription}>
              <CreateWaveDescription
                key={editorKey}
                ref={descriptionRef}
                quickChat={quickChat}
                initialDrop={initialDescription}
                onDraftChange={onDescriptionDraftChange}
                profile={profile}
                submitting={submitting || !showDescription}
                showDropError={showDropError}
                visibilityGroupId={config.groups.canView}
                wave={{ name: config.overview.name, image: imageUrl, id: null }}
                onHaveDropToSubmitChange={onHaveDropToSubmitChange}
              />
            </div>
          )}
          {isQuickChatOverview && (
            <CreateWaveQuickChatOptions {...contentProps} />
          )}
          <output
            className={
              mediaOmitted && draftLoaded && showDescription
                ? "tw-mt-4 tw-text-sm tw-text-iron-300"
                : "tw-sr-only"
            }
          >
            {mediaOmitted && draftLoaded && showDescription
              ? t(locale, "waves.create.quick.mediaOmitted")
              : null}
          </output>
        </CreateWaveLayout>
      </CreateWaveFlow>
      <SubwaveAccessWarningDialog
        isOpen={subwaveAccessConfirmation.isOpen}
        onDecision={subwaveAccessConfirmation.onDecision}
      />
      {pendingOverview && (
        <MobileWrapperConfirmationDialog
          isOpen
          title={t(locale, "waves.create.quick.switchTitle")}
          message={t(locale, "waves.create.quick.switchMessage")}
          confirmText={t(locale, "waves.create.quick.switchConfirm")}
          cancelText={t(locale, "waves.create.dialog.keepEditing")}
          onClose={() => setPendingOverview(null)}
          onConfirm={() => {
            setDescriptionVisited(true);
            resetTransientGroupState();
            waveConfig.setOverview(pendingOverview);
            setPendingOverview(null);
          }}
          zIndexClassName="tw-z-[10000]"
        />
      )}
      {showDiscardConfirmation && (
        <MobileWrapperConfirmationDialog
          isOpen
          title={t(locale, "waves.create.dialog.discardTitle")}
          message={t(locale, "waves.create.dialog.discardMessage")}
          confirmText={t(locale, "waves.create.dialog.discardConfirm")}
          cancelText={t(locale, "waves.create.dialog.keepEditing")}
          onClose={() => setShowDiscardConfirmation(false)}
          onConfirm={onBack}
          zIndexClassName="tw-z-[10000]"
        />
      )}
    </div>
  );
}
