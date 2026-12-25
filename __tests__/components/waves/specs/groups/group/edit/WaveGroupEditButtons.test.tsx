import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import WaveGroupEditButtons from "@/components/waves/specs/groups/group/edit/WaveGroupEditButtons";
import { WaveGroupType } from "@/components/waves/specs/groups/group/WaveGroup.types";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { ApiGroupBeneficiaryGrantMatchMode } from "@/generated/models/ApiGroupBeneficiaryGrantMatchMode";
import { ApiGroupFilterDirection } from "@/generated/models/ApiGroupFilterDirection";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";
import type { ApiGroupFull } from "@/generated/models/ApiGroupFull";
import { createDeferredPromise } from "@/__tests__/utils/deferredPromise";

const mockFetchGroupById = jest.fn();
jest.mock("@/services/api/groups-api", () => ({
  fetchGroupById: (...args: unknown[]) => mockFetchGroupById(...args),
}));

const mockSubmitInlineGroup = jest.fn();
// The 6529 Network's side of a moved wave: off unless a test turns it on.
const mockChain = {
  onChain: false,
  canSign: false,
  controller: false,
  saveGroup: jest.fn(),
  createGroup: jest.fn(),
  replaceGroup: jest.fn(),
};
const onGroupChanged = jest.fn();
jest.mock("@/components/waves/specs/useWaveChainSettings", () => ({
  useWaveChainSettings: () => mockChain,
}));
const mockValidateWaveGroups = jest.fn();
const mockHideUnattachedClone = jest.fn();
const mockUseWaveGroupCriteria = jest.fn();
const mockConvertWaveToUpdateWave = jest.fn();
let mockInlinePanelProps: any;

jest.mock("@tanstack/react-query", () => {
  const actual = jest.requireActual("@tanstack/react-query");
  return {
    ...actual,
    useMutation: jest.fn(),
    useQuery: jest.fn(),
    useQueryClient: jest.fn(),
  };
});

jest.mock("focus-trap-react", () => ({
  FocusTrap: ({ children }: any) => <>{children}</>,
}));

jest.mock("@/hooks/groups/useGroupMutations", () => ({
  useGroupMutations: () => ({ submit: mockSubmitInlineGroup }),
}));

jest.mock("@/services/api/wave-group-validation-api", () => ({
  validateWaveGroups: (...args: any[]) => mockValidateWaveGroups(...args),
}));

jest.mock(
  "@/components/waves/specs/groups/group/edit/hooks/useWaveGroupCriteria",
  () => ({
    useWaveGroupCriteria: (groupId: string | null) =>
      mockUseWaveGroupCriteria(groupId),
  })
);

jest.mock(
  "@/components/waves/specs/groups/group/edit/buttons/utils/waveGroupCloneRecovery",
  () => ({
    getCloneReferenceState: jest.fn().mockResolvedValue("unattached"),
    hideUnattachedClone: (...args: any[]) => mockHideUnattachedClone(...args),
  })
);

jest.mock("@/helpers/waves/waves.helpers", () => ({
  convertWaveToUpdateWave: (...args: any[]) =>
    mockConvertWaveToUpdateWave(...args),
}));

// The editor loads on first open in the app. These tests cover what it does
// once open, so they render it in the same commit as the click.
jest.mock(
  "@/components/waves/specs/groups/group/edit/LazyWaveGroupChangeDialog",
  () =>
    jest.requireActual(
      "@/components/waves/specs/groups/group/edit/WaveGroupChangeDialog"
    )
);

jest.mock(
  "@/components/groups/assignment/GroupAssignmentDialog",
  () =>
    function MockGroupAssignmentDialog(props: any) {
      mockInlinePanelProps = props;
      const { useNetworkGroup } = jest.requireActual(
        "@/components/groups/assignment/networkGroupContext"
      );
      const networkGroup: boolean = useNetworkGroup();
      const selectedGroup = createFullGroup("selected-group", { level: 10 });
      const payload = {
        name: "Draft Group",
        group: props.selectedGroup?.group ?? {},
        is_private: true,
      };

      return (
        <div
          data-testid="inline-panel"
          data-start-mode={props.startMode}
          data-network-group={String(networkGroup)}
        >
          {props.onReplaceGroup && (
            <button
              type="button"
              onClick={() => {
                void props.onReplaceGroup(payload);
              }}
            >
              change group everywhere
            </button>
          )}
          {props.beforePanel}
          <span>{props.selectedGroup?.name ?? props.defaultLabel}</span>
          <button
            type="button"
            onClick={() => {
              void props.onChange(selectedGroup);
            }}
          >
            select existing group
          </button>
          <button
            type="button"
            onClick={() => {
              void (async () => {
                const group = await props.onCreateGroup(payload);
                if (group) {
                  await props.onChange(group);
                }
              })();
            }}
          >
            save edited criteria
          </button>
        </div>
      );
    }
);

jest.mock(
  "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog",
  () =>
    function MockConfirmationDialog(props: any) {
      return props.isOpen ? (
        <div role="alertdialog" aria-label={props.title}>
          <p>{props.message}</p>
          <button
            type="button"
            disabled={props.confirmDisabled || props.isConfirming}
            onClick={props.onConfirm}
          >
            {props.confirmText}
          </button>
          <button type="button" onClick={props.onClose}>
            {props.cancelText}
          </button>
        </div>
      ) : null;
    }
);

jest.mock("@/components/distribution-plan-tool/common/CircleLoader", () => ({
  __esModule: true,
  default: () => <div data-testid="loader" />,
}));

function createFullGroup(
  id: string,
  { level = null }: { readonly level?: number | null } = {}
): ApiGroupFull {
  return {
    id,
    chain_id: null,
    name: id,
    group: {
      tdh: {
        min: null,
        max: null,
        inclusion_strategy: ApiGroupTdhInclusionStrategy.Both,
      },
      rep: {
        min: null,
        max: null,
        direction: ApiGroupFilterDirection.Received,
        user_identity: null,
        category: null,
      },
      cic: {
        min: null,
        max: null,
        direction: ApiGroupFilterDirection.Received,
        user_identity: null,
      },
      level: { min: level, max: null },
      owns_nfts: [],
      identity_group_id: "included-wallets",
      identity_group_identities_count: 1,
      excluded_identity_group_id: "excluded-wallets",
      excluded_identity_group_identities_count: 1,
      is_beneficiary_of_grant_id: null,
      is_beneficiary_of_grant_match_mode:
        ApiGroupBeneficiaryGrantMatchMode.AnyToken,
      is_beneficiary_of_grant: null,
    },
    created_at: 1,
    created_by: { id: "profile-1", handle: "alice" } as any,
    visible: true,
    is_private: false,
    is_direct_message: false,
    stays_on_site: false,
  };
}

const groupSummaries = {
  visibility: {
    id: "visibility-group",
    name: "Visibility Group",
    author: { id: "profile-1", handle: "alice" },
  },
  drop: {
    id: "drop-group",
    name: "Drop Group",
    author: { id: "profile-1", handle: "alice" },
  },
  vote: {
    id: "vote-group",
    name: "Vote Group",
    author: { id: "profile-1", handle: "alice" },
  },
  chat: {
    id: "chat-group",
    name: "Chat Group",
    author: { id: "profile-1", handle: "alice" },
  },
  admin: {
    id: "admin-group",
    name: "Admin Group",
    author: { id: "profile-1", handle: "alice" },
  },
};

const wave: any = {
  id: "w1",
  name: "Wave 1",
  visibility: { scope: { group: groupSummaries.visibility } },
  participation: {
    scope: { group: groupSummaries.drop },
    authenticated_user_eligible: true,
  },
  voting: {
    scope: { group: groupSummaries.vote },
    authenticated_user_eligible: true,
  },
  chat: {
    scope: { group: groupSummaries.chat },
    authenticated_user_eligible: true,
  },
  wave: {
    admin_group: { group: groupSummaries.admin },
    authenticated_user_eligible_for_admin: true,
    type: "RANK",
  },
};

const mutateAsync = jest.fn();
const auth = {
  setToast: jest.fn(),
  requestAuth: jest.fn().mockResolvedValue({ success: true }),
  connectedProfile: {
    id: "profile-1",
    handle: "alice",
    normalised_handle: "alice",
    primary_wallet: "0xME",
    display: "Alice",
    tdh: 1,
    level: 1,
    cic: 1,
    pfp: null,
  },
} as any;
const onWaveCreated = jest.fn();
const wrapper = ({ children }: { readonly children: React.ReactNode }) => (
  <AuthContext.Provider value={auth}>
    <ReactQueryWrapperContext.Provider
      value={{ onWaveCreated, onGroupCreate: jest.fn(), onGroupChanged } as any}
    >
      {children}
    </ReactQueryWrapperContext.Provider>
  </AuthContext.Provider>
);

describe("WaveGroupEditButtons", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockInlinePanelProps = null;
    auth.requestAuth.mockResolvedValue({ success: true });
    mockChain.onChain = false;
    mockChain.canSign = false;
    mutateAsync.mockResolvedValue({});
    mockConvertWaveToUpdateWave.mockReturnValue({
      name: "Wave 1",
      picture: null,
      visibility: { scope: { group_id: "visibility-group" } },
      participation: { scope: { group_id: "drop-group" } },
      voting: { scope: { group_id: "vote-group" } },
      chat: { scope: { group_id: "chat-group" } },
      wave: { admin_group: { group_id: "admin-group" } },
    });
    (useMutation as jest.Mock).mockReturnValue({ mutateAsync });
    (useQuery as jest.Mock).mockReturnValue({ data: undefined });
    (useQueryClient as jest.Mock).mockReturnValue({
      ensureQueryData: jest.fn(),
      fetchQuery: jest.fn(),
    });
    mockValidateWaveGroups.mockResolvedValue({
      valid: true,
      invalid_roles: [],
    });
    mockSubmitInlineGroup.mockResolvedValue({
      ok: true,
      group: createFullGroup("created-group", { level: 5 }),
      published: true,
    });
    mockUseWaveGroupCriteria.mockImplementation((groupId: string | null) => ({
      criteria:
        groupId === null
          ? { group: null, includedWallets: [], excludedWallets: [] }
          : {
              group: createFullGroup(groupId, {
                level: groupId === "visibility-group" ? 1 : 2,
              }),
              includedWallets: ["0xincluded"],
              excludedWallets: ["0xexcluded"],
            },
      isLoading: false,
      isError: false,
      retry: jest.fn(),
    }));
  });

  it("opens the prefilled editor directly from the gear without a context menu", () => {
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.VIEW} />, {
      wrapper,
    });

    expect(screen.queryByText("Change group")).not.toBeInTheDocument();
    expect(screen.queryByText("Include identity")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Visibility access" })
    );

    expect(screen.getByTestId("inline-panel")).toHaveAttribute(
      "data-start-mode",
      "criteria"
    );
    expect(mockInlinePanelProps.selectedGroup).toEqual(
      expect.objectContaining({ id: "visibility-group" })
    );
    expect(mockInlinePanelProps.selectedGroupIncludedWallets).toEqual([
      "0xincluded",
    ]);
    expect(mockInlinePanelProps.selectedGroupExcludedWallets).toEqual([
      "0xexcluded",
    ]);
  });

  it("defaults to explicitly including the editor for a public access row", () => {
    const publicVisibilityWave = {
      ...wave,
      visibility: { scope: { group: null } },
    };
    render(
      <WaveGroupEditButtons
        wave={publicVisibilityWave}
        type={WaveGroupType.VIEW}
      />,
      { wrapper }
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Edit Visibility access" })
    );

    expect(mockInlinePanelProps.selectedGroup).toBeNull();
    expect(mockInlinePanelProps.defaultIncludedIdentity).toEqual(
      expect.objectContaining({
        profile_id: "profile-1",
        wallet: "0xME",
      })
    );
  });

  it("creates a copy and updates only the edited access row", async () => {
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
      wrapper,
    });
    fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
    fireEvent.click(screen.getByText("save edited criteria"));

    await waitFor(() => expect(mockSubmitInlineGroup).toHaveBeenCalled());
    expect(mockSubmitInlineGroup.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        payload: expect.objectContaining({
          name: "Draft Group",
          is_private: true,
        }),
      })
    );
    expect(mockSubmitInlineGroup.mock.calls[0][0]).not.toHaveProperty(
      "previousGroup"
    );
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        visibility: { scope: { group_id: "visibility-group" } },
        participation: { scope: { group_id: "drop-group" } },
        voting: { scope: { group_id: "vote-group" } },
        chat: { scope: { group_id: "created-group" } },
        wave: { admin_group: { group_id: "admin-group" } },
      })
    );
  });

  it("restricts public chat with Visibility while preserving competition access", async () => {
    const fullyPublicWave = {
      ...wave,
      visibility: { scope: { group: null } },
      chat: { ...wave.chat, scope: { group: null } },
    };
    mockConvertWaveToUpdateWave.mockReturnValue({
      name: "Wave 1",
      picture: null,
      visibility: { scope: { group_id: null } },
      participation: { scope: { group_id: "drop-group" } },
      voting: { scope: { group_id: "vote-group" } },
      chat: { enabled: true, scope: { group_id: null } },
      wave: { type: "RANK", admin_group: { group_id: "admin-group" } },
    });

    render(
      <WaveGroupEditButtons wave={fullyPublicWave} type={WaveGroupType.VIEW} />,
      { wrapper }
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Visibility access" })
    );
    fireEvent.click(screen.getByText("select existing group"));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        visibility: { scope: { group_id: "selected-group" } },
        participation: { scope: { group_id: "drop-group" } },
        voting: { scope: { group_id: "vote-group" } },
        chat: {
          enabled: true,
          scope: { group_id: "selected-group" },
        },
        wave: {
          type: "RANK",
          admin_group: { group_id: "admin-group" },
        },
      })
    );
  });

  it("changes only Visibility when chat is already restricted", async () => {
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.VIEW} />, {
      wrapper,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Visibility access" })
    );
    fireEvent.click(screen.getByText("select existing group"));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        visibility: { scope: { group_id: "selected-group" } },
        participation: { scope: { group_id: "drop-group" } },
        voting: { scope: { group_id: "vote-group" } },
        chat: { scope: { group_id: "chat-group" } },
        wave: { admin_group: { group_id: "admin-group" } },
      })
    );
  });

  it("keeps the editor open and hides its unattached copy when validation fails", async () => {
    mockValidateWaveGroups.mockResolvedValueOnce({
      valid: false,
      invalid_roles: ["CHAT"],
    });
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
      wrapper,
    });
    fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
    fireEvent.click(screen.getByText("save edited criteria"));

    await waitFor(() => expect(mockHideUnattachedClone).toHaveBeenCalled());
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByTestId("inline-panel")).toBeInTheDocument();
  });

  it("keeps the editor open when authentication fails before selecting a group", async () => {
    auth.requestAuth.mockResolvedValueOnce({ success: false });
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
      wrapper,
    });
    fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
    fireEvent.click(screen.getByText("select existing group"));

    await waitFor(() => expect(auth.setToast).toHaveBeenCalled());
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByTestId("inline-panel")).toBeInTheDocument();
  });

  it("disables access shortcuts while a wave update is pending", async () => {
    const pendingMutation = createDeferredPromise<object>();
    mutateAsync.mockImplementationOnce(() => pendingMutation.promise);
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.VIEW} />, {
      wrapper,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Visibility access" })
    );
    fireEvent.click(screen.getByText("select existing group"));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Make wave public" })
      ).toBeDisabled();
    });

    pendingMutation.resolve({});
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
  });

  it("makes Visibility public only after confirmation", async () => {
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.VIEW} />, {
      wrapper,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Visibility access" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Make wave public" }));

    expect(mutateAsync).not.toHaveBeenCalled();
    expect(
      screen.getByRole("alertdialog", { name: "Make wave public?" })
    ).toBeInTheDocument();
    fireEvent.click(
      screen
        .getByRole("alertdialog", { name: "Make wave public?" })
        .querySelector("button")!
    );

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0].visibility.scope.group_id).toBeNull();
    expect(mutateAsync.mock.calls[0][0].chat.scope.group_id).toBe("chat-group");
  });

  it("matches chat access to Visibility only after confirmation", async () => {
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
      wrapper,
    });
    fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Use visibility criteria" })
    );

    expect(mutateAsync).not.toHaveBeenCalled();
    expect(
      screen.getByRole("alertdialog", { name: "Use visibility criteria?" })
    ).toBeInTheDocument();
    fireEvent.click(
      screen
        .getByRole("alertdialog", { name: "Use visibility criteria?" })
        .querySelector("button")!
    );

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0].chat.scope.group_id).toBe(
      "visibility-group"
    );
    expect(mutateAsync.mock.calls[0][0].participation.scope.group_id).toBe(
      "drop-group"
    );
    expect(mutateAsync.mock.calls[0][0].voting.scope.group_id).toBe(
      "vote-group"
    );
  });

  describe("changing the group in place", () => {
    const criteriaOf = (group: ApiGroupFull) => ({
      criteria: {
        group,
        includedWallets: ["0xincluded"],
        excludedWallets: ["0xexcluded"],
      },
      isLoading: false,
      isError: false,
      retry: jest.fn(),
    });

    it("offers it for a group the connected identity made, with the 6529.io editor's options", () => {
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));

      expect(mockInlinePanelProps.onReplaceGroup).toEqual(expect.any(Function));
      expect(screen.getByTestId("inline-panel")).toHaveAttribute(
        "data-network-group",
        "false"
      );
    });

    it("doesn't offer it for someone else's group", () => {
      mockUseWaveGroupCriteria.mockReturnValue(
        criteriaOf({
          ...createFullGroup("chat-group"),
          created_by: { id: "profile-2", handle: "bob" } as any,
        })
      );
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));

      expect(mockInlinePanelProps.onReplaceGroup).toBeUndefined();
    });

    it("changes the group on 6529.io under its own id and name, so the wave isn't updated", async () => {
      mockSubmitInlineGroup.mockResolvedValue({
        ok: true,
        group: createFullGroup("chat-group", { level: 5 }),
        published: true,
      });
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("change group everywhere"));

      await waitFor(() => expect(onWaveCreated).toHaveBeenCalled());
      expect(mockSubmitInlineGroup).toHaveBeenCalledWith({
        payload: expect.objectContaining({
          name: "chat-group",
          is_private: true,
        }),
        previousGroup: expect.objectContaining({ id: "chat-group" }),
        currentHandle: "alice",
      });
      expect(onGroupChanged).toHaveBeenCalledWith({ groupId: "chat-group" });
      expect(mutateAsync).not.toHaveBeenCalled();
      expect(mockValidateWaveGroups).not.toHaveBeenCalled();
      expect(screen.queryByTestId("inline-panel")).not.toBeInTheDocument();
    });

    it("keeps the editor open and says so when 6529.io refuses the change", async () => {
      mockSubmitInlineGroup.mockResolvedValue({
        ok: false,
        reason: "api",
        error: "You are not allowed to change group chat-group.",
      });
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("change group everywhere"));

      await waitFor(() =>
        expect(auth.setToast).toHaveBeenCalledWith({
          type: "error",
          title: "Couldn't change this group.",
          description: "Nothing changed. Check the group setup and try again.",
          details: "You are not allowed to change group chat-group.",
        })
      );
      expect(onWaveCreated).not.toHaveBeenCalled();
      expect(onGroupChanged).not.toHaveBeenCalled();
      expect(screen.getByTestId("inline-panel")).toBeInTheDocument();
    });

    it("says nothing when the person cancels signing in", async () => {
      mockSubmitInlineGroup.mockResolvedValue({
        ok: false,
        reason: "auth",
        error: "Authentication was cancelled.",
      });
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("change group everywhere"));

      await waitFor(() => expect(mockSubmitInlineGroup).toHaveBeenCalled());
      expect(auth.setToast).not.toHaveBeenCalled();
      expect(screen.getByTestId("inline-panel")).toBeInTheDocument();
    });

    describe("in a wave on the 6529 Network", () => {
      beforeEach(() => {
        mockChain.onChain = true;
        mockChain.replaceGroup.mockResolvedValue({
          groupId: `0x${"9a".repeat(32)}`,
          txId: `0x${"79".repeat(32)}`,
          docCid: `0x${"01".repeat(36)}`,
        });
      });

      it("shows the editor only the options a group there can hold", () => {
        render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
          wrapper,
        });
        fireEvent.click(
          screen.getByRole("button", { name: "Edit Chat access" })
        );

        expect(screen.getByTestId("inline-panel")).toHaveAttribute(
          "data-network-group",
          "true"
        );
      });

      it("signs GROUP_REPLACE with the wallet and sets nothing on the wave", async () => {
        mockUseWaveGroupCriteria.mockReturnValue(
          criteriaOf({
            ...createFullGroup("chat-group"),
            chain_id: "0xchain-group",
          })
        );
        render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
          wrapper,
        });
        fireEvent.click(
          screen.getByRole("button", { name: "Edit Chat access" })
        );
        fireEvent.click(screen.getByText("change group everywhere"));

        await waitFor(() => expect(onWaveCreated).toHaveBeenCalled());
        expect(mockChain.replaceGroup).toHaveBeenCalledWith(
          "0xchain-group",
          expect.objectContaining({ name: "chat-group", is_private: true })
        );
        expect(onGroupChanged).toHaveBeenCalledWith({ groupId: "chat-group" });
        expect(auth.setToast).toHaveBeenCalledWith(
          expect.objectContaining({ type: "success" })
        );
        expect(mockChain.saveGroup).not.toHaveBeenCalled();
        expect(mockChain.createGroup).not.toHaveBeenCalled();
        expect(mockSubmitInlineGroup).not.toHaveBeenCalled();
        expect(auth.requestAuth).not.toHaveBeenCalled();
        expect(screen.queryByTestId("inline-panel")).not.toBeInTheDocument();
      });

      it("says a change that changes nothing as news, not a failure, and closes", async () => {
        mockChain.replaceGroup.mockResolvedValue(null);
        mockUseWaveGroupCriteria.mockReturnValue(
          criteriaOf({
            ...createFullGroup("chat-group"),
            chain_id: "0xchain-group",
          })
        );
        render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
          wrapper,
        });
        fireEvent.click(
          screen.getByRole("button", { name: "Edit Chat access" })
        );
        fireEvent.click(screen.getByText("change group everywhere"));

        await waitFor(() =>
          expect(screen.queryByTestId("inline-panel")).not.toBeInTheDocument()
        );
        expect(auth.setToast).toHaveBeenCalledTimes(1);
        expect(auth.setToast).toHaveBeenCalledWith({
          type: "info",
          message:
            "This group already is what you set on the 6529 Network, so there was nothing to sign.",
        });
        expect(mockChain.saveGroup).not.toHaveBeenCalled();
        expect(mockChain.createGroup).not.toHaveBeenCalled();
      });

      it("keeps the editor open when the chain refuses the change", async () => {
        mockChain.replaceGroup.mockRejectedValue(new Error("boom"));
        render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
          wrapper,
        });
        fireEvent.click(
          screen.getByRole("button", { name: "Edit Chat access" })
        );
        fireEvent.click(screen.getByText("change group everywhere"));

        await waitFor(() =>
          expect(auth.setToast).toHaveBeenCalledWith(
            expect.objectContaining({ type: "error" })
          )
        );
        expect(onWaveCreated).not.toHaveBeenCalled();
        expect(onGroupChanged).not.toHaveBeenCalled();
        expect(screen.getByTestId("inline-panel")).toBeInTheDocument();
      });

      it("doesn't offer it for a group that stays on 6529.io", () => {
        mockUseWaveGroupCriteria.mockReturnValue(
          criteriaOf({ ...createFullGroup("chat-group"), stays_on_site: true })
        );
        render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
          wrapper,
        });
        fireEvent.click(
          screen.getByRole("button", { name: "Edit Chat access" })
        );

        expect(mockInlinePanelProps.onReplaceGroup).toBeUndefined();
      });
    });
  });

  it("does not offer the Visibility shortcut to Admins", () => {
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.ADMIN} />, {
      wrapper,
    });
    fireEvent.click(screen.getByRole("button", { name: "Edit Admins access" }));

    expect(
      screen.queryByRole("button", { name: "Use visibility criteria" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Make wave public" })
    ).not.toBeInTheDocument();
  });

  describe("in a wave on the 6529 Network", () => {
    const CHAIN_GROUP = `0x${"9a".repeat(32)}`;

    beforeEach(() => {
      mockChain.onChain = true;
      mockFetchGroupById
        .mockReset()
        .mockResolvedValue(createFullGroup("selected-group", { level: 10 }));
      mockChain.saveGroup.mockResolvedValue({
        changed: true,
        txId: `0x${"77".repeat(32)}`,
        metadataCid: null,
      });
      mockChain.createGroup.mockResolvedValue({
        groupId: CHAIN_GROUP,
        txId: `0x${"78".repeat(32)}`,
        docCid: `0x${"01".repeat(36)}`,
      });
    });

    const adminChatWave = {
      ...wave,
      chat: {
        ...wave.chat,
        enabled: true,
        replies: { open: true, collapsed: false },
      },
      wave: {
        ...wave.wave,
        admin_group: { group: { ...groupSummaries.admin, is_hidden: false } },
      },
    };
    const openAdminReview = () => {
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByRole("button", { name: "Use admin group" }));
      return screen.getByRole("alertdialog", {
        name: "Use the admin group for chat?",
      });
    };

    it("confirms the exact admin group for chat only and warns about open replies", async () => {
      mockChain.canSign = true;
      mockFetchGroupById.mockResolvedValue(createFullGroup("admin-group"));
      render(
        <WaveGroupEditButtons wave={adminChatWave} type={WaveGroupType.CHAT} />,
        {
          wrapper,
        }
      );
      const review = openAdminReview();
      expect(review).toHaveTextContent("Admin Group");
      expect(review).toHaveTextContent("can still reply");
      expect(mockChain.saveGroup).not.toHaveBeenCalled();
      expect(mockFetchGroupById).not.toHaveBeenCalled();
      fireEvent.click(
        within(review).getByRole("button", { name: "Use admin group" })
      );
      await waitFor(() =>
        expect(mockChain.saveGroup).toHaveBeenCalledWith(
          ["post"],
          "admin-group"
        )
      );
      await waitFor(() => expect(review).not.toBeInTheDocument());
      expect(
        screen.queryByRole("button", { name: "Use admin group" })
      ).toBeNull();
      expect(mockChain.saveGroup).toHaveBeenCalledTimes(1);
      expect(mockFetchGroupById).toHaveBeenCalledWith("admin-group", {
        cache: "no-store",
      });
      expect(mockChain.createGroup).not.toHaveBeenCalled();
      expect(mockChain.replaceGroup).not.toHaveBeenCalled();
      expect(mutateAsync).not.toHaveBeenCalled();
    });

    it("blocks stale confirmation if the admin group changes", () => {
      mockChain.canSign = true;
      const { rerender } = render(
        <WaveGroupEditButtons wave={adminChatWave} type={WaveGroupType.CHAT} />,
        { wrapper }
      );
      const review = openAdminReview();
      const confirm = within(review).getByRole("button", {
        name: "Use admin group",
      });
      confirm.focus();
      expect(confirm).toHaveFocus();
      const changed = {
        ...adminChatWave,
        wave: { ...adminChatWave.wave, admin_group: { group: null } },
      };
      rerender(
        <WaveGroupEditButtons wave={changed} type={WaveGroupType.CHAT} />
      );
      expect(confirm).toBeDisabled();
      expect(
        within(review).getByText(/Close this review and check Chat access again/)
      ).toHaveFocus();
      fireEvent.click(confirm);
      expect(mockChain.saveGroup).not.toHaveBeenCalled();
    });

    it.each([
      [false, true, true, false, "admin-group"],
      [true, false, true, false, "admin-group"],
      [true, true, false, false, "admin-group"],
      [true, true, true, true, "admin-group"],
      [true, true, true, false, "chat-group"],
      [true, true, true, false, ""],
    ] as const)(
      "hides an ineligible shortcut (%s,%s,%s,%s,%s)",
      (network, manager, enabled, hidden, id) => {
        mockChain.onChain = network;
        mockChain.canSign = manager;
        const target = {
          ...adminChatWave,
          chat: { ...adminChatWave.chat, enabled },
          wave: {
            ...adminChatWave.wave,
            admin_group: {
              group: { ...groupSummaries.admin, is_hidden: hidden, id },
            },
          },
        };
        render(
          <WaveGroupEditButtons wave={target} type={WaveGroupType.CHAT} />,
          { wrapper }
        );
        fireEvent.click(
          screen.getByRole("button", { name: "Edit Chat access" })
        );
        expect(
          screen.queryByRole("button", { name: "Use admin group" })
        ).not.toBeInTheDocument();
      }
    );

    it.each([
      { reason: "signing authority is lost", canSign: false, admin: {} },
      { reason: "the group is renamed", canSign: true, admin: { name: "New" } },
      {
        reason: "the group is hidden",
        canSign: true,
        admin: { is_hidden: true },
      },
      {
        reason: "the group becomes a direct message",
        canSign: true,
        admin: { is_direct_message: true },
      },
    ])("discards the admin lookup if $reason", async ({ canSign, admin }) => {
      mockChain.canSign = true;
      const pending = createDeferredPromise<ApiGroupFull>();
      mockFetchGroupById.mockReturnValue(pending.promise);
      const { rerender } = render(
        <WaveGroupEditButtons wave={adminChatWave} type={WaveGroupType.CHAT} />,
        { wrapper }
      );
      const review = openAdminReview();
      fireEvent.click(
        within(review).getByRole("button", { name: "Use admin group" })
      );
      expect(mockFetchGroupById).toHaveBeenCalledTimes(1);
      mockChain.canSign = canSign;
      const group = { ...adminChatWave.wave.admin_group.group, ...admin };
      const refreshed = {
        ...adminChatWave,
        wave: { ...adminChatWave.wave, admin_group: { group } },
      };
      rerender(
        <WaveGroupEditButtons wave={refreshed} type={WaveGroupType.CHAT} />
      );
      await act(async () => {
        pending.resolve(createFullGroup("admin-group"));
        await pending.promise;
      });
      expect(mockChain.saveGroup).not.toHaveBeenCalled();
      expect(mutateAsync).not.toHaveBeenCalled();
    });

    it("keeps an unavailable admin group from turning chat public", async () => {
      mockChain.canSign = true;
      mockFetchGroupById.mockRejectedValue(new Error("offline"));
      render(
        <WaveGroupEditButtons wave={adminChatWave} type={WaveGroupType.CHAT} />,
        {
          wrapper,
        }
      );
      const review = openAdminReview();
      fireEvent.click(
        within(review).getByRole("button", { name: "Use admin group" })
      );
      await waitFor(() =>
        expect(auth.setToast).toHaveBeenCalledWith(
          expect.objectContaining({ type: "error" })
        )
      );
      expect(mockChain.saveGroup).not.toHaveBeenCalled();
      expect(mutateAsync).not.toHaveBeenCalled();
    });

    it("sets a chosen group with the wallet, not 6529.io's API", async () => {
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("select existing group"));

      await waitFor(() =>
        expect(mockChain.saveGroup).toHaveBeenCalledWith(
          ["post"],
          "selected-group"
        )
      );
      await waitFor(() => expect(onWaveCreated).toHaveBeenCalled());
      expect(auth.requestAuth).not.toHaveBeenCalled();
      expect(mockValidateWaveGroups).not.toHaveBeenCalled();
      expect(mutateAsync).not.toHaveBeenCalled();
    });

    it.each([
      ["MEMES", /can’t verify current holders/],
      ["MEMELAB", /can’t verify current holders/],
      ["NEXTGEN", /can’t verify current holders/],
      ["GRADIENTS", /can’t verify current holders/],
      ["OTHER", /collection can’t be used/],
    ] as const)(
      "keeps a %s requirement out of a frozen chat list",
      async (name, message) => {
        const selected = createFullGroup("selected-group");
        mockFetchGroupById.mockResolvedValue({
          ...selected,
          group: { ...selected.group, owns_nfts: [{ name }] },
        });
        render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
          wrapper,
        });
        fireEvent.click(
          screen.getByRole("button", { name: "Edit Chat access" })
        );
        fireEvent.click(screen.getByText("select existing group"));
        await waitFor(() =>
          expect(auth.setToast).toHaveBeenCalledWith({
            type: "error",
            message: expect.stringMatching(message),
          })
        );
        expect(mockFetchGroupById).toHaveBeenCalledWith("selected-group", {
          cache: "no-store",
        });
        expect(mockChain.saveGroup).not.toHaveBeenCalled();
        expect(mutateAsync).not.toHaveBeenCalled();
        expect(screen.getByTestId("inline-panel")).toBeInTheDocument();
      }
    );

    it.each([
      { id: "other" },
      { chain_id: CHAIN_GROUP },
      { group: {} },
      { is_direct_message: true },
      { visible: false },
      { stays_on_site: true },
      { is_private: true },
      null,
    ])(
      "declines an unavailable or changed group %j before signing",
      async (change) => {
        if (change === null) {
          mockFetchGroupById.mockRejectedValue(new Error("offline"));
        } else {
          mockFetchGroupById.mockResolvedValue({
            ...createFullGroup("selected-group"),
            ...change,
          });
        }
        render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
          wrapper,
        });
        fireEvent.click(
          screen.getByRole("button", { name: "Edit Chat access" })
        );
        fireEvent.click(screen.getByText("select existing group"));
        await waitFor(() =>
          expect(auth.setToast).toHaveBeenCalledWith(
            expect.objectContaining({ type: "error" })
          )
        );
        expect(mockChain.saveGroup).not.toHaveBeenCalled();
        expect(mutateAsync).not.toHaveBeenCalled();
      }
    );

    it("makes a new group on the 6529 Network, then sets it", async () => {
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("save edited criteria"));

      await waitFor(() =>
        expect(mockChain.saveGroup).toHaveBeenCalledWith(["post"], CHAIN_GROUP)
      );
      expect(mockFetchGroupById).not.toHaveBeenCalled();
      expect(mockChain.createGroup).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Draft Group" })
      );
      expect(mockChain.createGroup.mock.invocationCallOrder[0]).toBeLessThan(
        mockChain.saveGroup.mock.invocationCallOrder[0]!
      );
      // One toast, the wave's change saying how both went.
      await waitFor(() => expect(auth.setToast).toHaveBeenCalledTimes(1));
      expect(auth.setToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: "success" })
      );
      expect(mockSubmitInlineGroup).not.toHaveBeenCalled();
      expect(mutateAsync).not.toHaveBeenCalled();
    });

    it("sets nothing on the wave when the new group isn't made", async () => {
      mockChain.createGroup.mockRejectedValue(new Error("boom"));
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("save edited criteria"));

      await waitFor(() => expect(auth.setToast).toHaveBeenCalled());
      expect(mockChain.saveGroup).not.toHaveBeenCalled();
    });

    it("says a new group that isn't in a block yet is on its way, closes, and sets nothing", async () => {
      const pending = new Error(
        "Your group was sent to the 6529 Network but isn't in a block yet."
      );
      pending.name = "ChainEntryPendingError";
      mockChain.createGroup.mockRejectedValue(pending);
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("save edited criteria"));

      await waitFor(() =>
        expect(screen.queryByTestId("inline-panel")).not.toBeInTheDocument()
      );
      expect(auth.setToast).toHaveBeenCalledTimes(1);
      expect(auth.setToast).toHaveBeenCalledWith({
        type: "info",
        message:
          "Your new group was sent to the 6529 Network but isn't in a block yet, so this wave doesn't use it. Saving it here again makes another group and costs another fee.",
      });
      expect(mockChain.saveGroup).not.toHaveBeenCalled();
      expect(onWaveCreated).not.toHaveBeenCalled();
    });

    it("sets the group it already made when setting it failed, without making another", async () => {
      const declined = new Error("User rejected the request.");
      declined.name = "UserRejectedRequestError";
      mockChain.saveGroup.mockRejectedValueOnce(declined);
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("save edited criteria"));
      await waitFor(() => expect(mockChain.saveGroup).toHaveBeenCalledTimes(1));
      // The declined prompt says nothing, and the editor stays open.
      expect(screen.getByTestId("inline-panel")).toBeInTheDocument();

      fireEvent.click(screen.getByText("save edited criteria"));

      await waitFor(() => expect(mockChain.saveGroup).toHaveBeenCalledTimes(2));
      expect(mockChain.createGroup).toHaveBeenCalledTimes(1);
      expect(mockChain.saveGroup).toHaveBeenLastCalledWith(
        ["post"],
        CHAIN_GROUP
      );
      await waitFor(() => expect(onWaveCreated).toHaveBeenCalled());
    });

    it("makes the group again once the editor was closed", async () => {
      const declined = new Error("User rejected the request.");
      declined.name = "UserRejectedRequestError";
      mockChain.saveGroup.mockRejectedValueOnce(declined);
      render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.CHAT} />, {
        wrapper,
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("save edited criteria"));
      await waitFor(() => expect(mockChain.saveGroup).toHaveBeenCalledTimes(1));

      act(() => {
        mockInlinePanelProps.onClose();
      });
      await waitFor(() =>
        expect(screen.queryByTestId("inline-panel")).not.toBeInTheDocument()
      );
      fireEvent.click(screen.getByRole("button", { name: "Edit Chat access" }));
      fireEvent.click(screen.getByText("save edited criteria"));

      await waitFor(() => expect(mockChain.saveGroup).toHaveBeenCalledTimes(2));
      expect(mockChain.createGroup).toHaveBeenCalledTimes(2);
    });
  });
});
