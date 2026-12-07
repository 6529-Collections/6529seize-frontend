"use client";
import { ApiCompetitionLifecycle } from "@/generated/models/ApiCompetitionLifecycle";
import type { ReactNode } from "react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { ApiCompetitionRulesInputTypeEnum } from "@/generated/models/ApiCompetitionRulesInput";
import { useWaveConfig } from "@/components/waves/create-wave/hooks/useWaveConfig";
import useKeyboardFocusScroll from "@/components/waves/create-wave/hooks/useKeyboardFocusScroll";
import { useCompetitionDraftSave } from "@/hooks/competitions/useCompetitionDraftSave";
import { readCompetitionEditorDraft } from "@/helpers/competition-editor-draft.helpers";
import CreateWaveStepContent from "@/components/waves/create-wave/CreateWaveStepContent";
import CreateWaveGroup from "@/components/waves/create-wave/groups/CreateWaveGroup";
import WaveAccessPreview from "@/components/waves/WaveAccessPreview";
import CreateWaveDisplaySettings from "@/components/waves/create-wave/overview/CreateWaveDisplaySettings";
import RankScheduleModeSelector from "@/components/waves/create-wave/overview/type/RankScheduleModeSelector";
import CreateWaveToggle from "@/components/waves/create-wave/utils/CreateWaveToggle";
import CreateWaveDropdown from "@/components/waves/create-wave/utils/CreateWaveDropdown";
import {
  CreateWaveStep,
  CreateWaveGroupConfigType,
  type CreateWaveConfig,
} from "@/types/waves.types";
import { getCreateWaveValidationErrors } from "@/helpers/waves/create-wave.validation";
import {
  competitionDraftToForm,
  competitionFormToDraft,
} from "@/helpers/competition-config.helpers";
import {
  commonApiFetch,
  getStructuredApiErrorStatus,
} from "@/services/api/common-api";
import {
  competitionEndpoint,
  competitionScope,
  createCompetition,
  performCompetitionAction,
  invalidateCompetition,
} from "@/services/api/competitions-api";
import {
  getCompetitionRoute,
  newCompetitionRequestKey,
} from "@/helpers/competition.helpers";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import {
  useCompetitionViewer,
  useCompetitionResource,
} from "@/hooks/competitions/useCompetitionQueries";
import { useAuth } from "@/components/auth/Auth";
import { useGroupMutations } from "@/hooks/groups/useGroupMutations";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import CompetitionDraftEditorFooter from "./CompetitionDraftEditorFooter";
import CompetitionDraftEditorLayout, {
  DecisionNameField,
  getDecisionValidationFeedback,
  RulesLockedNote,
  rulesLockedNoteId,
  useDisplaySettingsDisclosure,
} from "./CompetitionDraftEditorLayout";
import { CompetitionState, COMPETITION_BUTTON } from "./CompetitionState";
import { useChainDecisionPublisher } from "./ChainDecisionPublish";

const EDITOR_INPUT =
  "tw-block tw-min-h-11 tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-2.5 tw-text-base tw-text-iron-50 hover:tw-border-iron-600 focus:tw-border-primary-400 focus:tw-outline focus:tw-outline-2 focus:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 sm:tw-text-sm";
const subscribeHydration = () => () => undefined;

const STEPS = [
  CreateWaveStep.OVERVIEW,
  CreateWaveStep.GROUPS,
  CreateWaveStep.DATES,
  CreateWaveStep.DROPS,
  CreateWaveStep.VOTING,
  CreateWaveStep.OUTCOMES,
  CreateWaveStep.RULES,
  CreateWaveStep.REVIEW,
];

/** Describe whether a competition draft is saving, server-saved, or retained locally. */
function getSaveStatus(
  locale: ReturnType<typeof useBrowserLocale>,
  persistence: ReturnType<typeof useCompetitionDraftSave>
) {
  if (persistence.busy) return t(locale, "competitions.saving");
  if (persistence.isSaved) return t(locale, "competitions.saved");
  return t(
    locale,
    persistence.localSaved
      ? "competitions.savedLocally"
      : "competitions.unsaved"
  );
}

/** A form for the 6529 Network starts on a credit it takes: TDH unless REP. */
function chainDecisionForm(form: CreateWaveConfig): CreateWaveConfig {
  return form.voting.type === ApiWaveCreditType.Tdh ||
    form.voting.type === ApiWaveCreditType.Rep
    ? form
    : { ...form, voting: { ...form.voting, type: ApiWaveCreditType.Tdh } };
}

/**
 * A draft for the 6529 Network leaves out what it can't take, which its
 * editor doesn't show: entries are never anonymous, and an approval has no
 * time weighting and no threshold hold.
 */
function chainDecisionDraft(
  draft: ApiCompetitionDraftInput
): ApiCompetitionDraftInput {
  const participation = {
    ...draft.participation,
    anonymous_submissions: false,
  };
  return draft.rules.type === ApiCompetitionRulesInputTypeEnum.Approve
    ? {
        ...draft,
        participation,
        rules: {
          ...draft.rules,
          time_lock_ms: null,
          winning_threshold_min_duration_ms: null,
        },
      }
    : { ...draft, participation };
}

/** Edit competition rules while retaining the parent Wave's shared chat settings. */
function DraftForm({
  wave,
  competition,
  actions,
  initial,
  lockedRules = false,
  preservePublishedRules = false,
  lockVotingCredits = false,
  onClose,
}: {
  readonly wave: ApiWave;
  readonly competition?: ApiCompetition;
  readonly actions?: ReactNode;
  readonly initial?: ApiCompetitionDraftInput;
  readonly lockedRules?: boolean;
  readonly preservePublishedRules?: boolean;
  readonly lockVotingCredits?: boolean;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const isPhone = useMediaQuery(PHONE_WAVES_LAYOUT_QUERY);
  const validationFeedbackId = useId();
  const router = useRouter();
  const client = useQueryClient();
  const { connectedProfile, requestAuth } = useAuth();
  const viewer = useCompetitionViewer();
  const storageKey = `competition-editor:v1:${viewer ?? "anonymous"}:${wave.id}:${competition?.id ?? "new"}`;
  const [restored] = useState(() =>
    readCompetitionEditorDraft(storageKey, Boolean(competition))
  );
  const seed = restored?.input ?? initial;
  const anonymityLocked =
    competition !== undefined &&
    competition.lifecycle !== ApiCompetitionLifecycle.Draft;
  // In a wave that moved, a new decision is published on the 6529 Network.
  const chain = useChainDecisionPublisher(wave);
  const onChain = chain !== null;
  const controller = useWaveConfig({
    initialViewGroupId: wave.visibility.scope.group?.id ?? null,
    initialWaveType: ApiWaveType.Rank,
    initialConfigTransform: (defaults) => {
      const form = seed
        ? competitionDraftToForm(seed, defaults, wave)
        : {
            ...defaults,
            groups: {
              ...defaults.groups,
              admin: wave.wave.admin_group.group?.id ?? null,
            },
          };
      return onChain ? chainDecisionForm(form) : form;
    },
  });
  const { config, step } = controller;
  const [description, setDescription] = useState(seed?.description ?? "");
  const [voteSignature, setVoteSignature] = useState(
    seed?.voting.signature_required ?? false
  );
  const [anonymousSubmissions, setAnonymousSubmissions] = useState(
    (anonymityLocked ? initial : seed)?.participation.anonymous_submissions ??
      false
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<"conflict" | "failure" | null>(null);
  const publishCommand = useRef<{ version: number; key: string } | null>(null);
  const inFlight = useRef(false);
  const conflictCopyKey = useRef<string | null>(null);
  const formRef = useRef<HTMLElement>(null);
  useKeyboardFocusScroll(formRef);
  const [displaySettingsOpen, setDisplaySettingsOpen] =
    useDisplaySettingsDisclosure(step);
  const [saveErrorFocusRequest, setSaveErrorFocusRequest] = useState(0);
  const votingErrors = getCreateWaveValidationErrors({
    config,
    step: CreateWaveStep.VOTING,
  });
  const votingInvalid = !lockedRules && votingErrors.length > 0;
  const visibleErrors =
    saveErrorFocusRequest > 0 && step === CreateWaveStep.VOTING
      ? votingErrors
      : controller.errors;
  const { submit: submitGroup } = useGroupMutations({
    requestAuth,
    onGroupCreate: () => undefined,
  });
  const input = useMemo(() => {
    const draft = competitionFormToDraft(config, description);
    draft.participation.anonymous_submissions = anonymityLocked
      ? (initial?.participation.anonymous_submissions ?? false)
      : anonymousSubmissions;
    if (lockedRules && initial)
      return {
        ...initial,
        title: draft.title,
        description: draft.description,
        presentation: draft.presentation,
        participation: {
          ...initial.participation,
          scope: draft.participation.scope,
        },
        voting: { ...initial.voting, scope: draft.voting.scope },
      };
    const voting = { ...draft.voting, signature_required: voteSignature };
    if (onChain) return chainDecisionDraft({ ...draft, voting });
    if (preservePublishedRules && initial)
      return {
        ...draft,
        participation: {
          ...draft.participation,
          submission_strategy:
            initial.participation.submission_strategy ?? null,
        },
        voting: lockVotingCredits
          ? {
              ...voting,
              credit_type: initial.voting.credit_type,
              credit_scope:
                initial.voting.credit_scope ?? ApiWaveCreditScope.Wave,
              credit_category: initial.voting.credit_category,
              creditor_id: initial.voting.creditor_id,
              credit_nfts: initial.voting.credit_nfts ?? [],
              forbid_negative_votes: initial.voting.forbid_negative_votes,
            }
          : voting,
        rules: {
          ...draft.rules,
          type: initial.rules.type,
          max_winners:
            config.overview.type === ApiWaveType.Rank
              ? initial.rules.max_winners
              : draft.rules.max_winners,
        },
        outcomes: initial.outcomes,
      };
    return { ...draft, voting };
  }, [
    config,
    description,
    voteSignature,
    lockedRules,
    initial,
    preservePublishedRules,
    lockVotingCredits,
    anonymousSubmissions,
    anonymityLocked,
    onChain,
  ]);
  const fingerprint = JSON.stringify(input);
  const [initialFingerprint] = useState(initial ? fingerprint : "");
  const persistence = useCompetitionDraftSave({
    waveId: wave.id,
    storageKey,
    input,
    competition,
    restored,
    initialFingerprint,
    // 6529.io's API doesn't take decisions in a wave that moved: the draft
    // stays in this browser until it's published on the 6529 Network.
    canSave: !onChain && !votingInvalid && Boolean(input.title.trim()),
    finished: chain?.done === true,
    requestAuth,
  });
  const busy = submitting;
  const displayedError = error ?? persistence.error;
  const published =
    competition?.lifecycle === ApiCompetitionLifecycle.Published;
  const fullSteps =
    config.dates.ongoingRanking && config.overview.type === ApiWaveType.Rank
      ? STEPS.filter((value) => value !== CreateWaveStep.OUTCOMES)
      : STEPS;
  const steps = lockedRules
    ? [
        CreateWaveStep.OVERVIEW,
        CreateWaveStep.GROUPS,
        CreateWaveStep.RULES,
        CreateWaveStep.REVIEW,
      ]
    : fullSteps;
  const index = steps.indexOf(step);

  const validateVotingForSave = () => {
    if (!votingInvalid) return true;
    setError(null);
    void controller.onStep({
      step: CreateWaveStep.VOTING,
      direction: "backward",
    });
    setSaveErrorFocusRequest((value) => value + 1);
    return false;
  };

  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- The invalid field must mount before focus can move to it.
    if (!saveErrorFocusRequest && !controller.errorFocusRequest) return;
    const field = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]'
    );
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [saveErrorFocusRequest, controller.errorFocusRequest, step]);

  const close = async (requireSaved = false) => {
    if (inFlight.current) return;
    if (chain?.done) {
      onClose();
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    try {
      const result = await persistence.save();
      const retained = persistence.retain();
      if (!result && (requireSaved || !retained)) {
        setError("failure");
        return;
      }
      if (result) persistence.clear();
      onClose();
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };
  const publish = async () => {
    if (inFlight.current || !validateVotingForSave()) return;
    const invalidStep = steps.find(
      (value) =>
        getCreateWaveValidationErrors({ config, step: value }).length > 0
    );
    if (invalidStep !== undefined) {
      void controller.onStep({ step: invalidStep, direction: "backward" });
      setSaveErrorFocusRequest((value) => value + 1);
      return;
    }
    if (chain) {
      await publishOnChain(chain);
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const savedCompetition = await persistence.save();
      if (!savedCompetition || !(await requestAuth()).success) return;
      if (publishCommand.current?.version !== savedCompetition.config_version) {
        publishCommand.current = {
          version: savedCompetition.config_version,
          key: newCompetitionRequestKey(),
        };
      }
      const result = await performCompetitionAction(
        { waveId: wave.id, competitionId: savedCompetition.id },
        "publish",
        {
          idempotency_key: publishCommand.current.key,
          config_version: savedCompetition.config_version,
        }
      );
      persistence.clear();
      await invalidateCompetition(client, {
        waveId: wave.id,
        competitionId: result.id,
      });
      router.replace(getCompetitionRoute(wave.id, result.id));
    } catch (error_) {
      setError(
        getStructuredApiErrorStatus(error_) === 409 ? "conflict" : "failure"
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };
  const publishOnChain = async (
    publisher: NonNullable<typeof chain>
  ): Promise<void> => {
    if (publisher.done || publisher.created) return;
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      // Published: this browser's copy of the draft goes.
      if (await publisher.publish(input)) persistence.clear();
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };
  const saveConflictCopy = async () => {
    if (inFlight.current) return;
    if (!validateVotingForSave()) return;
    inFlight.current = true;
    setSubmitting(true);
    try {
      if (!(await requestAuth()).success) return;
      conflictCopyKey.current ??= newCompetitionRequestKey();
      const result = await createCompetition(wave.id, {
        idempotency_key: conflictCopyKey.current,
        config: input,
      });
      await invalidateCompetition(client, {
        waveId: wave.id,
        competitionId: result.id,
      });
      router.replace(`${getCompetitionRoute(wave.id, result.id)}?edit=1`);
    } catch {
      setError("conflict");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };
  const move = (direction: "forward" | "backward") => {
    const next = steps[index + (direction === "forward" ? 1 : -1)];
    if (next !== undefined) void controller.onStep({ step: next, direction });
  };
  const onInlineGroupCreate = async (
    payload: Parameters<typeof submitGroup>[0]["payload"]
  ) => {
    // Group writes on the 6529 Network aren't on this page yet.
    if (onChain) return null;
    const result = await submitGroup({
      payload,
      currentHandle: connectedProfile?.handle ?? null,
    });
    return result.ok ? result.group : null;
  };
  const currentStepErrors = getCreateWaveValidationErrors({ config, step });
  const invalid = currentStepErrors.length > 0;
  let content;
  if (step === CreateWaveStep.OVERVIEW)
    content = (
      <div className="tw-space-y-6">
        <div className="tw-grid tw-grid-cols-1 tw-gap-4 sm:tw-grid-cols-[minmax(0,1fr)_190px]">
          <DecisionNameField
            locale={locale}
            inputClassName={EDITOR_INPUT}
            errors={visibleErrors}
            currentErrors={currentStepErrors}
            feedbackId={validationFeedbackId}
            value={config.overview.name}
            onChange={(event) =>
              controller.setOverview({
                ...config.overview,
                name: event.target.value,
              })
            }
          />
          <div className="tw-min-w-0 tw-space-y-2 tw-text-sm tw-font-medium tw-text-iron-300">
            <span>{t(locale, "competitions.type")}</span>
            <CreateWaveDropdown
              mobileSheet
              ariaLabel={t(locale, "competitions.type")}
              disabled={published || busy || displayedError === "conflict"}
              value={config.overview.type}
              options={[
                {
                  value: ApiWaveType.Rank,
                  label: t(locale, "competitions.rank"),
                },
                {
                  value: ApiWaveType.Approve,
                  label: t(locale, "competitions.approve"),
                },
              ]}
              onChange={(type) =>
                controller.setOverview({
                  ...config.overview,
                  type,
                })
              }
            />
          </div>
        </div>
        <label className="tw-block tw-space-y-2 tw-text-sm tw-font-medium tw-text-iron-300">
          <span>{t(locale, "competitions.description")}</span>
          <textarea
            rows={4}
            className={`${EDITOR_INPUT} tw-resize-y`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        {!onChain && (
          <div className="tw-space-y-2">
            <CreateWaveToggle
              variant="decision"
              displayLabel
              label={t(locale, "competitions.anonymousSubmissions")}
              enabled={anonymousSubmissions}
              onChange={setAnonymousSubmissions}
              disabled={anonymityLocked}
              describedBy="competition-anonymity-description"
            />
            <p
              id="competition-anonymity-description"
              className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400 max-md:tw-mt-1"
            >
              {t(locale, "competitions.anonymityDescription")}
            </p>
          </div>
        )}
        {!lockedRules && config.overview.type === ApiWaveType.Rank && (
          <RankScheduleModeSelector
            isCompetition
            ongoingRanking={config.dates.ongoingRanking ?? false}
            onChange={(ongoingRanking) =>
              controller.setDates({ ...config.dates, ongoingRanking })
            }
          />
        )}
        <CreateWaveDisplaySettings
          isCompetition
          advancedOpen={displaySettingsOpen}
          onAdvancedOpenChange={setDisplaySettingsOpen}
          waveType={config.overview.type}
          display={config.display}
          errors={controller.errors}
          onChange={controller.setDisplay}
        />
      </div>
    );
  else if (step === CreateWaveStep.GROUPS)
    content = (
      <div className="tw-space-y-6">
        <p className="tw-text-sm tw-text-iron-400">
          {t(locale, "competitions.configHint")}
        </p>
        {onChain && (
          <p className="tw-m-0 tw-text-sm tw-text-iron-400">
            {t(locale, "chainIdentity.waves.decision.groupCreateOff")}
          </p>
        )}
        {[
          CreateWaveGroupConfigType.CAN_DROP,
          CreateWaveGroupConfigType.CAN_VOTE,
        ].map((groupType) => (
          <CreateWaveGroup
            key={groupType}
            waveName={config.overview.name}
            waveType={config.overview.type}
            groupType={groupType}
            groups={config.groups}
            groupsCache={controller.groupsCache}
            chatEnabled={true}
            adminCanDeleteDrops={false}
            setChatEnabled={() => undefined}
            setDropsAdminCanDelete={() => undefined}
            onGroupSelect={(group) =>
              controller.onGroupSelect({ group, groupType })
            }
            onCriteriaReplacementChange={() => undefined}
            onGroupResolutionChange={() => undefined}
            onInlineGroupCreate={onInlineGroupCreate}
            showMatchWaveAccess
            onMatchWaveAccess={() => controller.onGroupMatchView(groupType)}
            errorMessage={null}
          />
        ))}
        <WaveAccessPreview
          waveType={config.overview.type}
          groups={{
            canChat: wave.chat.scope.group?.id ?? null,
            canDrop: config.groups.canDrop,
          }}
          chatEnabled={wave.chat.enabled}
          chatRestricted={wave.chat.scope.group !== null}
        />
      </div>
    );
  else
    content = (
      <CreateWaveStepContent
        isCompetition
        lockSubmissionStrategy={preservePublishedRules}
        lockOutcomeDefinitions={preservePublishedRules}
        lockVotingCredits={lockVotingCredits}
        chainDecision={onChain}
        chatRestricted={wave.chat.scope.group !== null}
        controller={{
          ...controller,
          errors: visibleErrors,
          config: {
            ...config,
            // Competitions share the parent chat; draft defaults cannot change it.
            chat: { enabled: wave.chat.enabled },
            groups: {
              ...config.groups,
              canChat: wave.chat.scope.group?.id ?? null,
            },
          },
        }}
        descriptionSnapshot={null}
        onCriteriaReplacementChange={() => undefined}
        onGroupResolutionChange={() => undefined}
        onInlineGroupCreate={onInlineGroupCreate}
      />
    );
  const saveStatus = getSaveStatus(locale, persistence);
  const validationFeedback = getDecisionValidationFeedback(
    locale,
    visibleErrors,
    invalid,
    validationFeedbackId,
    isPhone
  );
  const footer = (
    <CompetitionDraftEditorFooter
      locale={locale}
      index={index}
      stepCount={steps.length}
      published={published}
      publishDone={chain !== null && (chain.done || chain.created)}
      busy={busy}
      conflict={displayedError === "conflict"}
      validationFeedback={validationFeedback.footer}
      onClose={() => {
        void close();
      }}
      onPrevious={() => move("backward")}
      onNext={() => move("forward")}
      onPublish={() => {
        void publish();
      }}
      onSave={() => {
        if (validateVotingForSave()) void close(true);
      }}
    />
  );
  return (
    <CompetitionDraftEditorLayout
      actions={actions}
      contentRef={formRef}
      title={t(locale, published ? "competitions.edit" : "competitions.new")}
      saveStatus={saveStatus}
      steps={steps}
      index={index}
      busy={busy}
      onClose={() => {
        void close();
      }}
      describedBy={rulesLockedNoteId(lockedRules)}
      footer={footer}
    >
      <p className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "competitions.overlap")}
      </p>
      {onChain && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-400">
          {t(locale, "chainIdentity.waves.decision.notYet")}
        </p>
      )}
      <RulesLockedNote locale={locale} show={lockedRules} />
      <fieldset
        disabled={
          busy || displayedError === "conflict" || chain?.done === true
        }
        className="tw-min-w-0 tw-border-0 tw-p-0"
      >
        {content}
        {step === CreateWaveStep.VOTING && (
          <div className="tw-mt-4">
            <CreateWaveToggle
              variant="decision"
              displayLabel
              enabled={voteSignature}
              onChange={setVoteSignature}
              label={t(locale, "competitions.requireVoteSignature")}
            />
          </div>
        )}
      </fieldset>
      <div className="tw-contents max-md:tw-hidden">
        {validationFeedback.body}
      </div>
      {chain !== null && index === steps.length - 1 && chain.status}
      {displayedError && (
        <p role="alert" className="tw-m-0 tw-text-red">
          {t(
            locale,
            displayedError === "conflict"
              ? "competitions.conflict"
              : "competitions.failure"
          )}
        </p>
      )}
      {persistence.error === "failure" && (
        <button
          type="button"
          className={`${COMPETITION_BUTTON} tw-self-start`}
          disabled={busy || persistence.busy}
          onClick={() => {
            void persistence.save();
          }}
        >
          {t(locale, "competitions.retry")}
        </button>
      )}
      {displayedError === "conflict" && (
        <button
          type="button"
          className={`${COMPETITION_BUTTON} tw-self-start`}
          disabled={busy}
          onClick={() => {
            void saveConflictCopy();
          }}
        >
          {t(locale, "competitions.saveCopy")}
        </button>
      )}
      {displayedError === "conflict" && (
        <button
          type="button"
          className={`${COMPETITION_BUTTON} tw-self-start`}
          onClick={() => {
            persistence.clear();
            globalThis.location.reload();
          }}
        >
          {t(locale, "competitions.reload")}
        </button>
      )}
    </CompetitionDraftEditorLayout>
  );
}

/** Load an existing competition configuration or open a new viewer-scoped draft. */
export default function CompetitionDraftEditor({
  wave,
  competition,
  actions,
  onClose,
}: {
  readonly wave: ApiWave;
  readonly competition?: ApiCompetition;
  readonly actions?: ReactNode;
  readonly onClose: () => void;
}) {
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );
  const viewer = useCompetitionViewer();
  const identity = { waveId: wave.id, competitionId: competition?.id ?? "new" };
  const query = useQuery({
    queryKey: [
      QueryKey.COMPETITION_RESOURCE,
      { ...competitionScope(identity), viewer },
      "configuration",
    ],
    queryFn: ({ signal }) =>
      commonApiFetch<ApiCompetitionDraftInput>({
        endpoint: `${competitionEndpoint(identity)}/configuration`,
        signal,
        errorMode: "structured",
      }),
    enabled: Boolean(competition),
    retry: false,
  });
  const entries = useCompetitionResource(
    identity,
    "entries",
    { limit: "1" },
    competition?.lifecycle === ApiCompetitionLifecycle.Published
  );
  if (!hydrated)
    return (
      <>
        {actions}
        <CompetitionState />
      </>
    );
  if (!competition)
    return (
      <DraftForm
        key={`${wave.id}:${viewer ?? "anonymous"}`}
        wave={wave}
        actions={actions}
        onClose={onClose}
      />
    );
  if (
    query.isPending ||
    (competition.lifecycle === ApiCompetitionLifecycle.Published &&
      entries.isPending)
  )
    return (
      <>
        {actions}
        <CompetitionState />
      </>
    );
  if (query.isError || entries.isError)
    return (
      <>
        {actions}
        <CompetitionState
          error
          retry={() => {
            void entries.refetch();
            void query.refetch();
          }}
        />
      </>
    );
  return (
    <DraftForm
      key={`${competition.id}:${viewer ?? "anonymous"}`}
      wave={wave}
      actions={actions}
      competition={competition}
      initial={query.data}
      lockedRules={
        competition.permissions.edit_rules_after_activity !== true &&
        Boolean(entries.data?.pages.some((page) => page.data.length > 0))
      }
      preservePublishedRules={
        competition.permissions.edit_rules_after_activity === true
      }
      lockVotingCredits={
        competition.permissions.edit_rules_after_activity === true &&
        competition.permissions.edit_credit_rules !== true
      }
      onClose={onClose}
    />
  );
}
