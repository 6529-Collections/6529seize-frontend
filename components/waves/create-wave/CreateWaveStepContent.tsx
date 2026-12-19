import type { ReactNode } from "react";
import type { CreateDropConfig } from "@/entities/IDrop";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ApiGroupFull } from "@/generated/models/ApiGroupFull";
import { CreateWaveStep } from "@/types/waves.types";
import type { CreateWaveGroupConfigType } from "@/types/waves.types";
import CreateWaveDates from "./dates/CreateWaveDates";
import CreateWaveDrops from "./drops/CreateWaveDrops";
import { NetworkWavePicker } from "./groups/networkWaveGroups";
import CreateWaveGroups from "./groups/CreateWaveGroups";
import type { useWaveConfig } from "./hooks/useWaveConfig";
import CreateWaveOutcomes from "./outcomes/CreateWaveOutcomes";
import CreateWaveOverview from "./overview/CreateWaveOverview";
import CreateWaveRules from "./CreateWaveRules";
import CreateWaveReview from "./review/CreateWaveReview";
import CreateWaveVoting from "./voting/CreateWaveVoting";

type WaveConfigController = ReturnType<typeof useWaveConfig>;

export default function CreateWaveStepContent({
  controller,
  isCompetition = false,
  chatRestricted,
  lockSubmissionStrategy = false,
  lockOutcomeDefinitions = false,
  lockVotingCredits = false,
  chainDecision = false,
  overviewLeading,
  isSubwave = false,
  parentWaveName,
  descriptionSnapshot,
  onCriteriaReplacementChange,
  onGroupResolutionChange,
  onInlineGroupCreate,
  inlineGroupCreateOff = null,
  stepOverride,
}: {
  readonly controller: WaveConfigController;
  readonly stepOverride?: CreateWaveStep;
  readonly isCompetition?: boolean;
  readonly chatRestricted?: boolean | undefined;
  readonly lockSubmissionStrategy?: boolean;
  readonly lockOutcomeDefinitions?: boolean;
  readonly lockVotingCredits?: boolean;
  /**
   * A decision published on the 6529 Network: only the voting settings it
   * takes are offered.
   */
  readonly chainDecision?: boolean;
  /** Rendered above the Overview step's fields (e.g. saved drafts). */
  readonly overviewLeading?: ReactNode;
  readonly isSubwave?: boolean;
  readonly parentWaveName?: string | null | undefined;
  readonly descriptionSnapshot: CreateDropConfig | null;
  readonly onCriteriaReplacementChange: (
    groupType: CreateWaveGroupConfigType,
    active: boolean
  ) => void;
  readonly onGroupResolutionChange: (
    groupType: CreateWaveGroupConfigType,
    active: boolean
  ) => void;
  readonly onInlineGroupCreate: (
    payload: ApiCreateGroup
  ) => Promise<ApiGroupFull | null>;
  /** Set when groups can't be made in this form: what a create press says. */
  readonly inlineGroupCreateOff?: string | null | undefined;
}) {
  const {
    config,
    step,
    selectedOutcomeType,
    errors,
    groupsCache,
    groupValidation,
    isMemeCountLoading,
    isMemeCountError,
    setOverview,
    setDates,
    setDrops,
    setOutcomes,
    setDisplay,
    setDropsAdminCanDelete,
    onOutcomeTypeChange,
    onGroupSelect,
    onGroupMatchView,
    onVotingTypeChange,
    onCategoryChange,
    onProfileIdChange,
    onCreditNftsChange,
    onCreditScopeChange,
    onMaxVotesPerIdentityPerDropChange,
    onAllowNegativeVotesChange,
    onTimeWeightedVotingChange,
    onThresholdChange,
    onThresholdTimeChange,
    onApprovalMaxWinnersChange,
    onChatEnabledChange,
  } = controller;

  const savedNetworkGroupsOnly = inlineGroupCreateOff !== null;
  switch (stepOverride ?? step) {
    case CreateWaveStep.OVERVIEW:
      return (
        <div className="tw-flex tw-flex-col tw-gap-y-4">
          {overviewLeading}
          <CreateWaveOverview
            overview={config.overview}
            isSubwave={isSubwave}
            parentWaveName={parentWaveName}
            display={config.display}
            errors={errors}
            ongoingRanking={config.dates.ongoingRanking ?? false}
            setOverview={setOverview}
            setDisplay={setDisplay}
            onOngoingRankingChange={(ongoingRanking) =>
              setDates({ ...config.dates, ongoingRanking })
            }
          />
        </div>
      );
    case CreateWaveStep.GROUPS:
      return (
        <NetworkWavePicker.Provider value={savedNetworkGroupsOnly}>
          <CreateWaveGroups
            inheritAdmin={savedNetworkGroupsOnly && isSubwave}
            waveName={config.overview.name}
            waveType={config.overview.type}
            groups={config.groups}
            groupsCache={groupsCache}
            invalidRoles={groupValidation.invalidRoles}
            isValidating={groupValidation.isFetching}
            validationUnavailable={groupValidation.unavailable}
            chatEnabled={config.chat.enabled}
            adminCanDeleteDrops={config.drops.adminCanDeleteDrops}
            setChatEnabled={onChatEnabledChange}
            onGroupSelect={onGroupSelect}
            onGroupMatchView={onGroupMatchView}
            onCriteriaReplacementChange={onCriteriaReplacementChange}
            onGroupResolutionChange={onGroupResolutionChange}
            onInlineGroupCreate={onInlineGroupCreate}
            inlineCreateOff={inlineGroupCreateOff}
            setDropsAdminCanDelete={setDropsAdminCanDelete}
          />
        </NetworkWavePicker.Provider>
      );
    case CreateWaveStep.DATES:
      return (
        <CreateWaveDates
          waveType={config.overview.type}
          dates={config.dates}
          errors={errors}
          setDates={setDates}
        />
      );
    case CreateWaveStep.DROPS:
      return (
        <CreateWaveDrops
          lockSubmissionStrategy={lockSubmissionStrategy}
          waveType={config.overview.type}
          drops={config.drops}
          errors={errors}
          ongoingRanking={config.dates.ongoingRanking ?? false}
          setDrops={setDrops}
        />
      );
    case CreateWaveStep.RULES:
      return (
        <CreateWaveRules
          config={config}
          setDisplay={setDisplay}
          isCompetition={isCompetition}
        />
      );
    case CreateWaveStep.VOTING:
      return (
        <CreateWaveVoting
          lockVotingCredits={lockVotingCredits}
          isCompetition={isCompetition}
          chainDecision={chainDecision}
          waveType={config.overview.type}
          selectedType={config.voting.type}
          category={config.voting.category}
          profileId={config.voting.profileId}
          creditNfts={config.voting.creditNfts}
          creditScope={config.voting.creditScope}
          memeCount={config.voting.creditNftMemeCount}
          isMemeCountLoading={isMemeCountLoading}
          isMemeCountError={isMemeCountError}
          allowNegativeVotes={config.voting.allowNegativeVotes}
          maxVotesPerIdentityPerDrop={config.voting.maxVotesPerIdentityPerDrop}
          approvalThreshold={config.approval.threshold}
          approvalThresholdTimeMs={config.approval.thresholdTimeMs}
          errors={errors}
          onTypeChange={onVotingTypeChange}
          setCategory={onCategoryChange}
          setProfileId={onProfileIdChange}
          setCreditNfts={onCreditNftsChange}
          onCreditScopeChange={onCreditScopeChange}
          onAllowNegativeVotesChange={onAllowNegativeVotesChange}
          setMaxVotesPerIdentityPerDrop={onMaxVotesPerIdentityPerDropChange}
          setApprovalThreshold={onThresholdChange}
          setApprovalThresholdTimeMs={onThresholdTimeChange}
          timeWeighted={config.voting.timeWeighted}
          onTimeWeightedChange={onTimeWeightedVotingChange}
        />
      );
    case CreateWaveStep.APPROVAL:
      return null;
    case CreateWaveStep.OUTCOMES:
      return (
        <CreateWaveOutcomes
          lockDefinitions={lockOutcomeDefinitions}
          outcomes={config.outcomes}
          outcomeType={selectedOutcomeType}
          waveType={config.overview.type}
          errors={errors}
          dates={config.dates}
          display={config.display}
          maxWinners={config.approval.maxWinners}
          setOutcomeType={onOutcomeTypeChange}
          setOutcomes={setOutcomes}
          setDisplay={setDisplay}
          setMaxWinners={onApprovalMaxWinnersChange}
        />
      );
    case CreateWaveStep.DESCRIPTION:
      return null;
    case CreateWaveStep.REVIEW:
      return (
        <CreateWaveReview
          isCompetition={isCompetition}
          chatRestricted={chatRestricted}
          config={config}
          groupsCache={groupsCache}
          description={descriptionSnapshot}
          parentWaveName={parentWaveName}
        />
      );
  }

  return null;
}
