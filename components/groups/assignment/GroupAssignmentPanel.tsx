"use client";

import type { ReactElement, ReactNode } from "react";
import Button from "@/components/utils/button/Button";
import GroupCriteriaRulePanel from "@/components/groups/assignment/GroupCriteriaRulePanel";
import { useMobilePageDraft } from "@/components/mobile-navigation/MobilePageContext";
import MobileNavigationView from "@/components/mobile-navigation/MobileNavigationView";
import { useState } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { ActionButton } from "@/components/waves/create-wave/groups/CreateWaveInlineGroupButtons";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { CreateWaveGroupSearchResultsLayout } from "@/components/waves/create-wave/groups/CreateWaveGroupSearchResults";
import CreateWaveInlineGroupDraftSummary from "@/components/waves/create-wave/groups/CreateWaveInlineGroupDraftSummary";
import CreateWaveInlineGroupExpandedPanel from "@/components/waves/create-wave/groups/CreateWaveInlineGroupExpandedPanel";
import CreateWaveInlineGroupHeader from "@/components/waves/create-wave/groups/CreateWaveInlineGroupHeader";
import CreateWaveInlineGroupIdentities from "@/components/waves/create-wave/groups/CreateWaveInlineGroupIdentities";
import CreateWaveInlineGroupPrivacy from "@/components/waves/create-wave/groups/CreateWaveInlineGroupPrivacy";
import CreateWaveInlineGroupRuleEditor from "@/components/waves/create-wave/groups/CreateWaveInlineGroupRuleEditor";
import GroupCriteriaEditor, {
  type GroupCriteriaPageRenderer,
} from "./GroupCriteriaEditor";
import { useNetworkGroup } from "./networkGroupContext";
import GroupSaveModeControl from "./GroupSaveModeControl";
import CreateWaveInlineGroupSearch from "@/components/waves/create-wave/groups/CreateWaveInlineGroupSearch";
import CreateWaveInlineGroupActions from "@/components/waves/create-wave/groups/CreateWaveInlineGroupActions";
import {
  type GroupInlinePanelOptions,
  useCreateWaveGroupInlinePanel,
} from "@/components/waves/create-wave/groups/useCreateWaveGroupInlinePanel";
import GroupMembersPreviewDialog from "@/components/groups/members/GroupMembersPreviewDialog";
import GroupMembersPreviewTrigger from "@/components/groups/members/GroupMembersPreviewTrigger";
import type { GroupMembersPreviewTarget } from "@/services/api/group-members-api";
import type { CreateWaveInlineGroupBuilderState } from "@/components/waves/create-wave/groups/createWaveInlineGroupBuilder";

const GROUP_ASSIGNMENT_PANEL_CLASS_NAME =
  "tw-relative tw-flex tw-flex-col tw-gap-4 tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-black/30 tw-p-4 tw-shadow-none sm:tw-p-5";
const WAVE_ACCESS_VARIANT = "wave-access";
export const WAVE_ACCESS_PHONE_FOOTER_CLASS_NAME =
  "tw-shrink-0 tw-bg-gradient-to-t tw-from-iron-950 tw-via-iron-950 tw-to-transparent tw-px-4 tw-pb-3 tw-pt-6 empty:tw-hidden";

type GroupAssignmentPanelStartMode = "actions" | "existing" | "criteria";

export type GroupAssignmentDraftOptions = {
  readonly initial?: CreateWaveInlineGroupBuilderState | undefined;
  readonly onApply: (draft: CreateWaveInlineGroupBuilderState) => void;
};

type GroupAssignmentPanelProps = GroupInlinePanelOptions & {
  readonly criteriaDraft?: GroupAssignmentDraftOptions | undefined;
  readonly presentation?: "default" | "quiet" | "embedded";
  readonly startMode?: GroupAssignmentPanelStartMode;
  readonly showChooseGroup?: boolean;
  readonly showPrivacyControl?: boolean;
  readonly isWaveAccessEditor?: boolean;
  readonly mobileCriteriaNavigation?: boolean;
  readonly layeredAccessIntro?: ReactElement | undefined;
  readonly simplifyCriteriaCopy?: boolean;
  readonly showMakeWavePublic?: boolean;
  readonly onMakeWavePublic?: (() => void) | undefined;
  readonly showMatchWaveAccess?: boolean;
  readonly onMatchWaveAccess?: (() => void) | undefined;
  readonly actionsContainer?: HTMLElement | null | undefined;
  readonly variant?: "default" | "wave-access";
  readonly onMembersPreview?: (target: GroupMembersPreviewTarget) => void;
};

function DraftPrivacyControl({
  disabled,
  isPrivate,
  onChange,
  inline = false,
}: {
  readonly disabled: boolean;
  readonly isPrivate: boolean | undefined;
  readonly onChange: (isPrivate: boolean) => void;
  readonly inline?: boolean;
}) {
  return (
    <CreateWaveInlineGroupPrivacy
      disabled={disabled}
      isPrivate={isPrivate ?? false}
      onChange={onChange}
      inline={inline}
    />
  );
}

function SearchPanel({
  allowGroupClear,
  defaultLabel,
  disabled,
  hasUnsavedGroup,
  onExistingGroupSelect,
  resultsLayout = "popover",
  selectedGroup,
}: {
  readonly allowGroupClear: boolean;
  readonly defaultLabel: string;
  readonly disabled: boolean;
  readonly hasUnsavedGroup: boolean;
  readonly onExistingGroupSelect: (group: ApiGroupDetails | null) => void;
  readonly resultsLayout?: CreateWaveGroupSearchResultsLayout;
  readonly selectedGroup: ApiGroupDetails | null;
}) {
  return (
    <CreateWaveInlineGroupSearch
      defaultLabel={defaultLabel}
      disabled={disabled}
      hasUnsavedGroup={hasUnsavedGroup}
      selectedGroup={selectedGroup}
      allowGroupClear={allowGroupClear}
      resultsLayout={resultsLayout}
      onSelect={onExistingGroupSelect}
    />
  );
}

type GroupAssignmentPanelState = ReturnType<
  typeof useCreateWaveGroupInlinePanel
>;

interface GroupAssignmentPanelViewProps {
  readonly draftMembersPreview: ReactNode;
  readonly membersDialog: ReactNode;
  readonly panelProps: GroupAssignmentPanelProps;
  readonly panelState: GroupAssignmentPanelState;
  readonly savedMembersPreview: ReactNode;
}

function GroupAssignmentCriteriaPanel({
  alwaysExpanded = false,
  disabled,
  isWaveAccessEditor,
  mobileNavigation,
  simplifyCriteriaCopy,
  panelState,
  variant = "default",
  renderMobilePage,
}: {
  readonly alwaysExpanded?: boolean;
  readonly disabled: boolean;
  readonly isWaveAccessEditor: boolean;
  readonly mobileNavigation: boolean;
  readonly simplifyCriteriaCopy: boolean;
  readonly panelState: GroupAssignmentPanelState;
  readonly variant?: "default" | "wave-access";
  readonly renderMobilePage?: GroupCriteriaPageRenderer | undefined;
}) {
  const locale = useBrowserLocale();
  // This view belongs to the current edit session, not the criteria draft.
  const [showMobileCategories, setShowMobileCategories] = useState(
    variant !== WAVE_ACCESS_VARIANT || mobileNavigation
  );
  const {
    addExcludedIdentity,
    addIdentity,
    displayedBuilder,
    openRule,
    removeExcludedIdentity,
    removeIdentity,
    setDraft,
    togglePanel,
    updateExcludedWalletSources,
    updateIncludedWalletSources,
  } = panelState;
  const identityView =
    displayedBuilder.panel === "identity" ? "identities" : null;
  const desktopView =
    displayedBuilder.panel === "rule-editor"
      ? (displayedBuilder.activeRule ?? "identities")
      : identityView;
  const view = mobileNavigation && showMobileCategories ? null : desktopView;

  return (
    <GroupCriteriaEditor
      variant={variant}
      draft={displayedBuilder.draft}
      view={view}
      mobileNavigation={mobileNavigation}
      renderMobilePage={renderMobilePage}
      mobileActions={
        mobileNavigation && isWaveAccessEditor ? (
          <ActionButton
            icon={
              <XMarkIcon
                aria-hidden="true"
                className="tw-size-3.5 tw-flex-shrink-0"
              />
            }
            label={t(locale, "waves.create.actions.cancel")}
            disabled={disabled || !panelState.canReplaceCriteria}
            active
            onClick={panelState.onClearAll}
          />
        ) : undefined
      }
      onBack={
        mobileNavigation ? () => setShowMobileCategories(true) : undefined
      }
      disabled={disabled}
      onClose={
        isWaveAccessEditor || alwaysExpanded
          ? undefined
          : panelState.returnToCriteria
      }
      onViewChange={(next) => {
        setShowMobileCategories(false);
        if (next === "identities") togglePanel("identity", false);
        else openRule(next);
      }}
    >
      {view !== null &&
        (view === "identities" ? (
          <>
            {variant !== WAVE_ACCESS_VARIANT && mobileNavigation && (
              <h3 className="tw-mb-4 tw-mt-0 tw-text-base tw-font-semibold tw-text-iron-100">
                {t(locale, "waves.create.groups.identities")}
              </h3>
            )}
            <CreateWaveInlineGroupIdentities
              variant={variant}
              mobilePresentation={mobileNavigation}
              simplifyIncludedCopy={simplifyCriteriaCopy}
              showIdentityTotal={!simplifyCriteriaCopy}
              includedIdentities={displayedBuilder.identities}
              excludedIdentities={displayedBuilder.excludedIdentities}
              includedWalletSources={displayedBuilder.includedWalletSources}
              excludedWalletSources={displayedBuilder.excludedWalletSources}
              onIncludedIdentitySelect={addIdentity}
              onIncludedIdentityRemove={removeIdentity}
              onExcludedIdentitySelect={addExcludedIdentity}
              onExcludedIdentityRemove={removeExcludedIdentity}
              onIncludedWalletSourcesChange={updateIncludedWalletSources}
              onExcludedWalletSourcesChange={updateExcludedWalletSources}
            />
          </>
        ) : (
          <GroupCriteriaRulePanel mobilePresentation={mobileNavigation}>
            <CreateWaveInlineGroupRuleEditor
              networkPresentation
              scrollResultsWithEditor={mobileNavigation}
              draft={displayedBuilder.draft}
              activeRule={view}
              onDraftChange={setDraft}
            />
          </GroupCriteriaRulePanel>
        ))}
    </GroupCriteriaEditor>
  );
}

function GroupAssignmentDraftEditor({
  disabled,
  options,
  panelState,
  children,
}: {
  readonly disabled: boolean;
  readonly options: GroupAssignmentDraftOptions;
  readonly panelState: GroupAssignmentPanelState;
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  const mobileNavigation = useMediaQuery(
    "(max-width: 1023px), (any-pointer: coarse)"
  );
  return (
    <div className={GROUP_ASSIGNMENT_PANEL_CLASS_NAME}>
      <GroupAssignmentCriteriaPanel
        alwaysExpanded
        disabled={disabled}
        isWaveAccessEditor={false}
        mobileNavigation={mobileNavigation}
        simplifyCriteriaCopy={false}
        panelState={panelState}
      />
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-3">
        {children}
        <Button
          type="button"
          variant="action"
          size="sm"
          disabled={disabled || !panelState.isDraftValid}
          onClick={() => options.onApply(panelState.displayedBuilder)}
        >
          {t(locale, "profilePreferences.dm.group.done")}
        </Button>
      </div>
    </div>
  );
}

function GroupAssignmentActivePanel({
  allowGroupClear,
  defaultLabel,
  disabled,
  isWaveAccessEditor,
  mobileNavigation,
  simplifyCriteriaCopy,
  panelState,
  quiet,
  selectedGroup,
  variant,
  renderMobilePage,
}: {
  readonly allowGroupClear: boolean;
  readonly defaultLabel: string;
  readonly disabled: boolean;
  readonly isWaveAccessEditor: boolean;
  readonly mobileNavigation: boolean;
  readonly simplifyCriteriaCopy: boolean;
  readonly panelState: GroupAssignmentPanelState;
  readonly quiet: boolean;
  readonly selectedGroup: ApiGroupDetails | null;
  readonly variant: "default" | "wave-access";
  readonly renderMobilePage?: GroupCriteriaPageRenderer | undefined;
}) {
  const {
    displayedBuilder,
    hasUnsavedGroup,
    onCancelPanel,
    onExistingGroupSelect,
  } = panelState;
  if (
    ["identity", "rule-list", "rule-editor"].includes(displayedBuilder.panel)
  ) {
    return (
      <GroupAssignmentCriteriaPanel
        variant={variant}
        disabled={disabled}
        isWaveAccessEditor={isWaveAccessEditor}
        mobileNavigation={mobileNavigation}
        simplifyCriteriaCopy={simplifyCriteriaCopy}
        panelState={panelState}
        renderMobilePage={renderMobilePage}
      />
    );
  }

  if (displayedBuilder.panel === "search") {
    return (
      <CreateWaveInlineGroupExpandedPanel
        onCancel={onCancelPanel}
        cancelSize="md"
        quiet={quiet}
      >
        <SearchPanel
          allowGroupClear={allowGroupClear}
          defaultLabel={defaultLabel}
          disabled={disabled}
          hasUnsavedGroup={hasUnsavedGroup}
          onExistingGroupSelect={onExistingGroupSelect}
          selectedGroup={selectedGroup}
        />
      </CreateWaveInlineGroupExpandedPanel>
    );
  }

  return null;
}

type GroupAssignmentDraftFooterProps = {
  readonly disabled: boolean;
  readonly draftMembersPreview: ReactNode;
  readonly isWaveAccessEditor: boolean;
  readonly mobileNavigation: boolean;
  readonly panelState: GroupAssignmentPanelState;
  readonly quiet: boolean;
  readonly showPrivacyControl: boolean;
  readonly simplifyCriteriaCopy: boolean;
  readonly actionsContainer?: HTMLElement | null | undefined;
};

function GroupAssignmentDraftFooter({
  disabled,
  draftMembersPreview,
  isWaveAccessEditor,
  mobileNavigation,
  panelState,
  quiet,
  showPrivacyControl,
  simplifyCriteriaCopy,
  actionsContainer,
}: GroupAssignmentDraftFooterProps) {
  const {
    canCreateDraft,
    canReplaceGroup,
    displayedBuilder,
    draftSummary,
    isCreating,
    isCriteriaReplacementActive,
    isDraftValid,
    isSearchPanel,
    onCreateAndUse,
    replaceUnchanged,
    saveMode,
    setDraft,
    setSaveMode,
    showDraftFooter,
  } = panelState;
  const locale = useBrowserLocale();
  const networkGroup = useNetworkGroup();
  if (!showDraftFooter) {
    return null;
  }

  const saveModeControl =
    canReplaceGroup && isCriteriaReplacementActive && !isSearchPanel ? (
      <>
        <GroupSaveModeControl
          disabled={disabled || isCreating}
          saveMode={saveMode}
          onChange={setSaveMode}
        />
        {replaceUnchanged && (
          <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-400">
            {t(locale, "waves.create.groups.draft.replaceUnchanged")}
          </p>
        )}
      </>
    ) : undefined;

  const privacySwitch = (
    <DraftPrivacyControl
      inline={actionsContainer !== undefined && !mobileNavigation}
      disabled={disabled}
      isPrivate={displayedBuilder.draft.is_private}
      onChange={(isPrivate) =>
        setDraft({
          ...displayedBuilder.draft,
          is_private: isPrivate,
        })
      }
    />
  );
  // Only shown on the 6529 Network while the draft hides: say why, and
  // leave turning it off to the person.
  const privacyControl =
    showPrivacyControl && isCriteriaReplacementActive && !isSearchPanel ? (
      networkGroup ? (
        <div className="tw-flex tw-flex-col tw-gap-1">
          {privacySwitch}
          <p className="tw-mb-0 tw-mt-0 tw-max-w-xs tw-text-sm tw-text-iron-400">
            {t(locale, "waves.create.groups.draft.networkHidden")}
          </p>
        </div>
      ) : (
        privacySwitch
      )
    ) : undefined;

  return (
    <CreateWaveInlineGroupDraftSummary
      actionsContainer={actionsContainer}
      draftSummary={draftSummary}
      simplifyCriteriaCopy={simplifyCriteriaCopy}
      mobilePresentation={mobileNavigation}
      quiet={quiet}
      isValid={isDraftValid}
      canCreateDraft={canCreateDraft}
      isCreating={isCreating}
      forceVisible={isCriteriaReplacementActive}
      saveChangesLabel={isWaveAccessEditor}
      draftMembersPreview={draftMembersPreview}
      privacyControl={privacyControl}
      saveModeControl={saveModeControl}
      onCreateAndUse={onCreateAndUse}
    />
  );
}

function WaveAccessCriterionPage({
  title,
  onBack,
  intro,
  header,
  panelClassName,
  footerProps,
  children,
}: {
  readonly title: string;
  readonly onBack: () => void;
  readonly intro: ReactElement | null;
  readonly header: ReactNode;
  readonly panelClassName: string;
  readonly footerProps: GroupAssignmentDraftFooterProps;
  readonly children: ReactNode;
}) {
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  return (
    <MobileNavigationView
      title={title}
      onBack={onBack}
      springMotion
      guardDrafts={false}
      manageHistory={false}
    >
      <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">
        <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-gap-4 tw-overflow-y-auto tw-px-4 tw-pb-6">
          {intro !== null && (
            <div className="tw-flex tw-flex-col tw-gap-4">{intro}</div>
          )}
          <div className={panelClassName}>
            <div className="tw-relative tw-flex tw-flex-col tw-gap-4">
              {header}
              {children}
              <GroupAssignmentDraftFooter
                {...footerProps}
                actionsContainer={footer}
              />
            </div>
          </div>
        </div>
        <div
          ref={setFooter}
          data-wave-access-footer
          className={WAVE_ACCESS_PHONE_FOOTER_CLASS_NAME}
        />
      </div>
    </MobileNavigationView>
  );
}

function SharedGroupAssignmentPanel({
  draftMembersPreview,
  membersDialog,
  panelProps,
  panelState,
  savedMembersPreview,
}: GroupAssignmentPanelViewProps) {
  const {
    allowGroupClear = true,
    defaultLabel,
    disabled = false,
    selectedGroup,
    showChooseGroup = true,
    showPrivacyControl = true,
    isWaveAccessEditor = false,
    mobileCriteriaNavigation = false,
    layeredAccessIntro,
    simplifyCriteriaCopy = false,
    showMakeWavePublic = false,
    onMakeWavePublic,
    showMatchWaveAccess = false,
    onMatchWaveAccess,
    presentation = "default",
    actionsContainer,
    variant = "default",
  } = panelProps;
  const quiet = presentation === "quiet";
  const isDesktopViewport = useMediaQuery("(min-width: 1024px)");
  const hasTouchPointer = useMediaQuery("(any-pointer: coarse)");
  const mobileNavigation =
    mobileCriteriaNavigation && (!isDesktopViewport || hasTouchPointer);
  const {
    canReplaceCriteria,
    currentGroupLabel,
    currentGroupNamePending,
    isCriteriaReplacementActive,
    isSearchPanel,
    onClearAll,
    onReplaceCriteria,
    panelRef,
    togglePanel,
    unsavedGroupDescription,
    unsavedGroupSummary,
  } = panelState;

  const isEditingWaveAccess = isWaveAccessEditor && isCriteriaReplacementActive;
  const showSummary =
    !simplifyCriteriaCopy ||
    !isCriteriaReplacementActive ||
    selectedGroup !== null ||
    savedMembersPreview !== null;
  const showHeader =
    showSummary ||
    !isEditingWaveAccess ||
    !mobileNavigation ||
    showChooseGroup ||
    (showMakeWavePublic && Boolean(onMakeWavePublic)) ||
    (showMatchWaveAccess && Boolean(onMatchWaveAccess));

  let panelClassName =
    quiet ||
    presentation === "embedded" ||
    (variant === WAVE_ACCESS_VARIANT && !mobileNavigation)
      ? "tw-relative tw-flex tw-min-w-0 tw-flex-col tw-gap-4"
      : GROUP_ASSIGNMENT_PANEL_CLASS_NAME;
  if (variant === WAVE_ACCESS_VARIANT && mobileNavigation) {
    panelClassName +=
      " tw-group/wave-access has-[[data-wave-access-identities]]:tw-border-0 has-[[data-wave-access-identities]]:tw-bg-transparent has-[[data-wave-access-identities]]:tw-p-0";
  }

  const header = showHeader ? (
    <div
      className={`tw-flex tw-min-w-0 tw-flex-col tw-gap-3 ${variant === WAVE_ACCESS_VARIANT && mobileNavigation ? "group-has-[[data-wave-access-identities]]/wave-access:tw-hidden" : ""} ${isEditingWaveAccess ? "tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/5 tw-pb-4" : "lg:tw-flex-row lg:tw-items-start lg:tw-justify-between"}`}
    >
      <CreateWaveInlineGroupHeader
        currentGroupLabel={currentGroupLabel}
        currentGroupNamePending={currentGroupNamePending}
        showCurrentGroupTitle={
          isCriteriaReplacementActive && !simplifyCriteriaCopy
        }
        showSummary={showSummary}
        quiet={quiet}
        flat={isWaveAccessEditor}
        onCancel={
          isEditingWaveAccess && !mobileNavigation ? onClearAll : undefined
        }
        disabled={disabled || !canReplaceCriteria}
        unsavedGroupDescription={
          showChooseGroup ? unsavedGroupDescription : null
        }
        unsavedGroupSummary={showChooseGroup ? unsavedGroupSummary : null}
        membersPreview={savedMembersPreview}
      />
      <CreateWaveInlineGroupActions
        disabled={disabled}
        quiet={quiet}
        criteriaDisabled={!canReplaceCriteria}
        criteriaActive={isCriteriaReplacementActive}
        searchActive={isSearchPanel}
        showChooseGroup={showChooseGroup}
        isWaveAccessEditor={isWaveAccessEditor}
        showMakeWavePublic={showMakeWavePublic}
        onMakeWavePublic={onMakeWavePublic}
        showMatchWaveAccess={showMatchWaveAccess}
        onMatchWaveAccess={onMatchWaveAccess}
        onReplaceCriteria={
          isCriteriaReplacementActive && isWaveAccessEditor
            ? onClearAll
            : onReplaceCriteria
        }
        onUseExistingGroup={() => togglePanel("search", isSearchPanel)}
      />
    </div>
  ) : null;

  // The 6529 Network shows every group's criteria and members, so a group
  // made there can't be hidden. A group loaded from 6529.io may still hide
  // them: the switch stays while it does, so the person can turn it off.
  const networkGroup = useNetworkGroup();
  const footerProps = {
    mobileNavigation,
    disabled,
    draftMembersPreview,
    isWaveAccessEditor,
    panelState,
    quiet,
    showPrivacyControl:
      showPrivacyControl &&
      (!networkGroup || panelState.displayedBuilder.draft.is_private === true),
    simplifyCriteriaCopy,
  };

  const renderMobilePage: GroupCriteriaPageRenderer | undefined =
    mobileNavigation && layeredAccessIntro !== undefined
      ? ({ title, view, onBack, content }) => (
          <WaveAccessCriterionPage
            key={view}
            title={title}
            onBack={onBack}
            intro={view === "identities" ? null : layeredAccessIntro}
            header={view !== "identities" && header}
            panelClassName={panelClassName}
            footerProps={footerProps}
          >
            {content}
          </WaveAccessCriterionPage>
        )
      : undefined;

  return (
    <>
      <div
        ref={panelRef}
        data-mobile-group-editor={
          mobileNavigation && isEditingWaveAccess ? true : undefined
        }
        className={panelClassName}
      >
        <div className="tw-relative tw-flex tw-flex-col tw-gap-4">
          {header}

          <GroupAssignmentActivePanel
            variant={variant}
            renderMobilePage={renderMobilePage}
            mobileNavigation={mobileNavigation}
            simplifyCriteriaCopy={simplifyCriteriaCopy}
            allowGroupClear={allowGroupClear}
            defaultLabel={defaultLabel}
            disabled={disabled}
            isWaveAccessEditor={isWaveAccessEditor}
            panelState={panelState}
            quiet={quiet}
            selectedGroup={selectedGroup}
          />
          <GroupAssignmentDraftFooter
            {...footerProps}
            actionsContainer={actionsContainer}
          />
        </div>
      </div>
      {membersDialog}
    </>
  );
}

export default function GroupAssignmentPanel(props: GroupAssignmentPanelProps) {
  const {
    defaultMembersPreviewTarget,
    disabled = false,
    selectedGroup,
    membersRoleLabel,
    selectedGroupCriteriaStatus,
  } = props;
  const [previewTarget, setPreviewTarget] =
    useState<GroupMembersPreviewTarget | null>(null);
  const openMembersPreview = props.onMembersPreview ?? setPreviewTarget;
  const panelState = useCreateWaveGroupInlinePanel({
    ...props,
    initialCriteriaDraft: props.criteriaDraft?.initial,
    ...(props.criteriaDraft ? { startMode: "criteria" } : {}),
  });
  const { displayedBuilder, draftSummary, isDraftValid } = panelState;
  const [initialDraft] = useState(() => JSON.stringify(displayedBuilder.draft));
  useMobilePageDraft(
    JSON.stringify(displayedBuilder.draft) !== initialDraft,
    panelState.isCreating
  );

  const currentMembersTarget: GroupMembersPreviewTarget | null = selectedGroup
    ? { kind: "saved", group: selectedGroup }
    : (defaultMembersPreviewTarget ?? null);
  const savedMembersPreview =
    membersRoleLabel && currentMembersTarget ? (
      <GroupMembersPreviewTrigger
        target={currentMembersTarget}
        disabled={disabled}
        quiet={props.presentation === "quiet"}
        criteriaStatus={selectedGroupCriteriaStatus}
        onOpen={() => openMembersPreview(currentMembersTarget)}
      />
    ) : null;
  const draftMembersTarget: GroupMembersPreviewTarget | null =
    draftSummary !== null && isDraftValid
      ? {
          kind: "draft",
          group: displayedBuilder.draft.group,
          summary: draftSummary,
        }
      : null;
  const draftMembersPreview =
    membersRoleLabel && draftMembersTarget ? (
      <GroupMembersPreviewTrigger
        target={draftMembersTarget}
        disabled={disabled || panelState.isCreating}
        quiet={props.presentation === "quiet"}
        onOpen={() => openMembersPreview(draftMembersTarget)}
      />
    ) : null;
  const membersDialog =
    !props.onMembersPreview && membersRoleLabel && previewTarget ? (
      <GroupMembersPreviewDialog
        key={previewTarget.kind}
        target={previewTarget}
        roleLabel={membersRoleLabel}
        onClose={() => setPreviewTarget(null)}
      />
    ) : null;
  const viewProps: GroupAssignmentPanelViewProps = {
    draftMembersPreview,
    membersDialog,
    panelProps: props,
    panelState,
    savedMembersPreview,
  };

  if (props.criteriaDraft) {
    return (
      <>
        <GroupAssignmentDraftEditor
          disabled={disabled}
          options={props.criteriaDraft}
          panelState={panelState}
        >
          {draftMembersPreview}
        </GroupAssignmentDraftEditor>
        {membersDialog}
      </>
    );
  }

  return <SharedGroupAssignmentPanel {...viewProps} />;
}
