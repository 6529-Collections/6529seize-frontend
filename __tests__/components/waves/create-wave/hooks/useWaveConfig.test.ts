import { renderHook, act } from "@testing-library/react";
import { useWaveConfig } from "@/components/waves/create-wave/hooks/useWaveConfig";
import { useMemeCardCount } from "@/components/waves/create-wave/hooks/useMemeCardCount";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import {
  CreateWaveStep,
  CreateWaveGroupConfigType,
  CreateWaveOutcomeType,
} from "@/types/waves.types";
import type { ApiGroupFull } from "@/generated/models/ApiGroupFull";
import * as createWaveValidation from "@/helpers/waves/create-wave.validation";
import { getDefaultFirstDecisionTime } from "@/components/waves/create-wave/services/waveDecisionService";
import { useWaveGroupValidation } from "@/components/waves/create-wave/hooks/useWaveGroupValidation";

// Mock dependencies
jest.mock("@/helpers/waves/create-wave.validation");
jest.mock("@/components/waves/create-wave/hooks/useMemeCardCount", () => ({
  useMemeCardCount: jest.fn(),
}));
jest.mock(
  "@/components/waves/create-wave/hooks/useWaveGroupValidation",
  () => ({
    useWaveGroupValidation: jest.fn(() => ({
      data: { valid: true, invalid_roles: [] },
      isFetching: false,
      isError: false,
      refetch: jest.fn().mockResolvedValue({
        data: { valid: true, invalid_roles: [] },
        isError: false,
      }),
    })),
  })
);
jest.mock("@/helpers/time", () => ({
  Time: {
    currentMillis: jest.fn(() => 1000000),
  },
}));

const mockGetCreateWaveValidationErrors =
  createWaveValidation.getCreateWaveValidationErrors as jest.MockedFunction<
    typeof createWaveValidation.getCreateWaveValidationErrors
  >;
const mockedUseMemeCardCount = useMemeCardCount as jest.Mock;
const mockedUseWaveGroupValidation = useWaveGroupValidation as jest.Mock;

describe("useWaveConfig", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseMemeCardCount.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
    });
    mockedUseWaveGroupValidation.mockReturnValue({
      data: { valid: true, invalid_roles: [] },
      isFetching: false,
      isError: false,
      refetch: jest.fn().mockResolvedValue({
        data: { valid: true, invalid_roles: [] },
        isError: false,
      }),
    });
    mockGetCreateWaveValidationErrors.mockReturnValue([]);
  });

  describe("Initial State", () => {
    it("keeps restored competition drafts chat-only during wave creation", async () => {
      const { result } = renderHook(() => useWaveConfig({ chatOnly: true }));
      act(() => {
        result.current.replaceConfig({
          ...result.current.config,
          overview: {
            ...result.current.config.overview,
            name: "Restored wave",
            type: ApiWaveType.Rank,
          },
          chat: { enabled: false },
        });
      });
      expect(result.current.config.overview).toMatchObject({
        name: "Restored wave",
        type: ApiWaveType.Chat,
        typeSelected: true,
      });
      expect(result.current.config.chat.enabled).toBe(true);
      await act(async () => {
        await result.current.onStep({
          step: CreateWaveStep.GROUPS,
          direction: "forward",
        });
      });
      expect(mockGetCreateWaveValidationErrors).toHaveBeenLastCalledWith({
        config: result.current.config,
        step: CreateWaveStep.OVERVIEW,
      });
      const competition = renderHook(() =>
        useWaveConfig({ initialWaveType: ApiWaveType.Rank })
      );
      expect(competition.result.current.config.overview.type).toBe(
        ApiWaveType.Rank
      );
    });

    it.each([ApiWaveCreditType.TdhPlusXtdh, ApiWaveCreditType.Xtdh])(
      "reopens a draft saved with retired %s votes on TDH",
      (retiredType) => {
        const { result } = renderHook(() => useWaveConfig());
        act(() => {
          result.current.replaceConfig({
            ...result.current.config,
            voting: { ...result.current.config.voting, type: retiredType },
          });
        });
        expect(result.current.config.voting.type).toBe(ApiWaveCreditType.Tdh);
      }
    );

    it("should initialize with default Chat wave configuration", () => {
      const { result } = renderHook(() => useWaveConfig());

      expect(result.current.config.overview.type).toBe(ApiWaveType.Chat);
      expect(result.current.config.overview.typeSelected).toBe(true);
      expect(result.current.config.overview.name).toBe("");
      expect(result.current.config.overview.image).toBeNull();
      expect(result.current.step).toBe(CreateWaveStep.OVERVIEW);
      expect(result.current.selectedOutcomeType).toBeNull();
      expect(result.current.errors).toEqual([]);
      expect(result.current.groupsCache).toEqual({});
    });

    it("should initialize dates with current timestamp", () => {
      const { result } = renderHook(() => useWaveConfig());

      expect(result.current.config.dates.submissionStartDate).toBe(1000000);
      expect(result.current.config.dates.votingStartDate).toBe(1000000);
      // First decision is seeded to the safe one-week-out default, not flush
      // against voting start (which would end the wave within hours).
      expect(result.current.config.dates.firstDecisionTime).toBe(
        getDefaultFirstDecisionTime(1000000)
      );
      expect(result.current.config.dates.endDate).toBeNull();
      expect(result.current.config.dates.subsequentDecisions).toEqual([]);
      expect(result.current.config.dates.isRolling).toBe(false);
    });

    it("should initialize voting with TDH configuration", () => {
      const { result } = renderHook(() => useWaveConfig());

      expect(result.current.config.voting.type).toBe(ApiWaveCreditType.Tdh);
      expect(result.current.config.voting.creditScope).toBe(
        ApiWaveCreditScope.Wave
      );
      expect(result.current.config.voting.category).toBeNull();
      expect(result.current.config.voting.profileId).toBeNull();
      expect(result.current.config.voting.creditNfts).toEqual([]);
      expect(result.current.config.voting.creditNftMemeCount).toBeNull();
      expect(result.current.config.voting.allowNegativeVotes).toBe(true);
      expect(
        result.current.config.voting.maxVotesPerIdentityPerDrop
      ).toBeNull();
      expect(result.current.config.voting.winningThreshold).toBeNull();
      expect(result.current.config.voting.timeWeighted).toEqual({
        enabled: false,
        averagingInterval: 24,
        averagingIntervalUnit: "hours",
      });
      expect(result.current.config.approval).toEqual({
        threshold: null,
        thresholdTimeMs: null,
        maxWinners: null,
      });
      expect(result.current.config.display).toEqual({
        proposalCards: {
          mode: "custom",
          excerptMaxCharacters: 360,
          showMediaThumbnail: true,
        },
        customRules: null,
        submissionButtonLabel: null,
        approve: {
          approvalsTabLabel: "",
          approvedTabLabel: "",
        },
        outcomesVisible: true,
      });
    });

    it("should initialize with default groups, drops, and other settings", () => {
      const { result } = renderHook(() => useWaveConfig());

      // Groups
      expect(result.current.config.groups).toEqual({
        canView: null,
        canDrop: null,
        canVote: null,
        canChat: null,
        admin: null,
      });

      // Drops
      expect(result.current.config.drops).toEqual({
        noOfApplicationsAllowedPerParticipant: null,
        requiredTypes: [],
        requiredMetadata: [],
        submissionStrategy: null,
        terms: null,
        signatureRequired: false,
        adminCanDeleteDrops: true,
      });

      // Chat
      expect(result.current.config.chat.enabled).toBe(true);

      // Outcomes
      expect(result.current.config.outcomes).toEqual([]);
    });

    it("should initialize endDateConfig with null values", () => {
      const { result } = renderHook(() => useWaveConfig());

      expect(result.current.endDateConfig).toEqual({
        time: null,
        period: null,
      });
    });
  });

  it("surfaces a generic error when a restricted group check has no result", async () => {
    mockedUseWaveGroupValidation.mockReturnValue({
      data: undefined,
      isFetching: false,
      isError: false,
      refetch: jest.fn().mockResolvedValue({
        data: undefined,
        isError: false,
      }),
    });
    const { result } = renderHook(() => useWaveConfig());

    await act(async () => {
      await result.current.onStep({
        step: CreateWaveStep.GROUPS,
        direction: "backward",
      });
    });
    act(() => {
      result.current.onGroupSelect({
        group: { id: "view-group" } as ApiGroupFull,
        groupType: CreateWaveGroupConfigType.CAN_VIEW,
      });
    });
    await act(async () => {
      await result.current.onStep({
        step: CreateWaveStep.DATES,
        direction: "forward",
      });
    });

    expect(result.current.step).toBe(CreateWaveStep.GROUPS);
    expect(result.current.groupValidation.unavailable).toBe(true);
  });

  it("handles a rejected restricted group check without changing steps", async () => {
    mockedUseWaveGroupValidation.mockReturnValue({
      data: undefined,
      isFetching: false,
      isError: false,
      refetch: jest.fn().mockRejectedValue(new Error("network unavailable")),
    });
    const { result } = renderHook(() => useWaveConfig());

    await act(async () => {
      await result.current.onStep({
        step: CreateWaveStep.GROUPS,
        direction: "backward",
      });
    });
    act(() => {
      result.current.onGroupSelect({
        group: { id: "view-group" } as ApiGroupFull,
        groupType: CreateWaveGroupConfigType.CAN_VIEW,
      });
    });
    await act(async () => {
      await result.current.onStep({
        step: CreateWaveStep.DATES,
        direction: "forward",
      });
    });

    expect(result.current.step).toBe(CreateWaveStep.GROUPS);
    expect(result.current.groupValidation.unavailable).toBe(true);
  });

  it("does not let a stale group check overwrite later navigation", async () => {
    let resolveValidation:
      | ((value: {
          data: { valid: boolean; invalid_roles: never[] };
          isError: boolean;
        }) => void)
      | undefined;
    const pendingValidation = new Promise<{
      data: { valid: boolean; invalid_roles: never[] };
      isError: boolean;
    }>((resolve) => {
      resolveValidation = resolve;
    });
    mockedUseWaveGroupValidation.mockReturnValue({
      data: undefined,
      isFetching: false,
      isError: false,
      refetch: jest.fn().mockReturnValue(pendingValidation),
    });
    const { result } = renderHook(() => useWaveConfig());

    await act(async () => {
      await result.current.onStep({
        step: CreateWaveStep.GROUPS,
        direction: "backward",
      });
    });
    act(() => {
      result.current.onGroupSelect({
        group: { id: "view-group" } as ApiGroupFull,
        groupType: CreateWaveGroupConfigType.CAN_VIEW,
      });
    });

    let forwardNavigation: Promise<void> | undefined;
    act(() => {
      forwardNavigation = result.current.onStep({
        step: CreateWaveStep.DATES,
        direction: "forward",
      });
    });
    await act(async () => {
      await result.current.onStep({
        step: CreateWaveStep.OVERVIEW,
        direction: "backward",
      });
    });
    await act(async () => {
      resolveValidation?.({
        data: { valid: true, invalid_roles: [] },
        isError: false,
      });
      await forwardNavigation;
    });

    expect(result.current.step).toBe(CreateWaveStep.OVERVIEW);
  });

  describe("Overview Updates", () => {
    it("should reset config to initial when overview type changes", () => {
      const { result } = renderHook(() => useWaveConfig());

      // First modify some other config
      act(() => {
        result.current.setDates({
          ...result.current.config.dates,
          endDate: 2000000,
        });
        result.current.onApprovalMaxWinnersChange(4);
        result.current.setEndDateConfig({
          time: 3600,
          period: null,
        });
      });

      expect(result.current.config.dates.endDate).toBe(2000000);
      expect(result.current.config.approval.maxWinners).toBe(4);
      expect(result.current.endDateConfig.time).toBe(3600);

      // Change overview type - should reset everything
      act(() => {
        result.current.setOverview({
          type: ApiWaveType.Rank,
          typeSelected: true,
          name: "Test Wave",
          image: new File([""], "test-image.jpg", { type: "image/jpeg" }),
        });
      });

      expect(result.current.config.overview.type).toBe(ApiWaveType.Rank);
      expect(result.current.config.overview.name).toBe("Test Wave");
      expect(result.current.config.overview.image).toEqual(
        new File([""], "test-image.jpg", { type: "image/jpeg" })
      );
      expect(result.current.config.dates.endDate).toBe(1000000); // Reset to initial rank default
      expect(result.current.endDateConfig).toEqual({
        time: null,
        period: null,
      });
      expect(result.current.config.drops.adminCanDeleteDrops).toBe(true);
      expect(result.current.config.approval.maxWinners).toBeNull();
      expect(result.current.config.display.approve).toEqual({
        approvalsTabLabel: "",
        approvedTabLabel: "",
      });
    });

    it("should preserve approve display labels when editing overview with the same type", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.setOverview({
          type: ApiWaveType.Approve,
          typeSelected: true,
          name: "Approve Wave",
          image: null,
        });
      });

      act(() => {
        result.current.setDisplay({
          ...result.current.config.display,
          approve: {
            approvalsTabLabel: "Candidates",
            approvedTabLabel: "Selected",
          },
        });
      });

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          name: "Renamed Approve Wave",
        });
      });

      expect(result.current.config.overview.name).toBe("Renamed Approve Wave");
      expect(result.current.config.display.approve).toEqual({
        approvalsTabLabel: "Candidates",
        approvedTabLabel: "Selected",
      });
    });

    it("should preserve non-overview config when editing overview with the same type", () => {
      const { result } = renderHook(() => useWaveConfig());
      const image = new File([""], "updated-image.jpg", {
        type: "image/jpeg",
      });

      act(() => {
        result.current.setOverview({
          type: ApiWaveType.Approve,
          typeSelected: true,
          name: "Approve Wave",
          image: null,
        });
      });

      act(() => {
        result.current.setDates({
          ...result.current.config.dates,
          endDate: 2000000,
        });
        result.current.onApprovalMaxWinnersChange(4);
        result.current.setDisplay({
          ...result.current.config.display,
          approve: {
            approvalsTabLabel: "Candidates",
            approvedTabLabel: "Selected",
          },
        });
        result.current.setEndDateConfig({
          time: 3600,
          period: null,
        });
      });

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          image,
        });
      });

      expect(result.current.config.overview.image).toEqual(image);
      expect(result.current.config.dates.endDate).toBe(2000000);
      expect(result.current.config.approval.maxWinners).toBe(4);
      expect(result.current.config.display.approve).toEqual({
        approvalsTabLabel: "Candidates",
        approvedTabLabel: "Selected",
      });
      expect(result.current.endDateConfig).toEqual({
        time: 3600,
        period: null,
      });
    });
  });

  describe("Section Updates", () => {
    it("should update dates section", () => {
      const { result } = renderHook(() => useWaveConfig());

      const newDates = {
        submissionStartDate: 2000000,
        votingStartDate: 2500000,
        endDate: 3000000,
        firstDecisionTime: 2750000,
        subsequentDecisions: [2900000],
        isRolling: true,
      };

      act(() => {
        result.current.setDates(newDates);
      });

      expect(result.current.config.dates).toEqual(newDates);
    });

    it("should update drops section", () => {
      const { result } = renderHook(() => useWaveConfig());

      const newDrops = {
        noOfApplicationsAllowedPerParticipant: 3,
        requiredTypes: [] as any[],
        requiredMetadata: [{ key: "title", type: "STRING" as any }],
        submissionStrategy: null,
        terms: "Accept terms",
        signatureRequired: true,
        adminCanDeleteDrops: true,
      };

      act(() => {
        result.current.setDrops(newDrops);
      });

      expect(result.current.config.drops).toEqual(newDrops);
    });

    it("should update admin delete permission separately", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.setDropsAdminCanDelete(true);
      });

      expect(result.current.config.drops.adminCanDeleteDrops).toBe(true);
      expect(result.current.config.drops.signatureRequired).toBe(false); // Other props unchanged
    });

    it("should update outcomes section", () => {
      const { result } = renderHook(() => useWaveConfig());

      const newOutcomes = [
        {
          id: "1",
          type: CreateWaveOutcomeType.NIC,
          title: "Outcome 1",
          credit: 100,
          category: null,
          winnersConfig: null,
        },
        {
          id: "2",
          type: CreateWaveOutcomeType.REP,
          title: "Outcome 2",
          credit: 200,
          category: null,
          winnersConfig: null,
        },
      ];

      act(() => {
        result.current.setOutcomes(newOutcomes);
      });

      expect(result.current.config.outcomes).toEqual(newOutcomes);
    });

    it("should update display section", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.setDisplay({
          ...result.current.config.display,
          approve: {
            approvalsTabLabel: "Candidates",
            approvedTabLabel: "Selected",
          },
        });
      });

      expect(result.current.config.display.approve).toEqual({
        approvalsTabLabel: "Candidates",
        approvedTabLabel: "Selected",
      });
    });
  });

  describe("Group Selection", () => {
    const mockGroup: ApiGroupFull = {
      id: "group-123",
      group: {
        name: "Test Group",
        description: "Test group description",
      } as any,
      created_at: Date.now(),
      created_by: {} as any,
      visible: true,
      is_private: false,
    } as ApiGroupFull;

    it("defaults a Chat Wave's chat group to its selected View group", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups.canView).toBe("group-123");
      expect(result.current.config.groups.canChat).toBe("group-123");
      expect(result.current.config.groups.canDrop).toBeNull();
      expect(result.current.config.groups.canVote).toBeNull();
      expect(result.current.groupsCache["group-123"]).toEqual(mockGroup);
    });

    it("defaults a ranked Wave's privilege groups to its selected View group", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups).toEqual({
        admin: null,
        canView: "group-123",
        canDrop: "group-123",
        canVote: "group-123",
        canChat: "group-123",
      });
    });

    it("keeps privilege groups independently editable after defaulting", () => {
      const { result } = renderHook(() => useWaveConfig());
      const overrideGroup = {
        ...mockGroup,
        id: "group-override",
      };

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
        result.current.onGroupSelect({
          group: overrideGroup,
          groupType: CreateWaveGroupConfigType.CAN_CHAT,
        });
      });

      expect(result.current.config.groups.canView).toBe("group-123");
      expect(result.current.config.groups.canDrop).toBe("group-123");
      expect(result.current.config.groups.canVote).toBe("group-123");
      expect(result.current.config.groups.canChat).toBe("group-override");
    });

    it("preserves privilege groups selected before the View group", () => {
      const { result } = renderHook(() => useWaveConfig());
      const chatGroup = { ...mockGroup, id: "chat-group" };
      const dropGroup = { ...mockGroup, id: "drop-group" };
      const voteGroup = { ...mockGroup, id: "vote-group" };

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: chatGroup,
          groupType: CreateWaveGroupConfigType.CAN_CHAT,
        });
        result.current.onGroupSelect({
          group: dropGroup,
          groupType: CreateWaveGroupConfigType.CAN_DROP,
        });
        result.current.onGroupSelect({
          group: voteGroup,
          groupType: CreateWaveGroupConfigType.CAN_VOTE,
        });
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups).toEqual({
        admin: null,
        canView: "group-123",
        canDrop: "drop-group",
        canVote: "vote-group",
        canChat: "chat-group",
      });
    });

    it("preserves a manual override when the View group changes", () => {
      const { result } = renderHook(() => useWaveConfig());
      const overrideGroup = { ...mockGroup, id: "group-override" };
      const replacementGroup = { ...mockGroup, id: "group-replacement" };

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
        result.current.onGroupSelect({
          group: overrideGroup,
          groupType: CreateWaveGroupConfigType.CAN_CHAT,
        });
        result.current.onGroupSelect({
          group: replacementGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups).toEqual({
        admin: null,
        canView: "group-replacement",
        canDrop: "group-replacement",
        canVote: "group-replacement",
        canChat: "group-override",
      });
    });

    it("preserves a manually selected Everyone privilege", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onGroupSelect({
          group: null,
          groupType: CreateWaveGroupConfigType.CAN_CHAT,
        });
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups.canView).toBe("group-123");
      expect(result.current.config.groups.canChat).toBeNull();
    });

    it("starts a fresh privilege-defaulting session after a Wave type change", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onGroupSelect({
          group: null,
          groupType: CreateWaveGroupConfigType.CAN_CHAT,
        });
      });
      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups.canChat).toBe("group-123");
    });

    it("redefaults privilege groups when the View group changes", () => {
      const { result } = renderHook(() => useWaveConfig());
      const replacementGroup = {
        ...mockGroup,
        id: "group-replacement",
      };

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
        result.current.onGroupSelect({
          group: replacementGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups).toEqual({
        admin: null,
        canView: "group-replacement",
        canDrop: "group-replacement",
        canVote: "group-replacement",
        canChat: "group-replacement",
      });
    });

    it("returns linked privilege groups to Everyone when access becomes Everyone", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
        result.current.onGroupSelect({
          group: null,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups).toEqual({
        admin: null,
        canView: null,
        canDrop: null,
        canVote: null,
        canChat: null,
      });
    });

    it("makes only privilege groups matching access public", () => {
      const { result } = renderHook(() => useWaveConfig());
      const chatOverride = { ...mockGroup, id: "chat-override" };

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
        result.current.onGroupSelect({
          group: chatOverride,
          groupType: CreateWaveGroupConfigType.CAN_CHAT,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: null,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
          syncPrivilegeGroups: false,
          syncMatchingViewGroups: true,
        });
      });

      expect(result.current.config.groups).toEqual({
        admin: null,
        canView: null,
        canDrop: null,
        canVote: null,
        canChat: "chat-override",
      });
    });

    it("keeps a batched divergent privilege independent after making access public", () => {
      const { result } = renderHook(() => useWaveConfig());
      const chatOverride = { ...mockGroup, id: "chat-override" };
      const replacementGroup = { ...mockGroup, id: "group-replacement" };

      act(() => {
        result.current.setOverview({
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
        result.current.onGroupSelect({
          group: chatOverride,
          groupType: CreateWaveGroupConfigType.CAN_CHAT,
        });
        result.current.onGroupSelect({
          group: null,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
          syncPrivilegeGroups: false,
          syncMatchingViewGroups: true,
        });
      });
      act(() => {
        result.current.onGroupSelect({
          group: replacementGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups.canView).toBe("group-replacement");
      expect(result.current.config.groups.canChat).toBe("chat-override");
      expect(result.current.config.groups.canDrop).toBe("group-replacement");
      expect(result.current.config.groups.canVote).toBe("group-replacement");
    });

    it("matches a privilege to access and resumes default synchronization", () => {
      const { result } = renderHook(() => useWaveConfig());
      const chatOverride = { ...mockGroup, id: "chat-override" };
      const replacementGroup = { ...mockGroup, id: "group-replacement" };

      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
        result.current.onGroupSelect({
          group: chatOverride,
          groupType: CreateWaveGroupConfigType.CAN_CHAT,
        });
      });
      act(() => {
        result.current.onGroupMatchView(CreateWaveGroupConfigType.CAN_CHAT);
      });

      expect(result.current.config.groups.canChat).toBe("group-123");

      act(() => {
        result.current.onGroupSelect({
          group: replacementGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups.canView).toBe("group-replacement");
      expect(result.current.config.groups.canChat).toBe("group-replacement");
    });

    it("should update canDrop group", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_DROP,
        });
      });

      expect(result.current.config.groups.canDrop).toBe("group-123");
    });

    it("should update canVote group", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VOTE,
        });
      });

      expect(result.current.config.groups.canVote).toBe("group-123");
    });

    it("should update canChat group", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_CHAT,
        });
      });

      expect(result.current.config.groups.canChat).toBe("group-123");
    });

    it("should update admin group", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.ADMIN,
        });
      });

      expect(result.current.config.groups.admin).toBe("group-123");
    });

    it("should clear group when null is passed", () => {
      const { result } = renderHook(() => useWaveConfig());

      // First set a group
      act(() => {
        result.current.onGroupSelect({
          group: mockGroup,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups.canView).toBe("group-123");

      // Clear the group
      act(() => {
        result.current.onGroupSelect({
          group: null,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups.canView).toBeNull();
    });
  });

  describe("Voting Configuration", () => {
    it("should update voting type and reset dependent fields", () => {
      const { result } = renderHook(() => useWaveConfig());

      // First set some dependent values
      act(() => {
        result.current.onCategoryChange("test-category");
        result.current.onProfileIdChange("test-profile");
        result.current.onCreditNftsChange([{ contract: "0xabc", token_id: 1 }]);
        result.current.onCreditScopeChange(ApiWaveCreditScope.Drop);
        result.current.onAllowNegativeVotesChange(false);
        result.current.onMaxVotesPerIdentityPerDropChange(1);
      });

      expect(result.current.config.voting.category).toBe("test-category");
      expect(result.current.config.voting.profileId).toBe("test-profile");
      expect(result.current.config.voting.creditScope).toBe(
        ApiWaveCreditScope.Drop
      );
      expect(result.current.config.voting.allowNegativeVotes).toBe(false);
      expect(result.current.config.voting.maxVotesPerIdentityPerDrop).toBe(1);

      // Change voting type - should reset dependent fields
      act(() => {
        result.current.onVotingTypeChange(ApiWaveCreditType.Rep);
      });

      expect(result.current.config.voting.type).toBe(ApiWaveCreditType.Rep);
      expect(result.current.config.voting.category).toBeNull();
      expect(result.current.config.voting.profileId).toBeNull();
      expect(result.current.config.voting.creditNfts).toEqual([]);
      expect(result.current.config.voting.creditNftMemeCount).toBeNull();
      expect(result.current.config.voting.creditScope).toBe(
        ApiWaveCreditScope.Drop
      );
      expect(result.current.config.voting.allowNegativeVotes).toBe(false);
      expect(result.current.config.voting.maxVotesPerIdentityPerDrop).toBe(1);
      expect(result.current.config.voting.winningThreshold).toBeNull();
      expect(result.current.config.voting.timeWeighted).toEqual({
        enabled: false,
        averagingInterval: 24,
        averagingIntervalUnit: "hours",
      }); // Should preserve timeWeighted
    });

    it("should update category", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onCategoryChange("art-category");
      });

      expect(result.current.config.voting.category).toBe("art-category");
    });

    it("should update profile ID", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onProfileIdChange("profile-456");
      });

      expect(result.current.config.voting.profileId).toBe("profile-456");
    });

    it("should update card-set TDH NFTs", () => {
      const { result } = renderHook(() => useWaveConfig());
      const creditNfts = [{ contract: "0xabc", token_id: 7 }];

      act(() => {
        result.current.onCreditNftsChange(creditNfts);
      });

      expect(result.current.config.voting.creditNfts).toEqual(creditNfts);
      expect(result.current.config.voting.creditNftMemeCount).toBeNull();
    });

    it("should update credit scope", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onCreditScopeChange(ApiWaveCreditScope.Drop);
      });

      expect(result.current.config.voting.creditScope).toBe(
        ApiWaveCreditScope.Drop
      );
    });

    it("should derive card-set TDH Meme count from the count query", () => {
      mockedUseMemeCardCount.mockReturnValue({
        data: 101,
        isLoading: false,
        isError: false,
      });
      const { result } = renderHook(() => useWaveConfig());

      expect(result.current.config.voting.creditNftMemeCount).toBeNull();

      act(() => {
        result.current.onVotingTypeChange(ApiWaveCreditType.CardSetTdh);
      });

      expect(result.current.config.voting.creditNftMemeCount).toBe(101);
      expect(result.current.isMemeCountLoading).toBe(false);
      expect(result.current.isMemeCountError).toBe(false);
      expect(mockedUseMemeCardCount).toHaveBeenLastCalledWith({
        enabled: true,
      });
    });

    it("should expose card-set TDH Meme count query state", () => {
      mockedUseMemeCardCount.mockReturnValue({
        data: undefined,
        isLoading: true,
        isError: false,
      });
      const { result, rerender } = renderHook(() => useWaveConfig());

      expect(result.current.isMemeCountLoading).toBe(false);

      act(() => {
        result.current.onVotingTypeChange(ApiWaveCreditType.CardSetTdh);
      });

      expect(result.current.isMemeCountLoading).toBe(true);
      expect(result.current.isMemeCountError).toBe(false);

      mockedUseMemeCardCount.mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: true,
      });
      rerender();

      expect(result.current.config.voting.creditNftMemeCount).toBeNull();
      expect(result.current.isMemeCountLoading).toBe(false);
      expect(result.current.isMemeCountError).toBe(true);
    });

    it("should update max votes per identity per drop", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onMaxVotesPerIdentityPerDropChange(1);
      });

      expect(result.current.config.voting.maxVotesPerIdentityPerDrop).toBe(1);

      act(() => {
        result.current.onMaxVotesPerIdentityPerDropChange(null);
      });

      expect(
        result.current.config.voting.maxVotesPerIdentityPerDrop
      ).toBeNull();
    });

    it("should update allow negative votes", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onAllowNegativeVotesChange(false);
      });

      expect(result.current.config.voting.allowNegativeVotes).toBe(false);

      act(() => {
        result.current.onAllowNegativeVotesChange(true);
      });

      expect(result.current.config.voting.allowNegativeVotes).toBe(true);
    });

    it("should update time weighted voting settings", () => {
      const { result } = renderHook(() => useWaveConfig());

      const newTimeWeighted = {
        enabled: true,
        averagingInterval: 72,
        averagingIntervalUnit: "hours" as const,
      };

      act(() => {
        result.current.onTimeWeightedVotingChange(newTimeWeighted);
      });

      expect(result.current.config.voting.timeWeighted).toEqual(
        newTimeWeighted
      );
    });
  });

  describe("Approve Threshold Configuration", () => {
    it("should update approval threshold", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onThresholdChange(75);
      });

      expect(result.current.config.approval.threshold).toBe(75);
    });

    it("should update approval threshold time", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onThresholdTimeChange(60000);
      });

      expect(result.current.config.approval.thresholdTimeMs).toBe(60000);
    });

    it("should preserve threshold time when approve time weighted voting is enabled", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.setOverview({
          type: ApiWaveType.Approve,
          typeSelected: true,
          name: "Approve",
          image: null,
        });
        result.current.onThresholdTimeChange(60000);
      });

      act(() => {
        result.current.onTimeWeightedVotingChange({
          enabled: true,
          averagingInterval: 1,
          averagingIntervalUnit: "hours",
        });
      });

      expect(result.current.config.approval.thresholdTimeMs).toBe(60000);
      expect(result.current.config.voting.timeWeighted).toEqual({
        enabled: true,
        averagingInterval: 1,
        averagingIntervalUnit: "hours",
      });
    });

    it("should preserve approve time weighted voting when threshold time is set", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.setOverview({
          type: ApiWaveType.Approve,
          typeSelected: true,
          name: "Approve",
          image: null,
        });
        result.current.onTimeWeightedVotingChange({
          enabled: true,
          averagingInterval: 1,
          averagingIntervalUnit: "hours",
        });
      });

      act(() => {
        result.current.onThresholdTimeChange(60000);
      });

      expect(result.current.config.approval.thresholdTimeMs).toBe(60000);
      expect(result.current.config.voting.timeWeighted).toEqual({
        enabled: true,
        averagingInterval: 1,
        averagingIntervalUnit: "hours",
      });
    });

    it("should update approval max winners", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onApprovalMaxWinnersChange(5);
      });

      expect(result.current.config.approval.maxWinners).toBe(5);

      act(() => {
        result.current.onApprovalMaxWinnersChange(null);
      });

      expect(result.current.config.approval.maxWinners).toBeNull();
    });
  });

  describe("Chat Configuration", () => {
    it("should update chat enabled status", () => {
      const { result } = renderHook(() => useWaveConfig());

      expect(result.current.config.chat.enabled).toBe(true);

      act(() => {
        result.current.onChatEnabledChange(false);
      });

      expect(result.current.config.chat.enabled).toBe(false);
    });
  });

  describe("Step Navigation", () => {
    it("should change step when moving backward without validation", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onStep({
          step: CreateWaveStep.GROUPS,
          direction: "backward",
        });
      });

      expect(result.current.step).toBe(CreateWaveStep.GROUPS);
      expect(result.current.errors).toEqual([]);
      expect(result.current.selectedOutcomeType).toBeNull();
      expect(mockGetCreateWaveValidationErrors).not.toHaveBeenCalled();
    });

    it("should change step when moving forward with no validation errors", () => {
      const { result } = renderHook(() => useWaveConfig());

      mockGetCreateWaveValidationErrors.mockReturnValue([]);

      act(() => {
        result.current.onStep({
          step: CreateWaveStep.GROUPS,
          direction: "forward",
        });
      });

      expect(result.current.step).toBe(CreateWaveStep.GROUPS);
      expect(result.current.errors).toEqual([]);
      expect(result.current.selectedOutcomeType).toBeNull();
      expect(mockGetCreateWaveValidationErrors).toHaveBeenCalledWith({
        config: result.current.config,
        step: CreateWaveStep.OVERVIEW,
      });
    });

    it("should validate with derived Meme count for card-set TDH", () => {
      mockedUseMemeCardCount.mockReturnValue({
        data: 123,
        isLoading: false,
        isError: false,
      });
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.onVotingTypeChange(ApiWaveCreditType.CardSetTdh);
        result.current.onCreditNftsChange([{ contract: "0xabc", token_id: 7 }]);
      });

      act(() => {
        result.current.onStep({
          step: CreateWaveStep.GROUPS,
          direction: "forward",
        });
      });

      expect(mockGetCreateWaveValidationErrors).toHaveBeenCalledWith({
        config: expect.objectContaining({
          voting: expect.objectContaining({
            creditNftMemeCount: 123,
          }),
        }),
        step: CreateWaveStep.OVERVIEW,
      });
    });

    it("should not change step when validation errors exist", () => {
      const { result } = renderHook(() => useWaveConfig());

      const validationErrors = [
        createWaveValidation.CREATE_WAVE_VALIDATION_ERROR.NAME_REQUIRED,
      ];
      mockGetCreateWaveValidationErrors.mockReturnValue(validationErrors);

      act(() => {
        result.current.onStep({
          step: CreateWaveStep.GROUPS,
          direction: "forward",
        });
      });

      expect(result.current.step).toBe(CreateWaveStep.OVERVIEW); // Should not change
      expect(result.current.errors).toEqual(validationErrors);
    });
  });

  describe("Outcome Type Management", () => {
    it("should update selected outcome type and clear errors", () => {
      const { result } = renderHook(() => useWaveConfig());

      // First set some errors
      act(() => {
        mockGetCreateWaveValidationErrors.mockReturnValue([
          createWaveValidation.CREATE_WAVE_VALIDATION_ERROR.NAME_REQUIRED,
        ]);
        result.current.onStep({
          step: CreateWaveStep.GROUPS,
          direction: "forward",
        });
      });

      expect(result.current.errors).toHaveLength(1);

      // Change outcome type - should clear errors
      act(() => {
        result.current.onOutcomeTypeChange(CreateWaveOutcomeType.NIC);
      });

      expect(result.current.selectedOutcomeType).toBe(
        CreateWaveOutcomeType.NIC
      );
      expect(result.current.errors).toEqual([]);
    });

    it("should clear selected outcome type", () => {
      const { result } = renderHook(() => useWaveConfig());

      // First set an outcome type
      act(() => {
        result.current.onOutcomeTypeChange(CreateWaveOutcomeType.REP);
      });

      expect(result.current.selectedOutcomeType).toBe(
        CreateWaveOutcomeType.REP
      );

      // Clear it
      act(() => {
        result.current.onOutcomeTypeChange(null);
      });

      expect(result.current.selectedOutcomeType).toBeNull();
    });
  });

  describe("End Date Config Management", () => {
    it("should reset endDateConfig when endDate is set to null", () => {
      const { result } = renderHook(() => useWaveConfig());

      // First set endDate to a value and endDateConfig
      act(() => {
        result.current.setDates({
          ...result.current.config.dates,
          endDate: 2000000,
        });
        result.current.setEndDateConfig({
          time: 3600,
          period: null,
        });
      });

      expect(result.current.endDateConfig.time).toBe(3600);

      // Set endDate to null - should reset endDateConfig
      act(() => {
        result.current.setDates({
          ...result.current.config.dates,
          endDate: null,
        });
      });

      expect(result.current.endDateConfig).toEqual({
        time: null,
        period: null,
      });
    });

    it("should not reset endDateConfig when endDate has a value", () => {
      const { result } = renderHook(() => useWaveConfig());

      // Set endDateConfig
      act(() => {
        result.current.setEndDateConfig({
          time: 3600,
          period: null,
        });
      });

      // Set endDate to a value - should not reset endDateConfig
      act(() => {
        result.current.setDates({
          ...result.current.config.dates,
          endDate: 2000000,
        });
      });

      expect(result.current.endDateConfig.time).toBe(3600);
    });

    it("should manually update endDateConfig", () => {
      const { result } = renderHook(() => useWaveConfig());

      const newEndDateConfig = {
        time: 7200,
        period: null,
      };

      act(() => {
        result.current.setEndDateConfig(newEndDateConfig);
      });

      expect(result.current.endDateConfig).toEqual(newEndDateConfig);
    });

    it("preserves the outcomes-visibility preference across perpetual toggles", () => {
      const { result } = renderHook(() => useWaveConfig());

      act(() => {
        result.current.setOverview({
          type: ApiWaveType.Rank,
          typeSelected: true,
          name: "Rank wave",
          image: null,
        });
      });

      act(() => {
        result.current.setDisplay({
          ...result.current.config.display,
          outcomesVisible: false,
        });
      });

      // Entering and leaving perpetual mode never rewrites the stored display
      // preference; the submit path treats perpetual as visible instead.
      act(() => {
        result.current.setDates({
          ...result.current.config.dates,
          ongoingRanking: true,
        });
      });

      expect(result.current.config.display.outcomesVisible).toBe(false);

      act(() => {
        result.current.setDates({
          ...result.current.config.dates,
          ongoingRanking: false,
        });
      });

      expect(result.current.config.display.outcomesVisible).toBe(false);
    });
  });

  describe("Error Management", () => {
    it("keeps unfixed errors visible and clears them once validation passes", () => {
      const { result } = renderHook(() => useWaveConfig());

      // First set some errors via failed validation
      act(() => {
        mockGetCreateWaveValidationErrors.mockReturnValue([
          createWaveValidation.CREATE_WAVE_VALIDATION_ERROR.NAME_REQUIRED,
        ]);
        result.current.onStep({
          step: CreateWaveStep.GROUPS,
          direction: "forward",
        });
      });

      expect(result.current.errors).toHaveLength(1);

      // A config change that does NOT fix the error keeps it on screen.
      act(() => {
        result.current.setDates({
          ...result.current.config.dates,
          endDate: 2000000,
        });
      });

      expect(result.current.errors).toEqual([
        createWaveValidation.CREATE_WAVE_VALIDATION_ERROR.NAME_REQUIRED,
      ]);

      // Once validation reports the issue fixed, the error clears.
      act(() => {
        mockGetCreateWaveValidationErrors.mockReturnValue([]);
        result.current.setDates({
          ...result.current.config.dates,
          endDate: 3000000,
        });
      });

      expect(result.current.errors).toEqual([]);
    });
  });

  describe("Config Replacement", () => {
    it("should replace the complete config", () => {
      const { result } = renderHook(() => useWaveConfig());

      const newConfig = {
        ...result.current.config,
        overview: {
          type: ApiWaveType.Rank,
          typeSelected: true,
          name: "Direct Update",
          image: new File([""], "direct.jpg", { type: "image/jpeg" }),
        },
      };

      act(() => {
        result.current.replaceConfig(newConfig);
      });

      expect(result.current.config.overview.name).toBe("Direct Update");
      expect(result.current.config.overview.type).toBe(ApiWaveType.Rank);
    });

    it("rebuilds manual privilege tracking from a loaded draft", () => {
      const { result } = renderHook(() => useWaveConfig());
      const loadedConfig = {
        ...result.current.config,
        overview: {
          ...result.current.config.overview,
          type: ApiWaveType.Rank,
        },
        groups: {
          admin: null,
          canView: "draft-view",
          canDrop: "draft-view",
          canVote: "draft-view",
          canChat: "draft-chat-override",
        },
      };

      act(() => {
        result.current.replaceConfig(loadedConfig);
        result.current.onGroupSelect({
          group: { id: "replacement-view" } as ApiGroupFull,
          groupType: CreateWaveGroupConfigType.CAN_VIEW,
        });
      });

      expect(result.current.config.groups).toEqual({
        admin: null,
        canView: "replacement-view",
        canDrop: "replacement-view",
        canVote: "replacement-view",
        canChat: "draft-chat-override",
      });
    });
  });
});
