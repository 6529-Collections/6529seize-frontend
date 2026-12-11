import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { UserPageXtdhGrantListItem } from "@/components/user/xtdh/granted-list/subcomponents/UserPageXtdhGrantListItem";
import type { ApiXTdhGrantsPage } from "@/generated/models/ApiXTdhGrantsPage";
import { ApiXTdhGrantStatus } from "@/generated/models/ApiXTdhGrantStatus";
import { ApiXTdhGrantTargetChain } from "@/generated/models/ApiXTdhGrantTargetChain";
import { ApiXTdhGrantTargetTokenMode } from "@/generated/models/ApiXTdhGrantTargetTokenMode";
import { useContractOverviewQuery } from "@/hooks/useAlchemyNftQueries";
import type { ContractOverview } from "@/types/nft";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";

jest.mock("@/hooks/useAlchemyNftQueries", () => ({
  useContractOverviewQuery: jest.fn(),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn().mockReturnValue({ setToast: jest.fn() }),
}));

const mockCommonApiPost = jest.fn().mockResolvedValue({});

jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiPost: (...args: unknown[]) => mockCommonApiPost(...args),
}));

// Removed mock for ReactQueryWrapper

type Grant = ApiXTdhGrantsPage["data"][number];

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

const mockContract: ContractOverview = {
  address: "0x1234567890abcdef1234567890abcdef12345678",
  name: "CRYPTOPUNKS",
  imageUrl: null,
};

const mockedUseContractOverviewQuery =
  useContractOverviewQuery as jest.MockedFunction<
    typeof useContractOverviewQuery
  >;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

const mockReactQueryWrapperContext = {
  invalidateIdentityTdhStats: jest.fn(),
  // Add other required properties if needed, or cast to any if strict type checking allows
} as unknown as React.ContextType<typeof ReactQueryWrapperContext>;

const renderWithProviders = (ui: React.ReactNode) => {
  return render(
    <QueryClientProvider client={queryClient}>
      <ReactQueryWrapperContext.Provider value={mockReactQueryWrapperContext}>
        {ui}
      </ReactQueryWrapperContext.Provider>
    </QueryClientProvider>
  );
};

describe("UserPageXtdhGrantListItem", () => {
  beforeEach(() => {
    mockedUseContractOverviewQuery.mockReturnValue({
      data: mockContract,
      isError: false,
      isLoading: false,
    } as unknown as ReturnType<typeof useContractOverviewQuery>);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("renders error details when provided", () => {
    const grant = createGrant({
      error_details: "Token grant failed because the snapshot already expired.",
    });

    renderWithProviders(
      <UserPageXtdhGrantListItem grant={grant} isSelf={true} />
    );

    expect(screen.getByText("Error details")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Token grant failed because the snapshot already expired."
      )
    ).toBeInTheDocument();
  });

  it("omits the error details panel when the API returns only whitespace", () => {
    const grant = createGrant({
      error_details: "   ",
    });

    renderWithProviders(
      <UserPageXtdhGrantListItem grant={grant} isSelf={true} />
    );

    expect(screen.queryByText("Error details")).not.toBeInTheDocument();
  });

  it("shows validity window labels for grants that start immediately and never expire", () => {
    const grant = createGrant({
      valid_from: null,
      valid_to: null,
    });

    renderWithProviders(
      <UserPageXtdhGrantListItem grant={grant} isSelf={true} />
    );

    expect(screen.getByText("Valid from")).toBeInTheDocument();
    expect(screen.getByText("Immediately")).toBeInTheDocument();
    expect(screen.queryByText("Expires")).not.toBeInTheDocument();
    expect(screen.queryByText("Last grant")).not.toBeInTheDocument();
  });

  it("shows 'Last grant' and adjusted date when valid_to is present", () => {
    const validTo = new Date("2025-12-04T12:00:00Z").getTime();
    const grant = createGrant({
      valid_from: Date.now(),
      valid_to: validTo,
    });

    renderWithProviders(
      <UserPageXtdhGrantListItem grant={grant} isSelf={true} />
    );

    // Should show "Last grant"
    expect(screen.getByText("Last grant")).toBeInTheDocument();
    // The last xTDH run that credits the grant: 00:00 UTC on valid_to's date.
    expect(screen.getByText("Dec 4, 2025, 00:00 UTC")).toHaveAttribute(
      "dateTime",
      "2025-12-04T00:00:00.000Z"
    );
  });

  it.each([
    { state: "a running grant", endsInDays: 3, offersStop: true },
    {
      state: "a grant whose end date has passed",
      endsInDays: -3,
      offersStop: false,
    },
  ])("offers Stop on $state: $offersStop", ({ endsInDays, offersStop }) => {
    const grant = createGrant({
      status: ApiXTdhGrantStatus.Granted,
      valid_from: Date.now() - 10 * DAY,
      valid_to: Date.now() + endsInDays * DAY,
    });
    renderWithProviders(
      <UserPageXtdhGrantListItem grant={grant} isSelf={true} />
    );

    // Stop sends now as the end date, which the API refuses once the grant's
    // own end date has passed. Revoke stays.
    expect(screen.queryByRole("button", { name: "Stop Grant" }) !== null).toBe(
      offersStop
    );
    expect(
      screen.getByRole("button", { name: "Revoke Grant" })
    ).toBeInTheDocument();
  });

  it.each([
    {
      state: "a pending grant with no end date",
      dates: { valid_from: null, valid_to: null, created_at: NOW - DAY },
      sends: NOW - DAY,
    },
    {
      state: "a pending grant whose end date has passed",
      dates: {
        valid_from: null,
        valid_to: NOW - DAY,
        created_at: NOW - 3 * DAY,
      },
      sends: NOW - 3 * DAY,
    },
    {
      state: "a pending grant made with an end date already past",
      dates: {
        valid_from: null,
        valid_to: NOW - 2 * DAY,
        created_at: NOW - DAY,
      },
      sends: NOW - 2 * DAY - 1,
    },
    {
      state: "a running grant",
      dates: {
        valid_from: NOW - 5 * DAY,
        valid_to: NOW + DAY,
        created_at: NOW - 6 * DAY,
      },
      sends: NOW - 5 * DAY,
    },
  ])(
    "revokes $state with an end date the API takes",
    async ({ dates, sends }) => {
      const user = userEvent.setup();
      const grant = createGrant({
        status:
          dates.valid_from === null
            ? ApiXTdhGrantStatus.Pending
            : ApiXTdhGrantStatus.Granted,
        ...dates,
      });
      renderWithProviders(
        <UserPageXtdhGrantListItem grant={grant} isSelf={true} />
      );

      await user.click(screen.getByRole("button", { name: "Revoke Grant" }));
      const confirm = screen.getAllByRole("button", { name: "Revoke Grant" });
      await user.click(confirm.at(-1)!);

      await waitFor(() => expect(mockCommonApiPost).toHaveBeenCalledTimes(1));
      const validTo = mockCommonApiPost.mock.calls[0][0].body.valid_to;
      expect(apiTakesRevoke(grant, validTo, Date.now())).toBe(true);
      expect(validTo).toBe(sends);
    }
  );
});

/**
 * The API's rule for a grant update: the new end date is earlier than the
 * current one, and a revoke inserts no replacement grant, which the API adds
 * when the new end is more than a day after the start (or after now, for a
 * grant with no start).
 */
function apiTakesRevoke(grant: Grant, validTo: number, now: number): boolean {
  const earlier = grant.valid_to === null || validTo < grant.valid_to;
  const replaces =
    grant.valid_from === null
      ? validTo - now > DAY
      : validTo - grant.valid_from > DAY;
  return earlier && !replaces;
}

function createGrant(overrides: Partial<Grant> = {}): Grant {
  return {
    id: "grant-1",
    grantor: createGrantor(),
    target_chain: ApiXTdhGrantTargetChain.EthereumMainnet,
    target_contract: "0x1234567890abcdef1234567890abcdef12345678",
    target_token_mode: ApiXTdhGrantTargetTokenMode.Include,
    target_tokens_count: 0,
    target_collection_name: null,
    created_at: Date.now(),
    updated_at: Date.now(),
    valid_from: null,
    valid_to: null,
    rate: 123,
    error_details: null,
    status: ApiXTdhGrantStatus.Failed,
    is_irrevocable: false,
    total_granted: 1000,
    ...overrides,
  };
}

function createGrantor(): Grant["grantor"] {
  return {
    id: "profile-1",
    handle: "0x6529",
    pfp: null,
    banner1_color: null,
    banner2_color: null,
    cic: 0,
    rep: 0,
    tdh: 0,
    tdh_rate: 0,
    level: 0,
    primary_address: "0x1234567890abcdef1234567890abcdef12345678",
    subscribed_actions: [],
    archived: false,
    active_main_stage_submission_ids: [],
    winner_main_stage_drop_ids: [],
    xtdh: 0,
    xtdh_rate: 0,
  };
}
