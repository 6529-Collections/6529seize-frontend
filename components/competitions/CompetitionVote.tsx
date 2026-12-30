"use client";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/Auth";
import { isAuthSessionForProfile } from "@/components/auth/auth-session-scope";
import { getWalletAddress } from "@/services/auth/auth.utils";
import Button from "@/components/utils/button/Button";
import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import {
  competitionScope,
  fetchCompetitionCredits,
  invalidateCompetition,
  setCompetitionVote,
} from "@/services/api/competitions-api";
import type { ApiSetCompetitionVoteRequest } from "@/generated/models/ApiSetCompetitionVoteRequest";
import { useCompetitionViewer } from "@/hooks/competitions/useCompetitionQueries";
import {
  getCompetitionSignatureFailureKey,
  toCompetitionSignatureError,
  useCompetitionSignatureFor,
} from "@/hooks/competitions/useCompetitionSignature";
import {
  newCompetitionRequestKey,
  isRejectedCompetitionCommand,
  isCompetitionAccessError,
} from "@/helpers/competition.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { useChainWavesWriters } from "@/components/chain-waves/useChainWavesWriters";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import {
  budgetAfterVote,
  scheduleIndexRefresh,
} from "@/lib/chain-waves/optimistic";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/wave-thread";
import { t, type MessageKey } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import { getCompetitionConfigLabel } from "@/helpers/competition-labels.helpers";
import { CompetitionState } from "./CompetitionState";
import CompetitionCredits from "./CompetitionCredits";
import { VotePanel } from "@/components/voting/VotePanel";
import { VoteActionButton } from "@/components/voting/VoteActionButton";
import { VOTE_INPUT_AREA_CLASSES } from "@/components/voting/VoteControl.styles";
import { VoteNumericInput } from "@/components/voting/VoteNumericInput";
import type { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import {
  type SingleWaveDropVoteMode,
  SingleWaveDropVoteSize,
} from "@/components/waves/drop/SingleWaveDropVote.types";
import SingleWaveDropVoteSlider from "@/components/waves/drop/SingleWaveDropVoteSlider";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { updateCompetitionVoteInCache } from "@/components/react-query-wrapper/utils/updateCompetitionVoteInCache";
import {
  MyVotesInput,
  MY_VOTES_INPUT_LAYOUT,
  MY_VOTES_MOBILE_INPUT_LAYOUT,
} from "@/components/brain/my-stream/votes/MyVotesInput";
import { triggerVoteSuccessHaptic } from "@/helpers/vote-haptics";

const COMPACT_VOTE_LAYOUT =
  "tw-col-span-3 tw-row-start-3 tw-w-full tw-min-w-0 tw-@container/vote-controls @[32rem]/my-vote:tw-col-span-2 @[32rem]/my-vote:tw-col-start-2 @[46rem]/my-vote:tw-col-span-1 @[46rem]/my-vote:tw-col-start-4 @[46rem]/my-vote:tw-row-span-2 @[46rem]/my-vote:tw-row-start-1";

interface CompetitionVoteProps {
  readonly entryId: string;
  readonly dropId: string;
  readonly disabled: boolean;
}

export function useCompetitionVoteBudget(
  competition: ApiCompetition,
  entryId: string,
  enabled = true
) {
  const { connectedProfile } = useAuth();
  const viewer = useCompetitionViewer();
  const identity = {
    waveId: competition.wave_id,
    competitionId: competition.id,
  };
  return useQuery({
    queryKey: [
      QueryKey.COMPETITION_CREDITS,
      { ...competitionScope(identity), viewer, entry_id: entryId },
    ],
    queryFn: ({ signal }) => fetchCompetitionCredits(identity, entryId, signal),
    enabled: enabled && Boolean(connectedProfile),
    retry: false,
    // Reuse fresh limits when sorting remounts rows; votes and events invalidate them.
    staleTime: 15_000,
  });
}

export function CompetitionVoteForm({
  competition,
  budgetEnabled = true,
  budgetVisibilityRef,
  compact = false,
  myVotes = false,
  mobile = false,
  modeControl,
  hidden,
  voteMode = "numeric",
  size,
  onVoteSuccess,
  onSubmittingChange,
  onExplainVote,
  controlledDraft,
  reply,
  entryId,
  dropId,
  disabled,
}: CompetitionVoteProps & {
  readonly competition: ApiCompetition;
  readonly budgetEnabled?: boolean | undefined;
  readonly budgetVisibilityRef?: Ref<HTMLDivElement> | undefined;
  readonly controlledDraft?:
    | {
        readonly value: string;
        readonly onChange: (value: string | null) => void;
      }
    | undefined;
  readonly reply?:
    | {
        readonly renderContent: (action: ReactNode) => ReactNode;
        readonly isValid: boolean;
        readonly onVoteApplied: () => Promise<void>;
      }
    | undefined;
  readonly compact?: boolean;
  readonly myVotes?: boolean;
  readonly mobile?: boolean;
  readonly modeControl?: ReactNode;
  readonly hidden?: boolean | undefined;
  readonly voteMode?: SingleWaveDropVoteMode | undefined;
  readonly size?: SingleWaveDropVoteSize | undefined;
  readonly onVoteSuccess?: (() => void) | undefined;
  readonly onSubmittingChange?: ((submitting: boolean) => void) | undefined;
  readonly onExplainVote?:
    | ((voteTotal: number, voteChange: number) => void)
    | undefined;
}) {
  const controlVariant =
    size === SingleWaveDropVoteSize.MINI ? "compact" : "default";
  const identity = {
    waveId: competition.wave_id,
    competitionId: competition.id,
  };
  const { requestAuth, connectedProfile, activeProfileProxy } = useAuth();
  const viewer = useCompetitionViewer();
  const currentViewer = useRef<string | null | undefined>(viewer);
  // Async vote completions must see viewer changes and unmounts at commit.
  useLayoutEffect(() => {
    currentViewer.current = viewer;
    return () => {
      currentViewer.current = undefined;
    };
  }, [viewer]);
  const locale = useBrowserLocale();
  // Votes move to the 6529 Network: shown, but not changeable here.
  const votesPaused = useWavesWritesPaused("votes");
  const canVoteNow = competition.permissions.vote && !votesPaused;
  const voteValueLabel = t(locale, "competitions.voteValue");
  const explainTooltipId = useId();
  const creditType = competition.voting.credit_type;
  const creditLabel = Object.hasOwn(WAVE_VOTING_LABELS, creditType)
    ? WAVE_VOTING_LABELS[creditType as ApiWaveCreditType]
    : getCompetitionConfigLabel(locale, creditType);
  const client = useQueryClient();
  const sign = useCompetitionSignatureFor(competition);
  const credit = useCompetitionVoteBudget(competition, entryId, budgetEnabled);
  const chainWriters = useChainWavesWriters();
  const [draft, setDraft] = useState<{ source: string; value: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageKey | null>(null);
  const [chainFailure, setChainFailure] = useState<ReactNode>(null);
  const [saved, setSaved] = useState(false);
  const [lastVote, setLastVote] = useState<{
    source: string;
    total: number;
    change: number;
  } | null>(null);
  const pending = useRef<{
    actor: string | null;
    body: ApiSetCompetitionVoteRequest;
  } | null>(null);
  const source = `${competition.id}:${entryId}:${viewer ?? "anonymous"}`;
  const value =
    controlledDraft?.value ??
    (draft?.source === source
      ? draft.value
      : String(credit.data?.current_vote ?? 0));
  const setVoteDraft = (next: string) => {
    if (controlledDraft) controlledDraft.onChange(next);
    else setDraft({ source, value: next });
  };
  const numeric = Number(value);
  const errorDescriptionId = failed
    ? `competition-vote-error-${entryId}`
    : undefined;
  const rangeDescriptionId = `competition-vote-range-${entryId}`;
  const voteInputId = `competition-vote-${entryId}`;
  const min = credit.data?.min_vote;
  const max = credit.data?.max_vote;
  const updateNumericDraft = (next: string) => {
    setVoteDraft(next);
    setSaved(false);
  };
  const valid =
    value.trim() !== "" &&
    Number.isSafeInteger(numeric) &&
    min !== null &&
    min !== undefined &&
    max !== null &&
    max !== undefined &&
    numeric >= min &&
    numeric <= max;
  const submit = async () => {
    if (busy || !valid || reply?.isValid === false || disabled || !canVoteNow)
      return;
    const address = getWalletAddress();
    const isCurrentActor = () =>
      currentViewer.current === viewer &&
      isAuthSessionForProfile({
        address,
        profileId: connectedProfile?.id,
        proxyProfileId: activeProfileProxy?.created_by.id,
      });
    setBusy(true);
    onSubmittingChange?.(true);
    setFailed(null);
    setSaved(false);
    try {
      if (chainWriters) {
        // On the 6529 Network the vote carries its own signature. The caches
        // show it until 6529.io's index has read the block.
        await chainWriters.vote({ dropId, amount: numeric });
        pending.current = null;
        if (credit.data) {
          await updateCompetitionVoteInCache(client, {
            ...identity,
            viewer,
            entryId,
            dropId,
            budget: budgetAfterVote(credit.data, numeric),
            isCurrentViewer: isCurrentActor,
          });
        }
        if (isCurrentActor()) {
          setDraft(null);
          controlledDraft?.onChange(null);
          setSaved(true);
          setLastVote({
            source,
            total: numeric,
            change: numeric - (credit.data?.current_vote ?? 0),
          });
          void reply?.onVoteApplied();
          onVoteSuccess?.();
        }
        scheduleIndexRefresh(() => invalidateCompetition(client, identity));
        return;
      }
      if (!(await requestAuth()).success || !isCurrentActor()) return;
      let body =
        pending.current?.actor === viewer ? pending.current.body : null;
      if (
        body?.value !== numeric ||
        body.config_version !== competition.config_version
      ) {
        body = {
          idempotency_key: newCompetitionRequestKey(),
          config_version: competition.config_version,
          value: numeric,
        };
        if (competition.voting.signature_required)
          body.signature = await sign(
            "VOTE_SET",
            { value: numeric },
            entryId,
            dropId
          ).catch((error: unknown) => {
            throw toCompetitionSignatureError(error);
          });
        pending.current = { actor: viewer, body };
      }
      if (!isCurrentActor()) return;
      const budget = await setCompetitionVote(identity, entryId, body);
      pending.current = null;
      await updateCompetitionVoteInCache(client, {
        ...identity,
        viewer,
        entryId,
        dropId,
        budget,
        isCurrentViewer: isCurrentActor,
      });
      if (isCurrentActor()) {
        setDraft(null);
        controlledDraft?.onChange(null);
        setSaved(true);
        setLastVote({
          source,
          total: numeric,
          change: numeric - (credit.data?.current_vote ?? 0),
        });
        void reply?.onVoteApplied();
        onVoteSuccess?.();
        if (myVotes) triggerVoteSuccessHaptic();
      }
      void invalidateCompetition(client, identity).catch(() => undefined);
    } catch (error) {
      if (isRejectedCompetitionCommand(error)) pending.current = null;
      // Cancelled at the wallet prompt: nothing was sent.
      if (chainWriters && isUserRejectedSigningError(error)) return;
      setChainFailure(
        chainWriters
          ? (chainIdentityPointer(locale, error) ??
              chainWavesErrorMessage(locale, error))
          : null
      );
      setFailed(
        getCompetitionSignatureFailureKey(error) ?? "competitions.failure"
      );
      await credit.refetch();
    } finally {
      setBusy(false);
      onSubmittingChange?.(false);
    }
  };
  const renderPanel = (content: ReactNode, currentVote?: number) =>
    compact ? (
      content
    ) : (
      <VotePanel
        mode={voteMode}
        modeControl={modeControl}
        variant={controlVariant}
        hidden={hidden}
        inlineVote={
          controlVariant === "compact" &&
          currentVote !== undefined &&
          !hidden &&
          !disabled &&
          canVoteNow
            ? {
                amount: currentVote,
                credit: creditLabel,
                dropId,
              }
            : undefined
        }
      >
        {content}
      </VotePanel>
    );
  if (!connectedProfile)
    return renderPanel(
      <p className="tw-text-sm tw-text-iron-400">
        {t(locale, "competitions.signIn")}
      </p>
    );
  if (credit.isPending && compact && myVotes)
    return (
      <div
        ref={budgetVisibilityRef}
        role="status"
        aria-label={t(locale, "competitions.loading")}
        className={`tw-grid tw-grid-cols-[minmax(0,1fr)_auto] tw-items-center tw-gap-2 ${mobile ? MY_VOTES_MOBILE_INPUT_LAYOUT : MY_VOTES_INPUT_LAYOUT}`}
        aria-busy="true"
        aria-live="off"
      >
        <div className="tw-h-[46px] tw-animate-pulse tw-rounded-lg tw-bg-iron-900 motion-reduce:tw-animate-none" />
        {onExplainVote && (
          <div className="tw-h-11 tw-w-20 tw-animate-pulse tw-rounded-lg tw-bg-iron-900 motion-reduce:tw-animate-none" />
        )}
      </div>
    );
  if (credit.isPending)
    return compact ? (
      <div
        ref={budgetVisibilityRef}
        role="status"
        aria-label={t(locale, "competitions.loading")}
        className={COMPACT_VOTE_LAYOUT}
      >
        <div
          aria-hidden="true"
          className="tw-grid tw-grid-cols-[minmax(0,1fr)_auto] tw-items-center tw-gap-x-2 tw-gap-y-1"
        >
          <div
            className={`tw-col-span-2 tw-h-11 tw-animate-pulse tw-rounded-lg tw-bg-iron-900 @[24rem]/vote-controls:tw-col-span-1 motion-reduce:tw-animate-none ${onExplainVote ? "" : "@[24rem]/vote-controls:!tw-col-span-2"}`}
          />
          <div className="tw-row-start-2 tw-h-5 tw-w-3/4 tw-animate-pulse tw-rounded tw-bg-iron-900 @[24rem]/vote-controls:tw-col-span-2 motion-reduce:tw-animate-none" />
          {onExplainVote && (
            <div className="tw-col-start-2 tw-row-start-2 tw-h-11 tw-w-24 tw-animate-pulse tw-rounded-md tw-bg-iron-900 @[24rem]/vote-controls:tw-row-start-1 @[46rem]/my-vote:tw-h-9 @[46rem]/my-vote:tw-w-24 motion-reduce:tw-animate-none" />
          )}
        </div>
      </div>
    ) : (
      renderPanel(<CompetitionState />)
    );
  if (
    credit.isError &&
    (!credit.data || isCompetitionAccessError(credit.error))
  )
    return renderPanel(
      <CompetitionState
        error
        retry={() => {
          void credit.refetch();
        }}
      />
    );
  if (compact && myVotes)
    return (
      <div
        ref={budgetVisibilityRef}
        className={
          mobile ? MY_VOTES_MOBILE_INPUT_LAYOUT : MY_VOTES_INPUT_LAYOUT
        }
      >
        <MyVotesInput
          mobile={mobile}
          className=""
          alwaysShowHelper={!mobile}
          id={voteInputId}
          label={voteValueLabel}
          value={value}
          currentVote={credit.data.current_vote ?? 0}
          unit={creditLabel}
          min={min ?? 0}
          valid={valid}
          disabled={disabled || !canVoteNow}
          busy={busy}
          helperText={t(locale, "competitions.voteRange", {
            min: formatInteger(locale, min ?? 0),
            max: formatInteger(locale, max ?? 0),
          })}
          error={failed ? (chainFailure ?? t(locale, failed)) : null}
          saveLabel={t(
            locale,
            busy ? "competitions.saving" : "competitions.vote"
          )}
          explainLabel={t(locale, "waves.voteRationale.explainAriaLabel")}
          explainDescription={t(locale, "waves.voteRationale.savedDescription")}
          canExplain={
            credit.data.current_vote !== null && credit.data.current_vote !== 0
          }
          onChange={updateNumericDraft}
          onBlur={() => {
            if (value === "" || value === "-") {
              setVoteDraft(String(credit.data.current_vote ?? 0));
            }
          }}
          onSubmit={() => void submit()}
          onExplain={
            onExplainVote
              ? () => {
                  const total = credit.data.current_vote ?? 0;
                  onExplainVote(
                    total,
                    lastVote?.source === source && lastVote.total === total
                      ? lastVote.change
                      : 0
                  );
                }
              : undefined
          }
        />
      </div>
    );
  if (compact)
    return (
      <form
        data-vote-controls
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className={`${COMPACT_VOTE_LAYOUT} tw-cursor-default`}
      >
        <label className="tw-sr-only" htmlFor={voteInputId}>
          {voteValueLabel}
        </label>
        <div
          ref={budgetVisibilityRef}
          className="tw-grid tw-grid-cols-[minmax(0,1fr)_auto] tw-items-center tw-gap-x-2 tw-gap-y-1"
        >
          <div
            className={`tw-col-span-2 tw-flex tw-min-w-0 tw-items-center tw-gap-x-1 tw-rounded-lg tw-bg-iron-900 tw-pr-1 tw-ring-1 tw-ring-inset tw-ring-iron-700 focus-within:tw-ring-2 focus-within:tw-ring-primary-400 @[24rem]/vote-controls:tw-col-span-1 @[46rem]/my-vote:tw-gap-x-2 ${onExplainVote ? "" : "@[24rem]/vote-controls:!tw-col-span-2"}`}
          >
            <input
              id={voteInputId}
              type="number"
              step="1"
              min={min ?? undefined}
              max={max ?? undefined}
              value={value}
              onChange={(event) => setVoteDraft(event.target.value)}
              disabled={busy || disabled || !canVoteNow}
              aria-invalid={!valid}
              aria-describedby={[rangeDescriptionId, errorDescriptionId]
                .filter(Boolean)
                .join(" ")}
              className="tw-h-11 tw-w-[12ch] tw-min-w-[10ch] tw-max-w-[12ch] tw-flex-1 tw-rounded-lg tw-border-0 tw-bg-transparent tw-pl-3 tw-pr-0 tw-text-base tw-font-semibold !tw-tabular-nums tw-text-iron-50 tw-outline-none [appearance:textfield] focus:tw-ring-0 @[46rem]/my-vote:tw-h-9 @[46rem]/my-vote:tw-min-w-0 @[46rem]/my-vote:tw-text-sm [&::-webkit-inner-spin-button]:tw-appearance-none [&::-webkit-outer-spin-button]:tw-appearance-none"
            />
            <span className="tw-ml-auto tw-mr-2 tw-flex-shrink-0 tw-whitespace-nowrap tw-py-1 tw-text-xs tw-leading-4 tw-text-iron-400">
              {creditLabel}
            </span>
            <button
              type="submit"
              className="tw-group/vote-save tw-h-11 tw-min-w-11 tw-flex-shrink-0 tw-whitespace-nowrap tw-rounded-md tw-border-0 tw-bg-transparent tw-px-0 tw-py-1 tw-text-xs tw-font-semibold tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
              disabled={
                busy ||
                disabled ||
                !canVoteNow ||
                !valid ||
                numeric === credit.data.current_vote
              }
            >
              <span className="tw-flex tw-h-9 tw-w-full tw-items-center tw-justify-center tw-rounded-md tw-bg-primary-500 tw-px-2 group-disabled/vote-save:tw-bg-transparent group-disabled/vote-save:tw-text-iron-500">
                {t(locale, busy ? "competitions.saving" : "competitions.vote")}
              </span>
            </button>
          </div>
          <p
            id={rangeDescriptionId}
            className="tw-row-start-2 tw-m-0 tw-min-w-0 tw-break-words tw-text-xs tw-leading-5 tw-text-iron-400 @[24rem]/vote-controls:tw-col-span-2"
          >
            {t(locale, "competitions.voteRange", {
              min: formatInteger(locale, min ?? 0),
              max: formatInteger(locale, max ?? 0),
            })}
          </p>
          {onExplainVote && (
            <>
              <Button
                variant="tertiary"
                size="sm"
                className="tw-relative tw-col-start-2 tw-row-start-2 tw-my-1 tw-self-center !tw-font-medium after:tw-absolute after:tw-inset-x-0 after:tw-top-1/2 after:tw-h-11 after:-tw-translate-y-1/2 after:tw-content-[''] @[24rem]/vote-controls:tw-row-start-1 @[46rem]/my-vote:tw-my-0"
                aria-label={t(locale, "waves.voteRationale.explainAriaLabel")}
                data-tooltip-id={explainTooltipId}
                data-tooltip-content={t(
                  locale,
                  "waves.voteRationale.savedDescription"
                )}
                disabled={
                  busy ||
                  disabled ||
                  !canVoteNow ||
                  credit.data.current_vote === null ||
                  credit.data.current_vote === 0
                }
                onClick={() => {
                  const total = credit.data.current_vote ?? 0;
                  onExplainVote(
                    total,
                    lastVote?.source === source && lastVote.total === total
                      ? lastVote.change
                      : 0
                  );
                }}
              >
                {t(locale, "waves.voteRationale.explain")}
              </Button>
              <BodyPortalTooltip
                id={explainTooltipId}
                place="top"
                offset={8}
                opacity={1}
                style={TOOLTIP_STYLES}
                className="tw-max-w-64 tw-whitespace-normal"
                closeEvents={{ mouseleave: true, blur: true, click: true }}
                globalCloseEvents={{
                  escape: true,
                  clickOutsideAnchor: true,
                  scroll: true,
                }}
              />
            </>
          )}
        </div>
        {failed && (
          <p
            id={errorDescriptionId}
            role="alert"
            className="tw-mb-0 tw-mt-1 tw-text-xs tw-text-red"
          >
            {chainFailure ?? t(locale, failed)}
          </p>
        )}
      </form>
    );
  const voteAction = (
    <div
      className={`tw-flex tw-justify-end ${size === SingleWaveDropVoteSize.MINI ? "tw-ml-auto tw-w-auto" : "tw-w-full"}`}
    >
      <VoteActionButton
        type="submit"
        amount={numeric}
        unit={creditLabel}
        variant={controlVariant}
        disabled={
          busy || disabled || !canVoteNow || !valid || reply?.isValid === false
        }
      >
        {busy ? t(locale, "competitions.saving") : undefined}
      </VoteActionButton>
    </div>
  );
  return renderPanel(
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className={
        controlVariant === "compact"
          ? "tw-flex tw-flex-col tw-gap-y-3.5"
          : "tw-space-y-3"
      }
    >
      <div
        className={
          controlVariant === "compact" ? "tw-space-y-2.5" : "tw-space-y-3"
        }
      >
        <div
          data-vote-input-area
          className={`tw-flex tw-min-w-0 tw-flex-col tw-justify-center ${VOTE_INPUT_AREA_CLASSES[controlVariant]}`}
        >
          {voteMode === "slider" ? (
            <fieldset
              className={`tw-m-0 tw-min-w-0 tw-border-0 tw-px-2 ${controlVariant === "compact" ? "tw-pb-0 tw-pt-[26px]" : "tw-pb-2 tw-pt-0"}`}
              disabled={busy || disabled || !canVoteNow}
            >
              <legend className="tw-sr-only">{voteValueLabel}</legend>
              <SingleWaveDropVoteSlider
                voteValue={Number.isFinite(numeric) ? numeric : 0}
                minValue={min ?? 0}
                maxValue={max ?? 0}
                size={size}
                label={creditLabel}
                setVoteValue={(next) => {
                  setVoteDraft(
                    String(typeof next === "function" ? next(numeric) : next)
                  );
                  setSaved(false);
                }}
              />
            </fieldset>
          ) : (
            <div className="tw-relative">
              <label htmlFor={voteInputId} className="tw-sr-only">
                {voteValueLabel}
              </label>
              <VoteNumericInput
                id={voteInputId}
                unit={creditLabel}
                variant={controlVariant}
                type="number"
                step="1"
                min={min ?? undefined}
                max={max ?? undefined}
                value={value}
                disabled={busy || disabled || !canVoteNow}
                aria-invalid={!valid}
                aria-describedby={errorDescriptionId}
                onChange={(event) => updateNumericDraft(event.target.value)}
                adjustments={
                  typeof min === "number" && typeof max === "number"
                    ? {
                        min,
                        max,
                        value: Number.isSafeInteger(numeric) ? numeric : 0,
                        onChange: (next) => updateNumericDraft(String(next)),
                      }
                    : undefined
                }
              />
            </div>
          )}
        </div>
        <CompetitionCredits
          budget={credit.data}
          unit={creditLabel}
          variant={controlVariant}
        />
      </div>
      {reply ? reply.renderContent(voteAction) : voteAction}
      {(disabled || !canVoteNow) && (
        <p className="tw-text-sm tw-text-iron-400">
          {t(
            locale,
            disabled || !competition.permissions.vote
              ? "competitions.voteClosed"
              : "wavesMove.paused"
          )}
        </p>
      )}
      {failed && (
        <p
          id={errorDescriptionId}
          role="alert"
          className="tw-text-sm tw-text-red"
        >
          {chainFailure ?? t(locale, failed)}
        </p>
      )}
      {saved && (
        <output className="tw-block tw-text-sm tw-text-emerald-400">
          {t(locale, "competitions.saved")}
        </output>
      )}
    </form>,
    credit.data.current_vote ?? 0
  );
}
