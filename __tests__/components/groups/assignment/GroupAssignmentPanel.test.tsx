import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { ApiGroupFull } from "@/generated/models/ApiGroupFull";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import GroupAssignmentPanel from "@/components/groups/assignment/GroupAssignmentPanel";
import { NetworkGroupContext } from "@/components/groups/assignment/networkGroupContext";
import type GroupMembersPreviewDialog from "@/components/groups/members/GroupMembersPreviewDialog";
import type GroupMembersPreviewTrigger from "@/components/groups/members/GroupMembersPreviewTrigger";
import type { GroupMembersPreviewTarget } from "@/services/api/group-members-api";
import { groupDefinitionOf } from "@/lib/chain-waves/groupDefinition";

type PreviewTriggerProps = React.ComponentProps<
  typeof GroupMembersPreviewTrigger
>;
type PreviewDialogProps = React.ComponentProps<
  typeof GroupMembersPreviewDialog
>;

let mockPreviewTriggerProps: PreviewTriggerProps | null = null;
let mockPreviewDialogProps: PreviewDialogProps | null = null;

jest.mock("@/components/groups/members/GroupMembersPreviewTrigger", () => ({
  __esModule: true,
  default: (props: PreviewTriggerProps) => {
    mockPreviewTriggerProps = props;
    return (
      <button type="button" onClick={props.onOpen}>
        View members
      </button>
    );
  },
}));

jest.mock("@/components/groups/members/GroupMembersPreviewDialog", () => ({
  __esModule: true,
  default: (props: PreviewDialogProps) => {
    mockPreviewDialogProps = props;
    return (
      <div data-testid="members-preview-dialog">
        {props.target.kind}:
        {props.target.kind === "draft" ? props.target.summary : ""}
      </div>
    );
  },
}));

jest.mock(
  "@/components/waves/create-wave/groups/CreateWaveGroupSearchField",
  () =>
    function MockCreateWaveGroupSearchField(props: any) {
      return (
        <div
          data-testid="group-search"
          data-allow-clear={String(props.allowClear)}
          data-results-layout={props.resultsLayout}
        >
          <div>{props.selectedGroup?.name ?? "No group selected"}</div>
          <button
            type="button"
            onClick={() =>
              props.onSelect({
                id: "group-selected",
                name: "Selected Group",
                created_by: { handle: "builder" },
              })
            }
          >
            select group
          </button>
          <button type="button" onClick={() => props.onSelect(null)}>
            clear group
          </button>
        </div>
      );
    }
);

jest.mock(
  "@/components/waves/create-wave/groups/CreateWaveInlineGroupIdentities",
  () =>
    function MockCreateWaveInlineGroupIdentities(props: {
      readonly resultsLayout?: string;
      readonly onIncludedIdentitySelect: (identity: {
        readonly profile_id: string;
        readonly handle: string;
        readonly normalised_handle: string;
        readonly primary_wallet: string;
        readonly display: string;
        readonly tdh: number;
        readonly level: number;
        readonly cic_rating: number;
        readonly wallet: string;
        readonly pfp: string | null;
      }) => void;
    }) {
      return (
        <div
          data-testid="identity-builder"
          data-results-layout={props.resultsLayout}
        >
          <button
            type="button"
            onClick={() =>
              props.onIncludedIdentitySelect({
                profile_id: "profile-1",
                handle: "alpha",
                normalised_handle: "alpha",
                primary_wallet: "0xABC",
                display: "Alpha",
                tdh: 0,
                level: 0,
                cic_rating: 0,
                wallet: "0xABC",
                pfp: null,
              })
            }
          >
            add identity
          </button>
        </div>
      );
    }
);

jest.mock(
  "@/components/waves/create-wave/groups/CreateWaveInlineGroupRuleEditor",
  () =>
    function MockCreateWaveInlineGroupRuleEditor(props: {
      readonly draft: ApiCreateGroup;
      readonly onDraftChange: (draft: ApiCreateGroup) => void;
    }) {
      return (
        <div data-testid="rule-editor">
          <button
            type="button"
            onClick={() =>
              props.onDraftChange({
                ...props.draft,
                group: {
                  ...props.draft.group,
                  rep: {
                    ...props.draft.group.rep,
                    min: 5,
                  },
                },
              })
            }
          >
            set rep min
          </button>
          <button
            type="button"
            onClick={() =>
              props.onDraftChange({
                ...props.draft,
                group: {
                  ...props.draft.group,
                  rep: {
                    ...props.draft.group.rep,
                    min: (props.draft.group.rep.min ?? 0) + 1,
                  },
                },
              })
            }
          >
            raise rep min
          </button>
          {/* What a person does with the real controls: remove the level
              limit, then press Count TDH alone. */}
          <button
            type="button"
            onClick={() =>
              props.onDraftChange({
                ...props.draft,
                group: {
                  ...props.draft.group,
                  level: { min: null, max: null },
                  tdh: {
                    ...props.draft.group.tdh,
                    inclusion_strategy:
                      "TDH" as ApiCreateGroup["group"]["tdh"]["inclusion_strategy"],
                  },
                },
              })
            }
          >
            fit the 6529 Network
          </button>
        </div>
      );
    }
);

const createdGroup: ApiGroupFull = {
  id: "group-created",
  name: "Created Group",
  created_by: { handle: "builder" },
} as ApiGroupFull;

const defaultIncludedIdentity: CommunityMemberMinimal = {
  profile_id: "profile-me",
  handle: "me",
  normalised_handle: "me",
  primary_wallet: "0xME",
  display: "Me",
  tdh: 42,
  level: 3,
  cic_rating: 5,
  wallet: "0xME",
  pfp: null,
};

function renderDialogPanel({
  onChange = jest.fn(),
  onCreateGroup = jest.fn().mockResolvedValue(createdGroup),
  selectedGroup = null,
  selectedGroupIncludedWallets,
  selectedGroupExcludedWallets,
  startMode = "existing",
  allowGroupClear = true,
  membersRoleLabel,
  defaultMembersPreviewTarget,
  includedIdentity = null,
  showChooseGroup = true,
  showPrivacyControl = true,
  onReplaceGroup,
  networkGroup = false,
}: {
  readonly onChange?: jest.Mock;
  readonly onCreateGroup?: jest.Mock;
  readonly onReplaceGroup?: jest.Mock | undefined;
  readonly networkGroup?: boolean;
  readonly selectedGroup?: ApiGroupFull | null;
  readonly selectedGroupIncludedWallets?: readonly string[] | undefined;
  readonly selectedGroupExcludedWallets?: readonly string[] | undefined;
  readonly startMode?: "actions" | "existing" | "criteria" | undefined;
  readonly allowGroupClear?: boolean;
  readonly membersRoleLabel?: string | undefined;
  readonly defaultMembersPreviewTarget?: GroupMembersPreviewTarget | undefined;
  readonly includedIdentity?: CommunityMemberMinimal | null;
  readonly showChooseGroup?: boolean;
  readonly showPrivacyControl?: boolean;
} = {}) {
  const initialSelectedGroup = selectedGroup;

  function ControlledPanel() {
    const [currentGroup, setCurrentGroup] =
      React.useState<ApiGroupDetails | null>(() => initialSelectedGroup);

    return (
      <GroupAssignmentPanel
        suggestedName="My Wave Visibility"
        defaultLabel="Public"
        selectedGroup={currentGroup}
        selectedGroupIncludedWallets={selectedGroupIncludedWallets}
        selectedGroupExcludedWallets={selectedGroupExcludedWallets}
        allowGroupClear={allowGroupClear}
        startMode={startMode}
        collapseOnClickAway={false}
        membersRoleLabel={membersRoleLabel}
        defaultMembersPreviewTarget={defaultMembersPreviewTarget}
        defaultIncludedIdentity={includedIdentity}
        showChooseGroup={showChooseGroup}
        showPrivacyControl={showPrivacyControl}
        onChange={(group) => {
          setCurrentGroup(group);
          onChange(group);
        }}
        onCreateGroup={onCreateGroup}
        onReplaceGroup={onReplaceGroup}
      />
    );
  }

  return render(
    <NetworkGroupContext.Provider value={networkGroup}>
      <ControlledPanel />
    </NetworkGroupContext.Provider>
  );
}

const savedGroup = {
  id: "group-1",
  name: "Existing Group",
  is_private: false,
  created_by: { handle: "me" },
  group: {
    tdh: { min: null, max: null, inclusion_strategy: "TDH" },
    rep: {
      min: 5,
      max: null,
      direction: "RECEIVED",
      user_identity: null,
      category: null,
    },
    cic: {
      min: null,
      max: null,
      direction: "RECEIVED",
      user_identity: null,
    },
    level: { min: null, max: null },
    owns_nfts: [],
    identity_group_id: null,
    identity_group_identities_count: 0,
    excluded_identity_group_id: null,
    excluded_identity_group_identities_count: 0,
    is_beneficiary_of_grant_id: null,
    is_beneficiary_of_grant_match_mode: "ANY_TOKEN",
    is_beneficiary_of_grant: null,
  },
} as unknown as ApiGroupFull;

const CHANGE_IN_PLACE = /Change this group everywhere it's used/;
const SAVE_AS_NEW = /Save as a new group/;
const UNCHANGED = "Change the criteria or members to save the group here.";
const CANT_HOLD =
  "A group on the 6529 Network can't hold this yet. Remove it to save the group.";
const NETWORK_HIDDEN =
  "A group on the 6529 Network shows its criteria and members. Turn off hiding to save the group.";
const HIDE = { name: "Hide criteria and members" };

describe("GroupAssignmentPanel for a group on the 6529 Network", () => {
  it("offers only the criteria a group there can hold, and no privacy control", () => {
    const { container } = renderDialogPanel({
      startMode: "criteria",
      networkGroup: true,
    });

    const criteria = Array.from(
      container.querySelectorAll("[data-criterion]"),
      (element) => element.getAttribute("data-criterion")
    );
    expect(criteria).toEqual(["identities", "tdh", "cic", "rep"]);
    expect(
      screen.queryByRole("switch", { name: "Hide criteria and members" })
    ).not.toBeInTheDocument();
  });

  it("shows what a group from 6529.io set that it can't hold, and saves once that is fixed", async () => {
    const user = userEvent.setup();
    const onCreateGroup = jest.fn().mockResolvedValue(createdGroup);
    const fromSite = {
      ...savedGroup,
      group: {
        ...savedGroup.group,
        tdh: {
          min: 1000,
          max: null,
          inclusion_strategy: ApiGroupTdhInclusionStrategy.Both,
        },
        level: { min: 5, max: null },
      },
    } as ApiGroupFull;
    const { container } = renderDialogPanel({
      selectedGroup: fromSite,
      selectedGroupIncludedWallets: [],
      selectedGroupExcludedWallets: [],
      startMode: "criteria",
      networkGroup: true,
      onCreateGroup,
    });

    const criteria = () =>
      Array.from(container.querySelectorAll("[data-criterion]"), (element) =>
        element.getAttribute("data-criterion")
      );
    expect(criteria()).toEqual(["identities", "level", "tdh", "cic", "rep"]);

    await user.click(container.querySelector('[data-criterion="level"]')!);
    expect(screen.getByText(CANT_HOLD)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "fit the 6529 Network" })
    );
    expect(screen.queryByText(CANT_HOLD)).not.toBeInTheDocument();
    expect(criteria()).toEqual(["identities", "tdh", "cic", "rep"]);

    await user.click(
      screen.getByRole("button", { name: "Create and use new group" })
    );
    await waitFor(() => expect(onCreateGroup).toHaveBeenCalledTimes(1));
    const [[payload]] = onCreateGroup.mock.calls as [[ApiCreateGroup]];
    expect(() =>
      groupDefinitionOf(payload.group, {
        isPrivate: payload.is_private,
        rater: null,
        defHash: null,
      })
    ).not.toThrow();
  });

  it("shows the hiding switch while a group from 6529.io hides, and saves once it is off", async () => {
    const user = userEvent.setup();
    const onCreateGroup = jest.fn().mockResolvedValue(createdGroup);
    renderDialogPanel({
      selectedGroup: { ...savedGroup, is_private: true } as ApiGroupFull,
      selectedGroupIncludedWallets: [],
      selectedGroupExcludedWallets: [],
      startMode: "criteria",
      networkGroup: true,
      onCreateGroup,
    });

    // Shown as it is, with the reason: the page never turns it off itself.
    const hide = screen.getByRole("switch", HIDE);
    expect(hide).toBeChecked();
    expect(screen.getByText(NETWORK_HIDDEN)).toBeInTheDocument();

    await user.click(hide);
    expect(screen.queryByRole("switch", HIDE)).not.toBeInTheDocument();
    expect(screen.queryByText(NETWORK_HIDDEN)).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Create and use new group" })
    );
    await waitFor(() => expect(onCreateGroup).toHaveBeenCalledTimes(1));
    const [[payload]] = onCreateGroup.mock.calls as [[ApiCreateGroup]];
    expect(payload.is_private).toBe(false);
    expect(() =>
      groupDefinitionOf(payload.group, {
        isPrivate: payload.is_private,
        rater: null,
        defHash: null,
      })
    ).not.toThrow();
  });

  it("offers every criterion and the privacy control elsewhere", () => {
    const { container } = renderDialogPanel({ startMode: "criteria" });

    const criteria = Array.from(
      container.querySelectorAll("[data-criterion]"),
      (element) => element.getAttribute("data-criterion")
    );
    expect(criteria).toEqual([
      "identities",
      "level",
      "tdh",
      "cic",
      "rep",
      "nfts",
      "collections",
      "xtdh-grant",
    ]);
    expect(
      screen.getByRole("switch", { name: "Hide criteria and members" })
    ).toBeInTheDocument();
  });
});

describe("GroupAssignmentPanel changing a group in place", () => {
  const renderSaved = (onReplaceGroup?: jest.Mock) => {
    const onChange = jest.fn();
    const onCreateGroup = jest.fn().mockResolvedValue(createdGroup);
    renderDialogPanel({
      selectedGroup: savedGroup,
      selectedGroupIncludedWallets: [],
      selectedGroupExcludedWallets: [],
      startMode: "criteria",
      onChange,
      onCreateGroup,
      onReplaceGroup,
    });
    return { onChange, onCreateGroup };
  };

  it("doesn't offer the choice when the group can't be changed in place", () => {
    renderSaved();

    expect(
      screen.queryByRole("radio", { name: CHANGE_IN_PLACE })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("radio", { name: SAVE_AS_NEW })
    ).not.toBeInTheDocument();
  });

  it("saves a new group unless the person picks the change in place", async () => {
    const user = userEvent.setup();
    const onReplaceGroup = jest.fn().mockResolvedValue(true);
    const { onChange, onCreateGroup } = renderSaved(onReplaceGroup);

    expect(screen.getByRole("radio", { name: SAVE_AS_NEW })).toBeChecked();
    expect(
      screen.getByRole("radio", { name: CHANGE_IN_PLACE })
    ).not.toBeChecked();
    expect(
      screen.getByText(
        "Every wave that uses this group follows the change, including waves other people run."
      )
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Create and use new group" })
    );

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(createdGroup));
    expect(onCreateGroup).toHaveBeenCalled();
    expect(onReplaceGroup).not.toHaveBeenCalled();
  });

  /** Raises the saved group's REP limit from 5 to 6: a change to save. */
  const changeRep = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(document.querySelector('[data-criterion="rep"]')!);
    await user.click(screen.getByRole("button", { name: "raise rep min" }));
  };

  it("changes the group itself, and makes no new group, when picked", async () => {
    const user = userEvent.setup();
    const onReplaceGroup = jest.fn().mockResolvedValue(true);
    const { onChange, onCreateGroup } = renderSaved(onReplaceGroup);

    await user.click(screen.getByRole("radio", { name: CHANGE_IN_PLACE }));
    await changeRep(user);
    await user.click(
      screen.getByRole("button", { name: "Create and use new group" })
    );

    await waitFor(() =>
      expect(onReplaceGroup).toHaveBeenCalledWith(
        expect.objectContaining({
          group: expect.objectContaining({
            rep: expect.objectContaining({ min: 6 }),
          }),
        })
      )
    );
    expect(onCreateGroup).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("doesn't change the group to what it already is", async () => {
    const user = userEvent.setup();
    const onReplaceGroup = jest.fn().mockResolvedValue(true);
    renderSaved(onReplaceGroup);

    await user.click(screen.getByRole("radio", { name: CHANGE_IN_PLACE }));

    expect(screen.getByText(UNCHANGED)).toBeInTheDocument();
    const save = screen.getByRole("button", {
      name: "Create and use new group",
    });
    expect(save).toBeDisabled();
    await user.click(save);
    expect(onReplaceGroup).not.toHaveBeenCalled();

    await changeRep(user);
    expect(screen.queryByText(UNCHANGED)).not.toBeInTheDocument();
    expect(save).toBeEnabled();
  });

  /** A hidden group from 6529.io, opened to change in place. */
  const renderHiddenSaved = (networkGroup: boolean) => {
    const onReplaceGroup = jest.fn().mockResolvedValue(true);
    renderDialogPanel({
      selectedGroup: { ...savedGroup, is_private: true } as ApiGroupFull,
      selectedGroupIncludedWallets: [],
      selectedGroupExcludedWallets: [],
      startMode: "criteria",
      networkGroup,
      onCreateGroup: jest.fn().mockResolvedValue(createdGroup),
      onReplaceGroup,
    });
    return onReplaceGroup;
  };

  it("on the 6529 Network, keeps saving off when only hiding changes", async () => {
    const user = userEvent.setup();
    const onReplaceGroup = renderHiddenSaved(true);

    await user.click(screen.getByRole("radio", { name: CHANGE_IN_PLACE }));
    await user.click(screen.getByRole("switch", HIDE));

    // A group there can't hide, and 6529.io keeps its hiding: turning it
    // off alone would sign nothing and reopen hidden.
    expect(screen.getByText(UNCHANGED)).toBeInTheDocument();
    const save = screen.getByRole("button", {
      name: "Create and use new group",
    });
    expect(save).toBeDisabled();
    await user.click(save);
    expect(onReplaceGroup).not.toHaveBeenCalled();

    await changeRep(user);
    expect(save).toBeEnabled();
  });

  it("on 6529.io, saves a change that only turns hiding off", async () => {
    const user = userEvent.setup();
    renderHiddenSaved(false);

    await user.click(screen.getByRole("radio", { name: CHANGE_IN_PLACE }));
    await user.click(screen.getByRole("switch", HIDE));

    expect(screen.queryByText(UNCHANGED)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create and use new group" })
    ).toBeEnabled();
  });

  it("keeps the draft when the change doesn't go through", async () => {
    const user = userEvent.setup();
    const onReplaceGroup = jest.fn().mockResolvedValue(false);
    renderSaved(onReplaceGroup);

    await user.click(screen.getByRole("radio", { name: CHANGE_IN_PLACE }));
    await changeRep(user);
    await user.click(
      screen.getByRole("button", { name: "Create and use new group" })
    );

    await waitFor(() => expect(onReplaceGroup).toHaveBeenCalled());
    expect(screen.getByRole("radio", { name: CHANGE_IN_PLACE })).toBeChecked();
    expect(screen.getAllByText(/REP at least 6/i).length).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: "Create and use new group" })
    ).toBeEnabled();
  });
});

describe("GroupAssignmentPanel shared layout", () => {
  beforeEach(() => {
    mockPreviewTriggerProps = null;
    mockPreviewDialogProps = null;
  });

  it("starts on existing group search", () => {
    renderDialogPanel();

    expect(screen.getByText("Public")).toBeInTheDocument();
    expect(screen.queryByText("Current group")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Choose group" })
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("group-search")).toBeInTheDocument();
    expect(screen.getByTestId("group-search")).toHaveAttribute(
      "data-results-layout",
      "popover"
    );
    expect(
      screen.getByRole("button", { name: "Edit criteria" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("can hide Network-only controls without adopting wave editor actions", () => {
    renderDialogPanel({
      startMode: "criteria",
      showChooseGroup: false,
      showPrivacyControl: false,
    });

    expect(
      screen.getByRole("button", { name: "Edit criteria" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Choose group" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "Hide criteria and members" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create and use new group" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel" })
    ).not.toBeInTheDocument();
  });

  it("includes the editor by default when starting criteria from Public", async () => {
    const user = userEvent.setup();
    const onCreateGroup = jest.fn().mockResolvedValue(createdGroup);
    renderDialogPanel({
      startMode: "criteria",
      includedIdentity: defaultIncludedIdentity,
      onCreateGroup,
    });

    await user.click(
      screen.getByRole("button", { name: "Create and use new group" })
    );

    await waitFor(() => {
      expect(onCreateGroup).toHaveBeenCalledWith(
        expect.objectContaining({
          group: expect.objectContaining({
            identity_addresses: ["0xme"],
          }),
        })
      );
    });
  });

  it("does not show the before-editing title outside edit mode", () => {
    renderDialogPanel({
      selectedGroup: {
        id: "group-1",
        name: "Existing Group",
      } as ApiGroupFull,
    });

    expect(screen.queryByText("Before editing")).not.toBeInTheDocument();
    expect(screen.getAllByText("Existing Group").length).toBeGreaterThan(0);
  });

  it("starts with saved criteria and identities prefilled for access editing", async () => {
    const user = userEvent.setup();
    const onCreateGroup = jest.fn().mockResolvedValue(createdGroup);
    const onChange = jest.fn();
    const selectedGroup = {
      id: "group-1",
      name: "Existing Group",
      is_private: true,
      group: {
        tdh: { min: null, max: null, inclusion_strategy: "BOTH" },
        rep: {
          min: 5,
          max: null,
          direction: "RECEIVED",
          user_identity: null,
          category: null,
        },
        cic: {
          min: null,
          max: null,
          direction: "RECEIVED",
          user_identity: null,
        },
        level: { min: null, max: null },
        owns_nfts: [],
        identity_group_id: "included-group",
        identity_group_identities_count: 1,
        excluded_identity_group_id: "excluded-group",
        excluded_identity_group_identities_count: 1,
        is_beneficiary_of_grant_id: null,
        is_beneficiary_of_grant_match_mode: "ANY_TOKEN",
        is_beneficiary_of_grant: null,
      },
    } as unknown as ApiGroupFull;
    renderDialogPanel({
      selectedGroup,
      selectedGroupIncludedWallets: ["0xAAA"],
      selectedGroupExcludedWallets: ["0xBBB"],
      includedIdentity: defaultIncludedIdentity,
      startMode: "criteria",
      onCreateGroup,
      onChange,
    });

    expect(
      screen.getByRole("button", { name: "Edit criteria" })
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("switch", { name: "Hide criteria and members" })
    ).toBeChecked();
    expect(screen.getAllByText(/REP at least 5/i).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/1 explicitly included user/i).length
    ).toBeGreaterThan(0);

    await user.click(
      screen.getByRole("button", { name: "Create and use new group" })
    );
    await waitFor(() => {
      expect(onCreateGroup).toHaveBeenCalledWith(
        expect.objectContaining({
          is_private: true,
          group: expect.objectContaining({
            identity_addresses: ["0xaaa"],
            excluded_identity_addresses: ["0xbbb"],
            rep: expect.objectContaining({ min: 5 }),
          }),
        })
      );
    });
    expect(onChange).toHaveBeenCalledWith(createdGroup);
  });

  it("switches to new group actions", async () => {
    const user = userEvent.setup();
    renderDialogPanel();

    await user.click(screen.getByRole("button", { name: "Edit criteria" }));

    expect(
      screen.getByRole("button", { name: "Identities" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rep" })).toBeInTheDocument();
    expect(screen.queryByTestId("group-search")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Choose group" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: "Hide criteria and members" })
    ).not.toBeChecked();

    const privacyInfo = screen.getByRole("button", {
      name: "About criteria and member visibility",
    });
    await user.hover(privacyInfo);
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "The criteria and member list are visible to members of this group, but hidden from everyone else."
    );
  });

  it("returns to an unsaved criteria draft after opening group search", async () => {
    const user = userEvent.setup();
    renderDialogPanel({ startMode: "criteria" });

    await user.click(screen.getByRole("button", { name: "Choose group" }));
    expect(screen.getByTestId("group-search")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit criteria" }));

    expect(screen.queryByTestId("group-search")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Identities" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Choose group" })
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("uses the same identity editor as wave creation", async () => {
    const user = userEvent.setup();
    renderDialogPanel();

    await user.click(screen.getByRole("button", { name: "Edit criteria" }));

    expect(screen.getByTestId("identity-builder")).not.toHaveAttribute(
      "data-results-layout"
    );
    expect(screen.getByRole("button", { name: "Rep" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel" })
    ).not.toBeInTheDocument();
  });

  it("switches from identity editing to rule selection without losing the draft", async () => {
    const user = userEvent.setup();
    renderDialogPanel();

    await user.click(screen.getByRole("button", { name: "Edit criteria" }));
    await user.click(screen.getByRole("button", { name: "add identity" }));

    expect(
      screen.getAllByText("1 explicitly included user").length
    ).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Rep" }));

    expect(screen.queryByTestId("identity-builder")).not.toBeInTheDocument();
    expect(screen.getByTestId("rule-editor")).toBeInTheDocument();
    expect(
      screen.getAllByText("1 explicitly included user").length
    ).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("returns to the criteria overview without a false selection or empty editor region", async () => {
    const user = userEvent.setup();
    renderDialogPanel();

    await user.click(screen.getByRole("button", { name: "Edit criteria" }));
    const identities = screen.getByRole("button", { name: "Identities" });
    const editor = screen.getByRole("region", { name: "Identities" });
    expect(identities).toHaveAttribute("aria-controls", editor.id);
    expect(editor).toHaveAttribute("aria-labelledby", `${identities.id}-label`);
    expect(identities).toHaveAttribute("aria-current", "true");
    expect(identities).not.toHaveAttribute("aria-pressed");

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(identities).not.toHaveAttribute("aria-current");
    expect(
      screen.queryByRole("region", { name: "Identities" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Close" })
    ).not.toBeInTheDocument();

    await user.click(identities);
    expect(screen.getByTestId("identity-builder")).toBeVisible();
  });

  it("selects an existing group", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    renderDialogPanel({ onChange });

    await user.click(screen.getByRole("button", { name: "select group" }));

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: "group-selected" })
    );
  });

  it("blocks clearing when group clear is disabled", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    renderDialogPanel({
      onChange,
      allowGroupClear: false,
      selectedGroup: { id: "group-1", name: "Existing Group" } as ApiGroupFull,
    });

    expect(screen.getByTestId("group-search")).toHaveAttribute(
      "data-allow-clear",
      "false"
    );

    await user.click(screen.getByRole("button", { name: "clear group" }));

    expect(onChange).not.toHaveBeenCalledWith(null);
    expect(screen.getAllByText("Existing Group").length).toBeGreaterThan(0);
  });

  it("creates and attaches a valid new group draft", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const onCreateGroup = jest.fn().mockResolvedValue(createdGroup);
    renderDialogPanel({ onChange, onCreateGroup, startMode: "criteria" });

    await user.click(
      screen.getByRole("switch", { name: "Hide criteria and members" })
    );
    await user.click(screen.getByRole("button", { name: "Rep" }));
    await user.click(screen.getByRole("button", { name: "set rep min" }));

    expect(screen.getAllByText("REP at least 5").length).toBeGreaterThan(0);

    await user.click(
      screen.getByRole("button", { name: "Create and use new group" })
    );

    await waitFor(() => {
      expect(onCreateGroup).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "My Wave Visibility",
          is_private: true,
        })
      );
    });
    expect(onChange).toHaveBeenCalledWith(createdGroup);
  });

  it("opens a live preview for a valid unsaved group", async () => {
    const user = userEvent.setup();
    renderDialogPanel({
      membersRoleLabel: "Visibility",
      startMode: "criteria",
    });

    await user.click(screen.getByRole("button", { name: "Rep" }));
    await user.click(screen.getByRole("button", { name: "set rep min" }));
    await user.click(screen.getByRole("button", { name: "View members" }));

    expect(screen.getByTestId("members-preview-dialog")).toHaveTextContent(
      "draft:REP at least 5"
    );
  });

  it("offers member inspection for a selected saved group", async () => {
    const user = userEvent.setup();
    renderDialogPanel({
      membersRoleLabel: "Visibility",
      selectedGroup: { id: "group-1", name: "Existing Group" } as ApiGroupFull,
    });

    expect(screen.queryByText("Before editing")).not.toBeInTheDocument();
    expect(mockPreviewTriggerProps?.target).toMatchObject({
      kind: "saved",
      group: { id: "group-1", name: "Existing Group" },
    });

    await user.click(screen.getByRole("button", { name: "View members" }));
    expect(screen.getByTestId("members-preview-dialog")).toHaveTextContent(
      "saved:"
    );
    expect(mockPreviewDialogProps?.target).toEqual(
      mockPreviewTriggerProps?.target
    );
  });

  it("delegates member inspection to its containing dialog", async () => {
    const user = userEvent.setup();
    const onMembersPreview = jest.fn();
    render(
      <GroupAssignmentPanel
        suggestedName="My Wave Visibility"
        defaultLabel="Public"
        selectedGroup={
          { id: "group-1", name: "Existing Group" } as ApiGroupFull
        }
        membersRoleLabel="Visibility"
        onMembersPreview={onMembersPreview}
      />
    );

    await user.click(screen.getByRole("button", { name: "View members" }));
    expect(onMembersPreview).toHaveBeenCalledWith({
      kind: "saved",
      group: { id: "group-1", name: "Existing Group" },
    });
    expect(
      screen.queryByTestId("members-preview-dialog")
    ).not.toBeInTheDocument();
  });

  it("offers the same member inspection for a default audience", async () => {
    const user = userEvent.setup();
    renderDialogPanel({
      membersRoleLabel: "Admins",
      defaultMembersPreviewTarget: {
        kind: "draft",
        group: {} as ApiCreateGroup["group"],
        summary: "Only me",
      },
    });

    expect(screen.queryByText("Current group")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "View members" }));
    expect(screen.getByTestId("members-preview-dialog")).toHaveTextContent(
      "draft:Only me"
    );
  });
});
