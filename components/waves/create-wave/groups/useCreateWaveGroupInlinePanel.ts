import type { Dispatch, SetStateAction } from "react";
import { useNetworkGroup } from "@/components/groups/assignment/networkGroupContext";
import { useRef, useState } from "react";
import { useClickAway } from "react-use";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import type { GroupMembersPreviewTarget } from "@/services/api/group-members-api";
import {
  createInlineGroupBuilderStateFromDraft,
  createInlineGroupBuilderStateFromSavedGroup,
  createInitialInlineGroupBuilderState,
  dedupeInlineIdentities,
} from "./createWaveInlineGroupBuilder";
import type {
  CreateWaveInlineGroupBuilderState,
  CreateWaveInlineGroupPanel,
  CreateWaveInlineGroupRuleType,
  CreateWaveInlineGroupWalletSources,
} from "./createWaveInlineGroupBuilder";
import {
  buildIdentityDraftState,
  clearInlineGroupDraft,
  collapseInlineGroupBuilder,
  openInlineGroupPanel,
  openInlineGroupRule,
  PANEL_ACTIONS,
  PANEL_IDENTITY,
  PANEL_RULE_LIST,
  PANEL_SEARCH,
  startCriteriaReplacement,
  toggleInlineGroupRule,
} from "./createWaveInlineGroupPanelState";
import { useCreateWaveGroupInlinePanelViewState } from "./useCreateWaveGroupInlinePanelViewState";

type GroupInlinePanelBaseProps = {
  readonly suggestedName: string;
  readonly defaultLabel: string;
  readonly disabled?: boolean;
  readonly selectedGroup: ApiGroupDetails | null;
  readonly selectedGroupIncludedWallets?: readonly string[] | undefined;
  readonly selectedGroupExcludedWallets?: readonly string[] | undefined;
  readonly allowGroupClear?: boolean;
  readonly collapseOnClickAway?: boolean;
  readonly startMode?: "actions" | "existing" | "criteria";
  readonly membersRoleLabel?: string | undefined;
  readonly selectedGroupCriteriaStatus?: "loading" | "unavailable" | undefined;
  readonly defaultMembersPreviewTarget?: GroupMembersPreviewTarget | undefined;
  readonly defaultIncludedIdentity?: CommunityMemberMinimal | null | undefined;
  readonly onCriteriaReplacementChange?:
    | ((active: boolean) => void)
    | undefined;
  /**
   * Changes the selected group itself, so every wave that uses it follows.
   * Given only for a group the connected identity can change; the editor
   * then offers it next to saving a new group. True once it went through.
   */
  readonly onReplaceGroup?:
    | ((payload: ApiCreateGroup) => Promise<boolean>)
    | undefined;
};

/** Whether saving makes a new group or changes the selected one. */
export type GroupSaveMode = "new" | "replace";

/**
 * A draft's criteria, members and privacy: what a change in place sets.
 * On the 6529 Network a group can't hide, and the backend keeps a group's
 * 6529.io hiding on its new versions, so there hiding alone changes
 * nothing: it is left out.
 */
const formOf = (draft: ApiCreateGroup, networkGroup: boolean): string =>
  JSON.stringify(
    networkGroup ? [draft.group] : [draft.group, draft.is_private]
  );

export type CreateWaveGroupInlinePanelProps = GroupInlinePanelBaseProps & {
  readonly onChange: (
    group: ApiGroupDetails | null
  ) => void | boolean | Promise<void | boolean>;
  readonly onCreateGroup: (
    payload: ApiCreateGroup
  ) => Promise<ApiGroupDetails | null>;
};

export type GroupInlinePanelOptions = GroupInlinePanelBaseProps & {
  readonly initialCriteriaDraft?: CreateWaveInlineGroupBuilderState | undefined;
} & (
    | {
        readonly initialDraft?: never;
        readonly onSaveDraft?: never;
        readonly onChange?:
          | CreateWaveGroupInlinePanelProps["onChange"]
          | undefined;
        readonly onCreateGroup?:
          | CreateWaveGroupInlinePanelProps["onCreateGroup"]
          | undefined;
      }
    | {
        readonly initialDraft?: ApiCreateGroup | undefined;
        readonly onSaveDraft: (payload: ApiCreateGroup) => void;
        readonly onChange?: never;
        readonly onCreateGroup?: never;
      }
  );

function useCreateWaveGroupInlinePanelController({
  allowGroupClear,
  builder,
  canCreateDraft,
  canResetDraft,
  defaultIncludedIdentity,
  onChange,
  onCriteriaReplacementChange,
  onCreateGroup,
  onReplaceGroup,
  onSaveDraft,
  selectedGroup,
  selectedGroupIncludedWallets,
  selectedGroupExcludedWallets,
  setBuilder,
  setIsCreating,
  suggestedName,
}: {
  readonly allowGroupClear: boolean;
  readonly builder: CreateWaveInlineGroupBuilderState;
  readonly canCreateDraft: boolean;
  readonly canResetDraft: boolean;
  readonly defaultIncludedIdentity: CommunityMemberMinimal | null;
  readonly onChange: GroupInlinePanelOptions["onChange"];
  readonly onCriteriaReplacementChange?:
    | ((active: boolean) => void)
    | undefined;
  readonly onCreateGroup: GroupInlinePanelOptions["onCreateGroup"];
  /** Set only while the editor saves by changing the selected group. */
  readonly onReplaceGroup: GroupInlinePanelOptions["onReplaceGroup"];
  readonly onSaveDraft: GroupInlinePanelOptions["onSaveDraft"];
  readonly selectedGroup: ApiGroupDetails | null;
  readonly selectedGroupIncludedWallets: readonly string[] | undefined;
  readonly selectedGroupExcludedWallets: readonly string[] | undefined;
  readonly setBuilder: Dispatch<
    SetStateAction<CreateWaveInlineGroupBuilderState>
  >;
  readonly setIsCreating: Dispatch<SetStateAction<boolean>>;
  readonly suggestedName: string;
}) {
  const locale = useBrowserLocale();
  const resetBuilder = () => {
    setBuilder(
      createInitialInlineGroupBuilderState(
        defaultIncludedIdentity ? [defaultIncludedIdentity] : []
      )
    );
    onCriteriaReplacementChange?.(false);
  };

  const collapseBuilderPanel = () => {
    setBuilder(collapseInlineGroupBuilder);
  };

  const setDraft = (draft: ApiCreateGroup) => {
    setBuilder((current) => ({
      ...current,
      draft,
    }));
  };

  const withoutIdentity = (
    identities: readonly CommunityMemberMinimal[],
    wallet: string
  ): CommunityMemberMinimal[] => {
    const normalizedWallet = wallet.trim().toLowerCase();
    return identities.filter(
      (identity) => identity.wallet.trim().toLowerCase() !== normalizedWallet
    );
  };

  const withoutWalletsFromSources = (
    sources: CreateWaveInlineGroupWalletSources,
    walletKeys: ReadonlySet<string>
  ): CreateWaveInlineGroupWalletSources => {
    const filterWallets = (
      wallets: readonly string[] | null
    ): readonly string[] | null => {
      if (wallets === null) {
        return null;
      }
      return wallets.filter(
        (wallet) => !walletKeys.has(wallet.trim().toLowerCase())
      );
    };

    return {
      ...sources,
      emmaWallets: filterWallets(sources.emmaWallets),
      uploadedWallets: filterWallets(sources.uploadedWallets),
    };
  };

  const withoutWalletsFromIdentities = (
    identities: readonly CommunityMemberMinimal[],
    walletKeys: ReadonlySet<string>
  ): CommunityMemberMinimal[] =>
    identities.filter(
      (identity) => !walletKeys.has(identity.wallet.trim().toLowerCase())
    );

  const getWalletKeys = (wallets: readonly string[]): ReadonlySet<string> =>
    new Set(wallets.map((wallet) => wallet.trim().toLowerCase()));

  const addIdentity = (identity: CommunityMemberMinimal) => {
    setBuilder((current) => {
      const identities = dedupeInlineIdentities([
        ...current.identities,
        identity,
      ]);
      const excludedIdentities = withoutIdentity(
        current.excludedIdentities,
        identity.wallet
      );
      const walletKeys = getWalletKeys([identity.wallet]);
      const excludedWalletSources = withoutWalletsFromSources(
        current.excludedWalletSources,
        walletKeys
      );

      return buildIdentityDraftState({
        current,
        identities,
        excludedIdentities,
        excludedWalletSources,
      });
    });
  };

  const removeIdentity = (wallet: string) => {
    setBuilder((current) => {
      const identities = withoutIdentity(current.identities, wallet);
      const includedWalletSources = withoutWalletsFromSources(
        current.includedWalletSources,
        getWalletKeys([wallet])
      );

      return buildIdentityDraftState({
        current,
        identities,
        excludedIdentities: current.excludedIdentities,
        includedWalletSources,
      });
    });
  };

  const addExcludedIdentity = (identity: CommunityMemberMinimal) => {
    setBuilder((current) => {
      const identities = withoutIdentity(current.identities, identity.wallet);
      const excludedIdentities = dedupeInlineIdentities([
        ...current.excludedIdentities,
        identity,
      ]);
      const walletKeys = getWalletKeys([identity.wallet]);
      const includedWalletSources = withoutWalletsFromSources(
        current.includedWalletSources,
        walletKeys
      );

      return buildIdentityDraftState({
        current,
        identities,
        excludedIdentities,
        includedWalletSources,
      });
    });
  };

  const removeExcludedIdentity = (wallet: string) => {
    setBuilder((current) => {
      const excludedIdentities = withoutIdentity(
        current.excludedIdentities,
        wallet
      );
      const excludedWalletSources = withoutWalletsFromSources(
        current.excludedWalletSources,
        getWalletKeys([wallet])
      );

      return buildIdentityDraftState({
        current,
        identities: current.identities,
        excludedIdentities,
        excludedWalletSources,
      });
    });
  };

  const updateWalletSources = ({
    direction,
    update,
  }: {
    readonly direction: "included" | "excluded";
    readonly update: Partial<CreateWaveInlineGroupWalletSources>;
  }) => {
    setBuilder((current) => {
      const currentSources =
        direction === "included"
          ? current.includedWalletSources
          : current.excludedWalletSources;
      const nextSources = { ...currentSources, ...update };
      const newlyAddedWallets = [
        ...("emmaWallets" in update ? (update.emmaWallets ?? []) : []),
        ...("uploadedWallets" in update ? (update.uploadedWallets ?? []) : []),
      ];
      // A source replacement only moves wallets present in the new source. Wallets
      // removed with the old source stay removed from the opposite side by design.
      const walletKeys = getWalletKeys(newlyAddedWallets);

      if (direction === "included") {
        return buildIdentityDraftState({
          current,
          identities: current.identities,
          excludedIdentities: withoutWalletsFromIdentities(
            current.excludedIdentities,
            walletKeys
          ),
          includedWalletSources: nextSources,
          excludedWalletSources: withoutWalletsFromSources(
            current.excludedWalletSources,
            walletKeys
          ),
        });
      }

      return buildIdentityDraftState({
        current,
        identities: withoutWalletsFromIdentities(
          current.identities,
          walletKeys
        ),
        excludedIdentities: current.excludedIdentities,
        includedWalletSources: withoutWalletsFromSources(
          current.includedWalletSources,
          walletKeys
        ),
        excludedWalletSources: nextSources,
      });
    });
  };

  const updateIncludedWalletSources = (
    update: Partial<CreateWaveInlineGroupWalletSources>
  ) => updateWalletSources({ direction: "included", update });

  const updateExcludedWalletSources = (
    update: Partial<CreateWaveInlineGroupWalletSources>
  ) => updateWalletSources({ direction: "excluded", update });

  const openPanel = (panel: CreateWaveInlineGroupPanel) => {
    setBuilder((current) => openInlineGroupPanel({ current, panel }));
  };

  const onReplaceCriteria = () => {
    if (builder.criteriaReplacementActive) {
      if (builder.panel === PANEL_ACTIONS || builder.panel === PANEL_SEARCH) {
        setBuilder((current) =>
          openInlineGroupPanel({ current, panel: PANEL_IDENTITY })
        );
      }
      return;
    }

    if (selectedGroup) {
      if (
        selectedGroupIncludedWallets === undefined ||
        selectedGroupExcludedWallets === undefined
      ) {
        return;
      }
      setBuilder(
        createInlineGroupBuilderStateFromSavedGroup({
          group: selectedGroup,
          includedWallets: selectedGroupIncludedWallets,
          excludedWallets: selectedGroupExcludedWallets,
        })
      );
      onCriteriaReplacementChange?.(true);
      return;
    }

    setBuilder(startCriteriaReplacement);
    onCriteriaReplacementChange?.(true);
  };

  const returnToCriteria = () => {
    setBuilder((current) =>
      openInlineGroupPanel({ current, panel: PANEL_RULE_LIST })
    );
  };

  const togglePanel = (
    panel: CreateWaveInlineGroupPanel,
    isActive: boolean
  ) => {
    if (isActive) {
      collapseBuilderPanel();
      return;
    }

    openPanel(panel);
  };

  const openRule = (rule: CreateWaveInlineGroupRuleType) => {
    setBuilder((current) => openInlineGroupRule({ current, rule }));
  };

  const toggleRule = (rule: CreateWaveInlineGroupRuleType) => {
    setBuilder((current) => toggleInlineGroupRule({ current, rule }));
  };

  const createAndUse = async () => {
    if (!canCreateDraft) {
      return;
    }

    const nextPayload: ApiCreateGroup = {
      ...builder.draft,
      name:
        suggestedName.trim() ||
        t(locale, "waves.create.groups.defaultGroupName"),
    };
    if (onSaveDraft) {
      onSaveDraft(nextPayload);
      return;
    }
    if (onReplaceGroup) {
      setIsCreating(true);
      try {
        if (await onReplaceGroup(nextPayload)) {
          resetBuilder();
        }
      } finally {
        setIsCreating(false);
      }
      return;
    }
    if (!onCreateGroup || !onChange) return;

    setIsCreating(true);
    try {
      const createdGroup = await onCreateGroup(nextPayload);
      if (!createdGroup) {
        return;
      }

      const changed = await onChange(createdGroup);
      if (changed !== false) {
        resetBuilder();
      }
    } finally {
      setIsCreating(false);
    }
  };

  const onCreateAndUse = () => {
    void createAndUse();
  };

  const onClearAll = () => {
    if (!canResetDraft) {
      return;
    }

    setBuilder(clearInlineGroupDraft(defaultIncludedIdentity));
    onCriteriaReplacementChange?.(false);
  };

  const selectExistingGroup = async (group: ApiGroupDetails | null) => {
    if (!onChange || (!group && !allowGroupClear)) {
      return;
    }

    const changed = await onChange(group);
    if (group && changed !== false) {
      resetBuilder();
    }
  };

  const onExistingGroupSelect = (group: ApiGroupDetails | null) => {
    void selectExistingGroup(group);
  };

  return {
    addExcludedIdentity,
    addIdentity,
    collapseBuilderPanel,
    onCancelPanel: collapseBuilderPanel,
    onClearAll,
    onCreateAndUse,
    onExistingGroupSelect,
    onReplaceCriteria,
    openRule,
    removeIdentity,
    removeExcludedIdentity,
    returnToCriteria,
    setDraft,
    togglePanel,
    toggleRule,
    updateExcludedWalletSources,
    updateIncludedWalletSources,
  };
}

export function useCreateWaveGroupInlinePanel({
  suggestedName,
  defaultLabel,
  disabled = false,
  selectedGroup,
  selectedGroupIncludedWallets,
  selectedGroupExcludedWallets,
  allowGroupClear = true,
  collapseOnClickAway = true,
  startMode = "actions",
  defaultIncludedIdentity = null,
  initialCriteriaDraft,
  initialDraft,
  onChange,
  onCriteriaReplacementChange,
  onCreateGroup,
  onReplaceGroup,
  onSaveDraft,
}: GroupInlinePanelOptions) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [saveMode, setSaveMode] = useState<GroupSaveMode>("new");
  const [builder, setBuilder] = useState<CreateWaveInlineGroupBuilderState>(
    () => {
      if (initialCriteriaDraft) {
        return {
          ...initialCriteriaDraft,
          panel: PANEL_IDENTITY,
          activeRule: null,
        };
      }
      if (initialDraft) {
        return createInlineGroupBuilderStateFromDraft(initialDraft);
      }
      if (
        startMode === "criteria" &&
        selectedGroup &&
        selectedGroupIncludedWallets !== undefined &&
        selectedGroupExcludedWallets !== undefined
      ) {
        return createInlineGroupBuilderStateFromSavedGroup({
          group: selectedGroup,
          includedWallets: selectedGroupIncludedWallets,
          excludedWallets: selectedGroupExcludedWallets,
        });
      }

      const initial = createInitialInlineGroupBuilderState(
        defaultIncludedIdentity ? [defaultIncludedIdentity] : []
      );
      if (startMode === "criteria") {
        return {
          ...initial,
          panel: PANEL_IDENTITY,
          criteriaReplacementActive: true,
        };
      }

      return {
        ...initial,
        panel: startMode === "existing" ? PANEL_SEARCH : PANEL_ACTIONS,
      };
    }
  );
  // Changing the group in place to the form it opened with would store
  // and sign a change that changes nothing, and on the 6529 Network pay
  // its fee: saving stays off until something differs.
  const networkGroup = useNetworkGroup();
  const [openedForm] = useState(() => formOf(builder.draft, networkGroup));
  const replaceUnchanged =
    saveMode === "replace" &&
    onReplaceGroup !== undefined &&
    formOf(builder.draft, networkGroup) === openedForm;
  const {
    canCreateDraft,
    canReplaceCriteria,
    canResetDraft,
    currentGroupLabel,
    currentGroupNamePending,
    displayedBuilder,
    draftSummary,
    draftSummaryParts,
    hasUnsavedGroup,
    isCriteriaReplacementActive,
    isDraftValid,
    isExpandedPanel,
    isIdentityPanel,
    isRulePanel,
    isSearchPanel,
    showDraftFooter,
    unsavedGroupDescription,
    unsavedGroupSummary,
  } = useCreateWaveGroupInlinePanelViewState({
    builder,
    defaultLabel,
    disabled,
    defaultIncludedIdentity,
    isCreating,
    selectedGroup,
    selectedGroupIncludedWallets,
    selectedGroupExcludedWallets,
  });
  const {
    addExcludedIdentity,
    addIdentity,
    collapseBuilderPanel,
    onCancelPanel,
    onClearAll,
    onCreateAndUse,
    onExistingGroupSelect,
    onReplaceCriteria,
    openRule,
    removeIdentity,
    removeExcludedIdentity,
    returnToCriteria,
    setDraft,
    togglePanel,
    toggleRule,
    updateExcludedWalletSources,
    updateIncludedWalletSources,
  } = useCreateWaveGroupInlinePanelController({
    allowGroupClear,
    builder,
    canCreateDraft: canCreateDraft && !replaceUnchanged,
    canResetDraft,
    defaultIncludedIdentity,
    onChange,
    onCriteriaReplacementChange,
    onCreateGroup,
    onReplaceGroup: saveMode === "replace" ? onReplaceGroup : undefined,
    onSaveDraft,
    selectedGroup,
    selectedGroupIncludedWallets,
    selectedGroupExcludedWallets,
    setBuilder,
    setIsCreating,
    suggestedName,
  });

  useClickAway(panelRef, () => {
    if (collapseOnClickAway && builder.panel !== PANEL_ACTIONS) {
      collapseBuilderPanel();
    }
  });

  return {
    addExcludedIdentity,
    addIdentity,
    canCreateDraft: canCreateDraft && !replaceUnchanged,
    canReplaceCriteria,
    canReplaceGroup: onReplaceGroup !== undefined,
    canResetDraft,
    currentGroupLabel,
    currentGroupNamePending,
    displayedBuilder,
    draftSummary,
    draftSummaryParts,
    hasUnsavedGroup,
    isCreating,
    isCriteriaReplacementActive,
    isDraftValid,
    isExpandedPanel,
    isIdentityPanel,
    isRulePanel,
    isSearchPanel,
    onCancelPanel,
    onClearAll,
    onCreateAndUse,
    onExistingGroupSelect,
    onReplaceCriteria,
    openRule,
    panelRef,
    removeIdentity,
    removeExcludedIdentity,
    returnToCriteria,
    replaceUnchanged,
    saveMode,
    setDraft,
    setSaveMode,
    showDraftFooter,
    togglePanel,
    toggleRule,
    updateExcludedWalletSources,
    updateIncludedWalletSources,
    unsavedGroupDescription,
    unsavedGroupSummary,
  };
}
