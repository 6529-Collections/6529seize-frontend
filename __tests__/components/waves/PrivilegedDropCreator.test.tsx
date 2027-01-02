import { render, screen, waitFor } from "@testing-library/react";
import React from "react";
import PrivilegedDropCreator, {
  DropMode,
} from "@/components/waves/PrivilegedDropCreator";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { ChatRestriction, useDropPrivileges } from "@/hooks/useDropPriviledges";
import { ActiveDropAction } from "@/types/dropInteractionTypes";
import {
  useWaveEligibility,
  WaveEligibilityProvider,
} from "@/contexts/wave/WaveEligibilityContext";

const mockInvalidateQueries = jest.fn(() => Promise.resolve());
type ProfileSetupVisibilityInput = {
  readonly address?: string | null | undefined;
  readonly connectedProfileHandle?: string | null | undefined;
  readonly fetchingProfile?: boolean | undefined;
  readonly hasValidWalletAuth?: boolean | undefined;
};
type DropPlaceholderMockProps = {
  readonly type: "chat" | "submission" | "both" | "profile-check" | "suspended";
  readonly profileSetupHref?: string | undefined;
  readonly canReply?: boolean | undefined;
};
type MockAuthState = {
  readonly connectedProfile?:
    | {
        readonly handle?: string | null | undefined;
        readonly id?: string | undefined;
      }
    | null
    | undefined;
  readonly activeProfileProxy?: object | null | undefined;
  readonly fetchingProfile?: boolean | undefined;
};
type TestWave = Pick<
  React.ComponentProps<typeof PrivilegedDropCreator>["wave"],
  "id" | "chat" | "participation" | "metrics"
>;
type EligibilitySnapshot = ReturnType<
  ReturnType<typeof useWaveEligibility>["getEligibility"]
>;

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    invalidateQueries: mockInvalidateQueries,
  }),
}));
jest.mock("@/hooks/useDropPriviledges", () => ({
  useDropPrivileges: jest.fn(),
  ChatRestriction: { SLOW_MODE: "SLOW_MODE" },
}));
const mockWritesPaused = jest.fn((_kind?: string) => false);
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWavesWritesPaused: (kind?: string) => mockWritesPaused(kind),
  useWaveMovedToChain: () => false,
}));
const mockUsePublicProfileModerationStatus = jest.fn(
  (_profileId?: string | null) => ({
    isError: false,
    isLoading: false,
    isSuspended: false,
  })
);
jest.mock(
  "@/hooks/content-moderation/usePublicProfileModerationStatus",
  () => ({
    usePublicProfileModerationStatus: (profileId: string | null | undefined) =>
      mockUsePublicProfileModerationStatus(profileId),
  })
);
let mockAuthRole: string | null | undefined;
jest.mock("@/components/auth/auth-session-scope", () => ({
  ...jest.requireActual("@/components/auth/auth-session-scope"),
  getAuthSessionRole: () => mockAuthRole,
}));
const mockUseAuth = jest.fn<MockAuthState, []>(() => ({}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => mockUseAuth(),
}));
let mockConnectionState = "connected";
const mockUseSeizeConnectContext = jest.fn(() => ({
  address: undefined,
  hasValidWalletAuth: false,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    ...mockUseSeizeConnectContext(),
    connectionState: mockConnectionState,
  }),
}));
jest.mock("@/components/user/utils/set-up-profile/UserSetUpProfileCta", () => ({
  __esModule: true,
  getProfileSetupHref: ({
    address,
    chainIdentityActive,
  }: {
    readonly address: string | undefined;
    readonly chainIdentityActive: boolean;
  }) => {
    if (chainIdentityActive) {
      return "/network/identity";
    }
    return address ? `/${address.toLowerCase()}` : undefined;
  },
  shouldShowUserSetUpProfileCta: ({
    address,
    connectedProfileHandle,
    fetchingProfile,
    hasValidWalletAuth,
  }: ProfileSetupVisibilityInput) =>
    Boolean(
      !fetchingProfile &&
      hasValidWalletAuth !== false &&
      !connectedProfileHandle &&
      address
    ),
}));
jest.mock("@/components/waves/DropPlaceholder", () => ({
  __esModule: true,
  default: (props: DropPlaceholderMockProps) => (
    <div
      data-testid="placeholder"
      data-type={props.type}
      data-profile-setup-href={props.profileSetupHref ?? ""}
      data-can-reply={String(props.canReply ?? false)}
    />
  ),
}));
jest.mock("@/components/waves/CreateDrop", () => ({
  __esModule: true,
  default: () => <div data-testid="create" />,
}));

const mockPriv = useDropPrivileges as jest.Mock;
const wave: TestWave = {
  id: "wave-1",
  chat: { authenticated_user_eligible: true, enabled: true },
  participation: { authenticated_user_eligible: true },
  metrics: {},
};

const renderPrivilegedDropCreator = (
  props: Partial<React.ComponentProps<typeof PrivilegedDropCreator>> = {}
) =>
  render(
    <WaveEligibilityProvider>
      <PrivilegedDropCreator
        activeDrop={null}
        onCancelReplyQuote={() => {}}
        onDropAddedToQueue={() => {}}
        wave={
          wave as React.ComponentProps<typeof PrivilegedDropCreator>["wave"]
        }
        dropId={null}
        fixedDropMode={DropMode.CHAT}
        {...props}
      />
    </WaveEligibilityProvider>
  );

const EligibilityProbe = ({
  waveId,
  onEligibility,
}: {
  readonly waveId: string;
  readonly onEligibility: (eligibility: EligibilitySnapshot) => void;
}) => {
  const { getEligibility } = useWaveEligibility();

  React.useEffect(() => {
    onEligibility(getEligibility(waveId));
  }, [getEligibility, onEligibility, waveId]);

  return null;
};

describe("PrivilegedDropCreator", () => {
  beforeEach(() => {
    mockConnectionState = "connected";
    mockPriv.mockReset();
    mockInvalidateQueries.mockClear();
    mockUsePublicProfileModerationStatus.mockReturnValue({
      isError: false,
      isLoading: false,
      isSuspended: false,
    });
    mockUseAuth.mockReturnValue({
      connectedProfile: undefined,
      activeProfileProxy: undefined,
      fetchingProfile: false,
    });
    mockUseSeizeConnectContext.mockReturnValue({
      address: undefined,
      hasValidWalletAuth: false,
    });
  });

  it.each(["initializing", "connecting"])(
    "shows a profile check while %s without a sign-in prompt",
    (state) => {
      mockConnectionState = state;
      mockPriv.mockReturnValue({ canChat: false, canSubmit: false });
      renderPrivilegedDropCreator();
      expect(screen.getByTestId("placeholder")).toHaveAttribute(
        "data-type",
        "profile-check"
      );
      expect(screen.getByTestId("placeholder")).toHaveAttribute(
        "data-profile-setup-href",
        ""
      );
      expect(screen.queryByTestId("create")).not.toBeInTheDocument();
    }
  );

  it("shows both placeholder when both restricted", () => {
    mockPriv.mockReturnValue({
      submissionRestriction: "SUB",
      chatRestriction: "CHAT",
    });
    renderPrivilegedDropCreator({ fixedDropMode: DropMode.BOTH });
    expect(screen.getByTestId("placeholder")).toHaveAttribute(
      "data-type",
      "both"
    );
  });

  it("shows chat placeholder when chat restricted", () => {
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: "CHAT",
    });
    renderPrivilegedDropCreator();
    expect(screen.getByTestId("placeholder")).toHaveAttribute(
      "data-type",
      "chat"
    );
  });

  it("shows submission placeholder when submission restricted", () => {
    mockPriv.mockReturnValue({
      submissionRestriction: "SUB",
      chatRestriction: null,
    });
    renderPrivilegedDropCreator({ fixedDropMode: DropMode.PARTICIPATION });
    expect(screen.getByTestId("placeholder")).toHaveAttribute(
      "data-type",
      "submission"
    );
  });

  it("pauses submissions until entries open on the 6529 Network", () => {
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: null,
    });
    // After the switch-on, entries open there while other writes stay closed.
    mockWritesPaused.mockImplementation((kind) => kind === undefined);
    renderPrivilegedDropCreator({ fixedDropMode: DropMode.BOTH });
    expect(mockPriv).toHaveBeenLastCalledWith(
      expect.objectContaining({ submissionsPaused: false })
    );

    // From the freeze until then, they are paused.
    mockWritesPaused.mockImplementation(() => true);
    renderPrivilegedDropCreator({ fixedDropMode: DropMode.BOTH });
    expect(mockPriv).toHaveBeenLastCalledWith(
      expect.objectContaining({ submissionsPaused: true })
    );
    mockWritesPaused.mockImplementation(() => false);
  });

  it("renders CreateDrop when allowed", () => {
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: null,
    });
    renderPrivilegedDropCreator({ fixedDropMode: DropMode.BOTH });
    expect(screen.getByTestId("create")).toBeInTheDocument();
  });

  it.each([
    {
      name: "native below limit",
      native: true,
      count: 1,
      waveCount: 99,
      blocked: false,
    },
    {
      name: "native at limit",
      native: true,
      count: 3,
      waveCount: 0,
      blocked: true,
    },
    {
      name: "native unknown count",
      native: true,
      count: null,
      waveCount: 99,
      blocked: false,
    },
    {
      name: "native absent count",
      native: true,
      count: undefined,
      waveCount: 99,
      blocked: false,
    },
    {
      name: "legacy below limit",
      native: false,
      count: null,
      waveCount: 1,
      blocked: false,
    },
    {
      name: "legacy at limit",
      native: false,
      count: null,
      waveCount: 3,
      blocked: true,
    },
  ])(
    "uses the correct creator capacity for $name",
    ({ native, count, waveCount, blocked }) => {
      mockPriv.mockImplementation(
        jest.requireActual<typeof import("@/hooks/useDropPriviledges")>(
          "@/hooks/useDropPriviledges"
        ).useDropPrivileges
      );
      mockUseAuth.mockReturnValue({
        connectedProfile: { id: "artist", handle: "artist" },
      });
      const targetWave = {
        ...wave,
        participation: {
          ...wave.participation,
          no_of_applications_allowed_per_participant: 3,
        },
        metrics: { ...wave.metrics, your_participation_drops_count: waveCount },
        ...(native
          ? {
              competition: {
                wave_id: wave.id,
                your_active_entries_count: count,
              },
            }
          : {}),
      };
      renderPrivilegedDropCreator({
        fixedDropMode: DropMode.PARTICIPATION,
        wave: targetWave as React.ComponentProps<
          typeof PrivilegedDropCreator
        >["wave"],
      });
      if (blocked) {
        expect(screen.getByTestId("placeholder")).toHaveAttribute(
          "data-type",
          "submission"
        );
        expect(screen.queryByTestId("create")).not.toBeInTheDocument();
      } else {
        expect(screen.getByTestId("create")).toBeInTheDocument();
        expect(screen.queryByTestId("placeholder")).not.toBeInTheDocument();
      }
    }
  );

  describe("open replies", () => {
    const replyOnlyWave = {
      ...wave,
      chat: {
        authenticated_user_eligible: false,
        enabled: true,
        replies: {
          open: true,
          collapsed: true,
          authenticated_user_eligible: true,
          authenticated_user_can_delete: false,
        },
      },
    } as React.ComponentProps<typeof PrivilegedDropCreator>["wave"];

    it("opens the chat composer while replying", () => {
      mockPriv.mockReturnValue({
        submissionRestriction: null,
        chatRestriction: null,
      });
      renderPrivilegedDropCreator({
        wave: replyOnlyWave,
        activeDrop: {
          action: ActiveDropAction.REPLY,
          drop: { id: "drop-1" } as never,
          partId: 1,
        },
      });

      expect(mockPriv).toHaveBeenCalledWith(
        expect.objectContaining({ canChat: true })
      );
      expect(screen.getByTestId("create")).toBeInTheDocument();
    });

    it("keeps new drops limited to chat members", () => {
      mockPriv.mockReturnValue({
        submissionRestriction: null,
        chatRestriction: "NO_PERMISSION",
      });
      renderPrivilegedDropCreator({ wave: replyOnlyWave });

      expect(mockPriv).toHaveBeenCalledWith(
        expect.objectContaining({ canChat: false })
      );
      expect(screen.getByTestId("placeholder")).toHaveAttribute(
        "data-can-reply",
        "true"
      );
    });

    it("does not offer replies when the wave keeps them closed", () => {
      mockPriv.mockReturnValue({
        submissionRestriction: null,
        chatRestriction: "NO_PERMISSION",
      });
      renderPrivilegedDropCreator({
        wave: {
          ...replyOnlyWave,
          chat: {
            ...replyOnlyWave.chat,
            replies: {
              open: false,
              collapsed: false,
              authenticated_user_eligible: false,
              authenticated_user_can_delete: false,
            },
          },
        },
        activeDrop: {
          action: ActiveDropAction.REPLY,
          drop: { id: "drop-1" } as never,
          partId: 1,
        },
      });

      expect(mockPriv).toHaveBeenCalledWith(
        expect.objectContaining({ canChat: false })
      );
      expect(screen.getByTestId("placeholder")).toHaveAttribute(
        "data-can-reply",
        "false"
      );
    });
  });

  it("replaces the composer while posting access is being checked", () => {
    mockUseAuth.mockReturnValue({
      connectedProfile: { handle: "alice", id: "profile-1" },
      activeProfileProxy: null,
      fetchingProfile: false,
    });
    mockUsePublicProfileModerationStatus.mockReturnValue({
      isError: false,
      isLoading: true,
      isSuspended: false,
    });
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: null,
    });

    renderPrivilegedDropCreator();

    expect(screen.getByTestId("placeholder")).toHaveAttribute(
      "data-type",
      "profile-check"
    );
    expect(screen.queryByTestId("create")).not.toBeInTheDocument();
    expect(mockUsePublicProfileModerationStatus).toHaveBeenCalledWith(
      "profile-1"
    );
  });

  it("replaces the composer for a suspended profile", () => {
    mockUseAuth.mockReturnValue({
      connectedProfile: { handle: "alice", id: "profile-1" },
      activeProfileProxy: null,
      fetchingProfile: false,
    });
    mockUsePublicProfileModerationStatus.mockReturnValue({
      isError: false,
      isLoading: false,
      isSuspended: true,
    });
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: null,
    });

    renderPrivilegedDropCreator();

    expect(screen.getByTestId("placeholder")).toHaveAttribute(
      "data-type",
      "suspended"
    );
    expect(screen.queryByTestId("create")).not.toBeInTheDocument();
  });

  it("keeps the backend authoritative when the status lookup fails", () => {
    mockUseAuth.mockReturnValue({
      connectedProfile: { handle: "alice", id: "profile-1" },
      activeProfileProxy: null,
      fetchingProfile: false,
    });
    mockUsePublicProfileModerationStatus.mockReturnValue({
      isError: true,
      isLoading: false,
      isSuspended: false,
    });
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: null,
    });

    renderPrivilegedDropCreator();

    expect(screen.getByTestId("create")).toBeInTheDocument();
  });

  it("passes needs profile state for connected wallets without a profile", () => {
    mockUseSeizeConnectContext.mockReturnValue({
      address: "0xabc",
      hasValidWalletAuth: true,
    });
    mockPriv.mockReturnValue({
      submissionRestriction: "SUB",
      chatRestriction: "CHAT",
    });

    renderPrivilegedDropCreator({ fixedDropMode: DropMode.BOTH });

    expect(mockPriv).toHaveBeenCalledWith(
      expect.objectContaining({
        isLoggedIn: false,
        needsProfile: true,
      })
    );
    expect(screen.getByTestId("placeholder")).toHaveAttribute(
      "data-profile-setup-href",
      "/0xabc"
    );
  });

  it("does not request profile setup while the profile is loading", () => {
    mockUseAuth.mockReturnValue({
      connectedProfile: undefined,
      activeProfileProxy: undefined,
      fetchingProfile: true,
    });
    mockUseSeizeConnectContext.mockReturnValue({
      address: "0xabc",
      hasValidWalletAuth: true,
    });
    mockPriv.mockReturnValue({
      submissionRestriction: "SUB",
      chatRestriction: "CHAT",
    });

    renderPrivilegedDropCreator({ fixedDropMode: DropMode.BOTH });

    expect(mockPriv).toHaveBeenCalledWith(
      expect.objectContaining({
        isLoggedIn: true,
        needsProfile: false,
      })
    );
    expect(screen.getByTestId("placeholder")).toHaveAttribute(
      "data-type",
      "profile-check"
    );
    expect(screen.queryByTestId("create")).not.toBeInTheDocument();
  });

  it("keeps proxy sessions out of the profile setup path", () => {
    mockUseAuth.mockReturnValue({
      connectedProfile: undefined,
      activeProfileProxy: { created_by: { handle: "proxy" } },
      fetchingProfile: false,
    });
    mockUseSeizeConnectContext.mockReturnValue({
      address: "0xabc",
      hasValidWalletAuth: true,
    });
    mockPriv.mockReturnValue({
      submissionRestriction: "SUB",
      chatRestriction: "CHAT",
    });

    renderPrivilegedDropCreator({ fixedDropMode: DropMode.BOTH });

    expect(mockPriv).toHaveBeenCalledWith(
      expect.objectContaining({
        isProxy: true,
        needsProfile: false,
      })
    );
    expect(screen.getByTestId("placeholder")).toHaveAttribute(
      "data-profile-setup-href",
      ""
    );
  });

  it("treats a token acting for another profile as a proxy session", () => {
    mockAuthRole = "delegating-profile";
    mockUseAuth.mockReturnValue({
      connectedProfile: { id: "own-profile", handle: "me" },
      activeProfileProxy: null,
      fetchingProfile: false,
    });
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: null,
    });

    try {
      renderPrivilegedDropCreator();
      expect(mockPriv).toHaveBeenCalledWith(
        expect.objectContaining({ isProxy: true })
      );

      mockPriv.mockClear();
      mockAuthRole = "own-profile";
      renderPrivilegedDropCreator();
      expect(mockPriv).toHaveBeenCalledWith(
        expect.objectContaining({ isProxy: false })
      );
    } finally {
      mockAuthRole = undefined;
    }
  });

  it("keeps chat composer visible during slow mode cooldown", () => {
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: ChatRestriction.SLOW_MODE,
    });
    renderPrivilegedDropCreator();
    expect(screen.getByTestId("create")).toBeInTheDocument();
    expect(screen.queryByTestId("placeholder")).not.toBeInTheDocument();
  });

  it("writes slow mode chat restriction to wave eligibility context", async () => {
    const onEligibility = jest.fn();
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: ChatRestriction.SLOW_MODE,
    });

    render(
      <WaveEligibilityProvider>
        <PrivilegedDropCreator
          activeDrop={null}
          onCancelReplyQuote={() => {}}
          onDropAddedToQueue={() => {}}
          wave={
            wave as React.ComponentProps<typeof PrivilegedDropCreator>["wave"]
          }
          dropId={null}
          fixedDropMode={DropMode.CHAT}
        />
        <EligibilityProbe waveId={wave.id} onEligibility={onEligibility} />
      </WaveEligibilityProvider>
    );

    await waitFor(() =>
      expect(onEligibility).toHaveBeenLastCalledWith(
        expect.objectContaining({
          authenticated_user_chat_restriction: ChatRestriction.SLOW_MODE,
        })
      )
    );
  });

  it("invalidates the wave when the slow mode expiry callback fires", () => {
    mockPriv.mockReturnValue({
      submissionRestriction: null,
      chatRestriction: null,
    });
    renderPrivilegedDropCreator();

    const privilegesInput = mockPriv.mock.calls[0][0];
    privilegesInput.onSlowModeCooldownExpired();

    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE, { wave_id: "wave-1" }],
    });
  });
});
