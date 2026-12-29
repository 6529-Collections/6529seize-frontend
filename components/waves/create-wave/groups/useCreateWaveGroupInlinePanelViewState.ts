import { useMemo } from "react";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { areEqualAddresses } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useGroupCriteriaIdentityLabels } from "@/hooks/useGroupCriteriaIdentityLabels";
import { useXtdhGrantQuery } from "@/hooks/useXtdhGrantQuery";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import { isChainGroupNamePending } from "@/lib/waves-move/chainGroupName";
import { validateGroupPayload } from "@/services/groups/groupMutations";
import {
  getInlineGroupDraftSummaryDetails,
  getInlineGroupRuleCount,
  hasRetiredGroupRule,
} from "./createWaveInlineGroupBuilder";
import type { CreateWaveInlineGroupBuilderState } from "./createWaveInlineGroupBuilder";
import {
  getDisplayedBuilder,
  PANEL_ACTIONS,
  PANEL_IDENTITY,
  PANEL_RULE_EDITOR,
  PANEL_RULE_LIST,
  PANEL_SEARCH,
} from "./createWaveInlineGroupPanelState";

/**
 * What the inline group panel shows: the draft's summary, whether it can be
 * saved or reset, and which panel is open.
 */
export function useCreateWaveGroupInlinePanelViewState({
  builder,
  defaultLabel,
  disabled,
  defaultIncludedIdentity,
  isCreating,
  selectedGroup,
  selectedGroupIncludedWallets,
  selectedGroupExcludedWallets,
}: {
  readonly builder: CreateWaveInlineGroupBuilderState;
  readonly defaultLabel: string;
  readonly disabled: boolean;
  readonly defaultIncludedIdentity: CommunityMemberMinimal | null;
  readonly isCreating: boolean;
  readonly selectedGroup: ApiGroupDetails | null;
  readonly selectedGroupIncludedWallets: readonly string[] | undefined;
  readonly selectedGroupExcludedWallets: readonly string[] | undefined;
}) {
  const locale = useBrowserLocale();
  const normalizedBeneficiaryGrantId =
    builder.draft.group.is_beneficiary_of_grant_id?.trim() ?? "";
  const beneficiaryGrantId = normalizedBeneficiaryGrantId.length
    ? normalizedBeneficiaryGrantId
    : null;
  const { grant: beneficiaryGrant } = useXtdhGrantQuery({
    grantId: beneficiaryGrantId,
    enabled: beneficiaryGrantId !== null,
  });
  const identityLabels = useGroupCriteriaIdentityLabels(builder.draft.group);
  const displayedBuilder = getDisplayedBuilder({
    builder,
    disabled,
  });
  const { text: draftSummary, parts: draftSummaryParts } = useMemo(
    () =>
      getInlineGroupDraftSummaryDetails({
        draft: builder.draft,
        identityCount: builder.draft.group.identity_addresses?.length ?? 0,
        beneficiaryGrantCollectionName:
          beneficiaryGrant?.target_collection_name,
        identityLabels,
        locale,
      }),
    [
      beneficiaryGrant?.target_collection_name,
      builder.draft,
      identityLabels,
      locale,
    ]
  );
  const isDraftValid =
    validateGroupPayload(builder.draft).valid &&
    !hasRetiredGroupRule(builder.draft);
  const canCreateDraft = isDraftValid && !disabled && !isCreating;
  const ruleCount = getInlineGroupRuleCount(builder.draft);
  const defaultWallet = defaultIncludedIdentity?.wallet ?? "";
  const includedAddresses = builder.draft.group.identity_addresses ?? [];
  const excludedAddresses =
    builder.draft.group.excluded_identity_addresses ?? [];
  const selectedWallet = includedAddresses[0] ?? "";
  const walletsAreComparable =
    defaultWallet.length > 0 &&
    selectedWallet.length > 0 &&
    !/\s/.test(defaultWallet) &&
    !/\s/.test(selectedWallet);
  const containsOnlyDefaultIdentity =
    ruleCount === 0 &&
    includedAddresses.length === 1 &&
    excludedAddresses.length === 0 &&
    walletsAreComparable &&
    areEqualAddresses(selectedWallet, defaultWallet);
  const isIdentityPanel = displayedBuilder.panel === PANEL_IDENTITY;
  const isRulePanel =
    displayedBuilder.panel === PANEL_RULE_LIST ||
    displayedBuilder.panel === PANEL_RULE_EDITOR;
  const isSearchPanel = displayedBuilder.panel === PANEL_SEARCH;
  const hasUnsavedGroup =
    (builder.criteriaReplacementActive ||
      (!!draftSummary && !containsOnlyDefaultIdentity)) &&
    !disabled;
  const canResetDraft = hasUnsavedGroup && !isCreating;
  const currentGroupLabel = selectedGroup?.name ?? defaultLabel;
  const currentGroupNamePending = isChainGroupNamePending(selectedGroup);
  const canReplaceCriteria =
    selectedGroup === null ||
    (selectedGroupIncludedWallets !== undefined &&
      selectedGroupExcludedWallets !== undefined);

  return {
    canCreateDraft,
    canResetDraft,
    canReplaceCriteria,
    currentGroupLabel,
    currentGroupNamePending,
    displayedBuilder,
    draftSummary,
    draftSummaryParts,
    hasUnsavedGroup,
    isCriteriaReplacementActive: builder.criteriaReplacementActive,
    isDraftValid,
    isExpandedPanel: displayedBuilder.panel !== PANEL_ACTIONS,
    isIdentityPanel,
    isRulePanel,
    isSearchPanel,
    showDraftFooter: hasUnsavedGroup && !isSearchPanel,
    unsavedGroupDescription: hasUnsavedGroup
      ? t(locale, "waves.create.groups.notAppliedYet")
      : null,
    unsavedGroupSummary: hasUnsavedGroup ? draftSummary : null,
  };
}
