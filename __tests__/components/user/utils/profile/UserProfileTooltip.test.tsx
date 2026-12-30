import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRouter } from "next/navigation";
import type { ComponentProps, ContextType } from "react";

import { AuthContext } from "@/components/auth/Auth";
import {
  PROFILE_MESSAGE_PREFILL_PARAM,
  useE2eeComposePrefill,
} from "@/components/e2ee/e2eeComposePrefill";
import UserProfileTooltip from "@/components/user/utils/profile/UserProfileTooltip";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import type { CicStatement } from "@/entities/IProfile";
import { STATEMENT_GROUP, STATEMENT_TYPE } from "@/helpers/Types";
import { createDirectMessageWave } from "@/helpers/waves/waves.helpers";
import { useIdentity } from "@/hooks/useIdentity";
import { commonApiFetch } from "@/services/api/common-api";

const mockRequestEngine = jest.fn();
jest.mock("@/config/e2eeEnv", () => ({ isE2eeEnabled: jest.fn() }));
jest.mock("@/components/e2ee/E2eeContext", () => ({
  useE2eeContext: () => ({ requestEngine: mockRequestEngine }),
}));

type TooltipProps = ComponentProps<typeof UserProfileTooltip>;

type CapturedDropAuthorBadgesProps = {
  readonly profile?: {
    readonly handle?: string | null;
  } | null;
  readonly tooltipIdPrefix?: string;
  readonly onArtistPreviewOpen?: TooltipProps["onArtistPreviewOpen"];
};

let capturedDropAuthorBadgesProps: CapturedDropAuthorBadgesProps | null = null;

type UserFollowBtnMockProps = {
  readonly onDirectMessage?: (() => void | Promise<void>) | undefined;
};

const userFollowBtnMock = jest.fn(
  ({ onDirectMessage }: UserFollowBtnMockProps) => (
    <div data-testid="follow-btn">
      {onDirectMessage ? (
        <button
          type="button"
          aria-label="Send direct message"
          onClick={() => {
            void onDirectMessage();
          }}
        >
          DM
        </button>
      ) : null}
    </div>
  )
);

jest.mock("@/components/drops/create/utils/DropPfp", () => ({
  __esModule: true,
  default: () => <div data-testid="pfp" />,
}));

jest.mock("@/components/user/utils/UserFollowBtn", () => ({
  __esModule: true,
  default: (props: unknown) =>
    userFollowBtnMock(props as UserFollowBtnMockProps),
  UserFollowBtnSize: {
    SMALL: "SMALL",
    MEDIUM: "MEDIUM",
  },
}));

jest.mock("@/components/user/utils/UserCICAndLevel", () => ({
  __esModule: true,
  default: ({ level }: { readonly level: number }) => (
    <div data-testid="level">{level}</div>
  ),
  UserCICAndLevelSize: {
    SMALL: "SMALL",
    MEDIUM: "MEDIUM",
  },
}));

jest.mock("@/components/user/utils/stats/UserStatsRow", () => ({
  __esModule: true,
  default: ({
    handle,
    followersCount,
    xtdh,
  }: {
    readonly handle: string;
    readonly followersCount: number;
    readonly xtdh?: number;
  }) => (
    <div
      data-testid="stats-row"
      data-handle={handle}
      data-followers-count={followersCount}
      data-xtdh={xtdh}
    />
  ),
  UserStatsRowSize: {
    SMALL: "SMALL",
    MEDIUM: "MEDIUM",
  },
}));

jest.mock("@/components/user/utils/profile/UserProfileTooltipTopRep", () => ({
  __esModule: true,
  default: () => <div data-testid="top-rep" />,
}));

jest.mock("@/components/waves/drops/DropAuthorBadges", () => ({
  DropAuthorBadges: (props: CapturedDropAuthorBadgesProps) => {
    capturedDropAuthorBadgesProps = props;
    return (
      <div
        data-testid="author-badges"
        data-profile-handle={props.profile?.handle ?? ""}
        data-tooltip-prefix={props.tooltipIdPrefix ?? ""}
      />
    );
  },
}));

jest.mock("@/hooks/useIdentity", () => ({
  useIdentity: jest.fn(),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

jest.mock("@/helpers/waves/waves.helpers", () => ({
  createDirectMessageWave: jest.fn(),
}));

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
}));

const useIdentityMock = useIdentity as jest.Mock;
const commonApiFetchMock = commonApiFetch as jest.Mock;
const createDirectMessageWaveMock = createDirectMessageWave as jest.Mock;
const useRouterMock = useRouter as jest.Mock;

let queryClient: QueryClient;
let mockRouter: { push: jest.Mock; replace: jest.Mock };
let mockProfile: Record<string, unknown>;
let mockStatements: CicStatement[];

const createStatement = (
  overrides: Partial<CicStatement> = {}
): CicStatement => ({
  id: "statement-1",
  profile_id: "profile-1",
  statement_group: STATEMENT_GROUP.GENERAL,
  statement_type: STATEMENT_TYPE.BIO,
  statement_comment: null,
  statement_value: "About Bob",
  crated_at: new Date("2024-01-01T00:00:00.000Z"),
  updated_at: null,
  ...overrides,
});

const renderTooltip = ({
  authOverrides = {},
  tooltipProps = {},
}: {
  readonly authOverrides?: Record<string, unknown>;
  readonly tooltipProps?: Omit<Partial<TooltipProps>, "user">;
} = {}) => {
  const authValue = {
    connectedProfile: { id: "profile-alice", handle: "alice" },
    activeProfileProxy: null,
    setToast: jest.fn(),
    ...authOverrides,
  } as ContextType<typeof AuthContext>;

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <UserProfileTooltip user="bob" {...tooltipProps} />
      </AuthContext.Provider>
    </QueryClientProvider>
  );
};

describe("UserProfileTooltip", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(isE2eeEnabled).mockReturnValue(false);

    capturedDropAuthorBadgesProps = null;
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    mockRouter = {
      push: jest.fn(),
      replace: jest.fn(),
    };
    mockStatements = [];

    mockProfile = {
      id: "profile-1",
      handle: "bob",
      display: "bob",
      pfp: "pfp-url",
      primary_wallet: "0xbob",
      tdh: 1,
      tdh_rate: 2.9,
      xtdh: 7.4,
      xtdh_rate: 9.2,
      level: 2,
      cic: 3,
      rep: 4,
    };

    useRouterMock.mockReturnValue(mockRouter);
    useIdentityMock.mockReturnValue({ profile: mockProfile });

    commonApiFetchMock.mockImplementation(
      async ({ endpoint }: { readonly endpoint: string }) => {
        if (endpoint.includes("/cic/statements")) {
          return mockStatements;
        }
        if (endpoint.includes("/rep/ratings/received")) {
          return { rating_stats: [] };
        }
        if (endpoint.includes("identity-subscriptions/incoming/IDENTITY/")) {
          return { count: 5 };
        }

        return {};
      }
    );
  });

  it("renders badges, stats, and a DM action for another profile", async () => {
    const user = userEvent.setup();

    renderTooltip();

    expect(screen.getByTestId("pfp")).toBeInTheDocument();
    expect(screen.getByTestId("pfp").closest(".tailwind-scope")).toHaveClass(
      "content"
    );
    expect(screen.getByText("bob")).toBeInTheDocument();
    expect(screen.getByTestId("level")).toHaveTextContent("2");
    expect(screen.getByTestId("top-rep")).toBeInTheDocument();

    const badges = screen.getByTestId("author-badges");
    expect(badges).toHaveAttribute("data-profile-handle", "bob");
    expect(badges.getAttribute("data-tooltip-prefix")).toContain(
      "user-profile-tooltip-author-badges-"
    );

    await waitFor(() => {
      expect(commonApiFetchMock).toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: "identity-subscriptions/incoming/IDENTITY/profile-1",
        })
      );
    });

    expect(screen.getByTestId("stats-row")).toHaveAttribute(
      "data-handle",
      "bob"
    );
    // The card shows no xTDH, though the profile has it.
    expect(screen.getByTestId("stats-row")).not.toHaveAttribute("data-xtdh");
    await waitFor(() => {
      expect(screen.getByTestId("stats-row")).toHaveAttribute(
        "data-followers-count",
        "5"
      );
    });
    expect(screen.getByTestId("follow-btn")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Send direct message" })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Send direct message" })
    );

    expect(createDirectMessageWaveMock).not.toHaveBeenCalled();
    expect(mockRequestEngine).toHaveBeenCalledTimes(1);
    const href = new URL(mockRouter.push.mock.calls[0][0], "https://6529.io");
    expect(href.pathname).toBe("/messages/new");
    const navigationId = href.searchParams.get(PROFILE_MESSAGE_PREFILL_PARAM);
    expect(navigationId).toMatch(/^[a-f0-9-]{36}$/);
    const { result } = renderHook(() =>
      useE2eeComposePrefill("profile", navigationId)
    );
    expect(result.current).toEqual({
      navigationId,
      ownerProfileId: "profile-alice",
      people: [
        {
          profileId: "profile-1",
          handle: "bob",
          pfp: "pfp-url",
          wallet: "0xbob",
        },
      ],
      source: "profile",
    });
  });

  it("opens the profile composer when randomUUID is unavailable", async () => {
    const originalCrypto = Object.getOwnPropertyDescriptor(
      globalThis,
      "crypto"
    );
    const getRandomValues = globalThis.crypto.getRandomValues.bind(
      globalThis.crypto
    );
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: { getRandomValues },
    });

    try {
      renderTooltip();
      await userEvent.click(
        screen.getByRole("button", { name: "Send direct message" })
      );

      const href = new URL(mockRouter.push.mock.calls[0][0], "https://6529.io");
      expect(href.pathname).toBe("/messages/new");
      const navigationId = href.searchParams.get(PROFILE_MESSAGE_PREFILL_PARAM);
      const { result } = renderHook(() =>
        useE2eeComposePrefill("profile", navigationId)
      );
      expect(result.current).toMatchObject({
        ownerProfileId: "profile-alice",
        people: [{ profileId: "profile-1" }],
      });
    } finally {
      if (originalCrypto) {
        Object.defineProperty(globalThis, "crypto", originalCrypto);
      } else {
        Reflect.deleteProperty(globalThis, "crypto");
      }
    }
  });

  it("renders the about statement when the bio statement is present", async () => {
    mockStatements = [
      createStatement({ statement_value: "About Bob from CIC" }),
      createStatement({
        id: "statement-2",
        statement_type: STATEMENT_TYPE.WEBSITE,
        statement_value: "https://example.com",
      }),
    ];

    renderTooltip();

    expect(await screen.findByText("About Bob from CIC")).toBeInTheDocument();
  });

  it("does not render the about statement when there is no general bio", async () => {
    mockStatements = [
      createStatement({
        statement_group: STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT,
        statement_value: "@bob",
      }),
      createStatement({
        id: "statement-2",
        statement_type: STATEMENT_TYPE.WEBSITE,
        statement_value: "https://example.com",
      }),
    ];

    renderTooltip();

    await waitFor(() => {
      expect(commonApiFetchMock).toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: "profiles/bob/cic/statements",
        })
      );
    });

    expect(screen.queryByText("@bob")).not.toBeInTheDocument();
    expect(screen.queryByText("https://example.com")).not.toBeInTheDocument();
  });

  it("passes artist preview-open callback to author badges when provided", () => {
    const onArtistPreviewOpen = jest.fn();

    renderTooltip({
      tooltipProps: {
        onArtistPreviewOpen,
      },
    });

    expect(capturedDropAuthorBadgesProps?.onArtistPreviewOpen).toBe(
      onArtistPreviewOpen
    );
  });

  it.each([false, true])(
    "requires a recipient wallet only when encryption is disabled (encryption enabled: %s)",
    (enabled) => {
      jest.mocked(isE2eeEnabled).mockReturnValue(enabled);
      mockProfile["primary_wallet"] = "";
      renderTooltip();

      expect(
        screen.queryAllByRole("button", { name: "Send direct message" })
      ).toHaveLength(enabled ? 1 : 0);
    }
  );

  it("does not render follow or DM actions on your own profile", () => {
    renderTooltip({
      authOverrides: {
        connectedProfile: { handle: "bob" },
      },
    });

    expect(screen.queryByTestId("follow-btn")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Send direct message" })
    ).not.toBeInTheDocument();
  });

  it("does not render the follow action when logged out", () => {
    renderTooltip({
      authOverrides: {
        connectedProfile: null,
      },
    });

    expect(screen.queryByTestId("follow-btn")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Send direct message" })
    ).not.toBeInTheDocument();
  });

  it("hides the DM action when acting through a proxy", () => {
    renderTooltip({
      authOverrides: {
        activeProfileProxy: { id: "proxy-1" },
      },
    });

    expect(screen.getByTestId("follow-btn")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Send direct message" })
    ).not.toBeInTheDocument();
  });
});
