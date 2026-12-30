import {
  type ApiModerationReviewCase,
  ApiModerationReviewCaseSubjectTypeEnum,
  ApiModerationReviewCaseCheckOutcomeEnum,
} from "@/generated/models/ApiModerationReviewCase";
let mockConnectionState = "connected";
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ connectionState: mockConnectionState }),
}));
import {
  fetchModerationChecks,
  fetchModerationCounts,
  fetchModerationReviewCases,
} from "@/services/api/moderation-checks-api";
import BlockActivityFeed from "@/app/content-moderation/BlockActivityFeed";
import ContentModerationPageClient from "@/app/content-moderation/page.client";
import {
  type ApiContentModerationBlockActivityItem,
  ApiContentModerationBlockActivityItemActionEnum,
} from "@/generated/models/ApiContentModerationBlockActivityItem";
import type { ApiContentModerationQueueItem } from "@/generated/models/ApiContentModerationQueueItem";
import { ApiContentModerationRecommendation } from "@/generated/models/ApiContentModerationRecommendation";
import { ApiContentModerationReportReason } from "@/generated/models/ApiContentModerationReportReason";
import { ApiContentModerationReportStatus } from "@/generated/models/ApiContentModerationReportStatus";
import { ApiDropModerationStatus } from "@/generated/models/ApiDropModerationStatus";
import { ApiModeratedProfileStatus } from "@/generated/models/ApiModeratedProfileStatus";
import {
  fetchContentModerationBlockActivity,
  fetchContentModerationQueue,
  fetchSuspendedModerationProfiles,
} from "@/services/api/content-moderation-api";
import { BLOCK_ACTIVITY_QUERY_KEY } from "@/services/content-moderation/content-moderation-query";
import { fetchE2eeReports } from "@/services/api/e2ee-reports-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  render as renderUi,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  PathnameContext,
  SearchParamsContext,
} from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { useEffect, useState, type ReactNode } from "react";

// Supply Next's pathname context and model its native-history integration.
function NavigationTestProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [pathname, setPathname] = useState(globalThis.location.pathname);
  useEffect(() => {
    const updatePathname = () => setPathname(globalThis.location.pathname);
    const originalPushState = globalThis.history.pushState.bind(
      globalThis.history
    );
    const pushState = jest
      .spyOn(globalThis.history, "pushState")
      .mockImplementation((...args) => {
        originalPushState(...args);
        updatePathname();
      });
    globalThis.addEventListener("popstate", updatePathname);
    return () => {
      pushState.mockRestore();
      globalThis.removeEventListener("popstate", updatePathname);
    };
  }, []);
  return (
    <SearchParamsContext.Provider
      value={new URLSearchParams(globalThis.location.search)}
    >
      <PathnameContext.Provider value={pathname}>
        {children}
      </PathnameContext.Provider>
    </SearchParamsContext.Provider>
  );
}

function render(ui: ReactNode) {
  return renderUi(ui, { wrapper: NavigationTestProvider });
}

let mockFetchingProfile = false;
let mockCanModerate = true;
let mockOpenReportCount = 51;
let mockReviewCaseCount = 51;
let mockAccessState = "success";
const mockRefetchAccess = jest.fn();
let mockProfileId: string | null = "moderator-1";
let mockActiveProfileProxy: { id: string } | null = null;
let mockBlockActivityIntersection: ((isIntersecting: boolean) => void) | null =
  null;

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    connectedProfile: mockProfileId === null ? null : { id: mockProfileId },
    activeProfileProxy: mockActiveProfileProxy,
    isDirectProfileSession: mockActiveProfileProxy === null,
    fetchingProfile: mockFetchingProfile,
    setToast: jest.fn(),
  }),
}));

jest.mock("@/hooks/content-moderation/useContentModeratorAccess", () => ({
  useContentModeratorAccess: () => ({
    data: {
      moderator: mockCanModerate,
      has_open_reports: true,
      open_report_count: mockOpenReportCount,
      needs_review_count: mockReviewCaseCount,
      resolved_report_count: 0,
      suspended_profile_count: 0,
    },
    isError: mockAccessState === "error",
    isLoading: mockAccessState === "retrying",
    isFetching: mockAccessState === "retrying",
    isFetched: true,
    isSuccess: mockAccessState === "success",
    refetch: mockRefetchAccess,
  }),
}));

jest.mock("@/components/content-moderation/ContentModerationNoAccess", () => ({
  __esModule: true,
  default: () => <p>No moderator access</p>,
}));

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

jest.mock("@/hooks/useIntersectionObserver", () => ({
  useIntersectionObserver: (callback: (isIntersecting: boolean) => void) => {
    mockBlockActivityIntersection = callback;
    return { current: null };
  },
}));

jest.mock("@/services/api/content-moderation-api", () => ({
  decideModeratedDrop: jest.fn(),
  fetchContentModerationBlockActivity: jest.fn(),
  fetchContentModerationQueue: jest.fn(),
  fetchSuspendedModerationProfiles: jest.fn(),
  setModeratedProfileStatus: jest.fn(),
}));

jest.mock("@/services/api/e2ee-reports-api", () => ({
  fetchE2eeReports: jest.fn(async () => ({
    items: [],
    next_before: null,
    next_before_id: null,
  })),
  fetchE2eeReport: jest.fn(),
  setE2eeReportHold: jest.fn(),
}));

jest.mock("@/services/api/moderation-checks-api", () => ({
  fetchModerationCounts: jest.fn(async () => ({
    needs_review: 0,
    quarantined: 0,
    rejected_today: 0,
    evaluator_failures_today: 0,
  })),
  fetchModerationReviewCases: jest.fn(async () => ({
    items: [],
    next_cursor: null,
  })),
  fetchModerationChecks: jest.fn(async () => ({
    items: [],
    next_cursor: null,
  })),
}));
jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} />
  ),
}));

const mockFetchContentModerationQueue =
  fetchContentModerationQueue as jest.MockedFunction<
    typeof fetchContentModerationQueue
  >;
const mockFetchContentModerationBlockActivity =
  fetchContentModerationBlockActivity as jest.MockedFunction<
    typeof fetchContentModerationBlockActivity
  >;

const createQueueItem = (index: number): ApiContentModerationQueueItem => ({
  id: `report-${index}`,
  drop_id: `drop-${index}`,
  drop_deleted: false,
  reporter_profile_id: `reporter-${index}`,
  reporter_handle: `reporter${index}`,
  reporter_pfp: null,
  author_profile_id: `author-${index}`,
  author_handle: `author${index}`,
  author_pfp: null,
  author_status: ApiModeratedProfileStatus.Active,
  reason: ApiContentModerationReportReason.Other,
  content_snapshot: {
    wave_id: "wave-1",
    parts: [{ content: `content-${index}` }],
  },
  status: ApiContentModerationReportStatus.ResolvedAllowed,
  created_at: Date.UTC(2026, 7, 24, 10, index % 60),
  report_count: 1,
  cursor: `cursor-${index}`,
  moderation: { status: ApiDropModerationStatus.Visible, can_view: true },
  history: [],
});

const createBlockActivityItem = (
  index: number
): ApiContentModerationBlockActivityItem => ({
  id: `block-${index}`,
  action:
    index % 2 === 0
      ? ApiContentModerationBlockActivityItemActionEnum.Unblocked
      : ApiContentModerationBlockActivityItemActionEnum.Blocked,
  blocker_profile_id: `blocker-${index}`,
  blocker_handle: `blocker${index}`,
  blocker_pfp: null,
  blocked_profile_id: `blocked-${index}`,
  blocked_handle: `blocked${index}`,
  blocked_pfp: null,
  created_at: Date.UTC(2026, 8, 2, 10, index % 60),
  cursor: `block-cursor-${index}`,
});

describe("ContentModerationPageClient pagination", () => {
  beforeEach(() => {
    mockConnectionState = "connected";
    jest.clearAllMocks();
    mockFetchContentModerationQueue.mockReset();
    mockFetchContentModerationBlockActivity.mockReset();
    globalThis.history.replaceState(null, "", "/content-moderation");
    jest.mocked(fetchSuspendedModerationProfiles).mockResolvedValue([]);
    mockFetchingProfile = false;
    mockCanModerate = true;
    mockOpenReportCount = 51;
    mockReviewCaseCount = 51;
    jest
      .mocked(fetchModerationReviewCases)
      .mockReset()
      .mockResolvedValue({ items: [], next_cursor: null });
    jest
      .mocked(fetchModerationChecks)
      .mockReset()
      .mockResolvedValue({ items: [], next_cursor: null });
    jest.mocked(fetchModerationCounts).mockReset().mockResolvedValue({
      needs_review: 0,
      quarantined: 0,
      rejected_today: 0,
      evaluator_failures_today: 0,
    });
    mockAccessState = "success";
    mockProfileId = "moderator-1";
    mockActiveProfileProxy = null;
    mockBlockActivityIntersection = null;
  });

  function renderReviewQueue(
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  ) {
    return render(
      <QueryClientProvider client={client}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
  }

  function caseFixture(
    index = 1,
    overrides: Partial<ApiModerationReviewCase> = {}
  ): ApiModerationReviewCase {
    return {
      id: index.toString(16).padStart(64, "0"),
      subject_type: ApiModerationReviewCaseSubjectTypeEnum.Drop,
      open_report_count: 1,
      pending_check_count: 1,
      report_reason: "SPAM",
      check_outcome: ApiModerationReviewCaseCheckOutcomeEnum.Reject,
      report_id: `report-${index}`,
      check_id: `check-${index}`,
      created_at: 100,
      preview: `Case ${index}`,
      drop_id: `drop-${index}`,
      wave_id: "wave-1",
      drop_deleted: false,
      ...overrides,
    };
  }

  it("refreshes the visible queue when new manual work arrives without leaving WatchTower", async () => {
    jest.useFakeTimers();
    jest
      .mocked(fetchModerationReviewCases)
      .mockResolvedValueOnce({ items: [], next_cursor: null })
      .mockResolvedValue({ items: [caseFixture()], next_cursor: null });
    const view = renderReviewQueue();
    try {
      expect(
        await screen.findByText("There are no items needing review.")
      ).toBeVisible();
      expect(screen.queryByText("Case 1")).not.toBeInTheDocument();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(60_100);
      });
      expect(await screen.findByText("Case 1")).toBeVisible();
      expect(screen.getByRole("link", { name: "Review case" })).toBeVisible();
    } finally {
      view.unmount();
      jest.useRealTimers();
    }
  });

  it("shows a check-only case, with matching top and tab counts even when there are no reports", async () => {
    mockOpenReportCount = 0;
    mockReviewCaseCount = 1;
    jest.mocked(fetchModerationReviewCases).mockResolvedValue({
      items: [caseFixture(1, { open_report_count: 0, report_id: null })],
      next_cursor: null,
    });
    renderReviewQueue();
    expect(await screen.findByText("Case 1")).toBeVisible();
    expect(screen.getByText("Automated check")).toBeVisible();
    expect(screen.queryByText("User report")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Needs review (1)" })).toBeVisible();
    expect(
      screen.getByText("Items needing review").nextElementSibling
    ).toHaveTextContent("1");
    expect(
      new URL(
        screen.getByRole("link", { name: "Review case" }).getAttribute("href")!,
        "https://example.com"
      ).searchParams.get("check")
    ).toBe("check-1");
    expect(mockFetchContentModerationQueue).not.toHaveBeenCalled();
  });

  it("renders one row for a case with multiple reports and check revisions without summing their counts", async () => {
    mockOpenReportCount = 3;
    mockReviewCaseCount = 1;
    jest.mocked(fetchModerationCounts).mockResolvedValue({
      needs_review: 999,
      quarantined: 0,
      rejected_today: 0,
      evaluator_failures_today: 0,
    });
    jest.mocked(fetchModerationReviewCases).mockResolvedValue({
      items: [caseFixture(1, { open_report_count: 3, pending_check_count: 2 })],
      next_cursor: null,
    });
    renderReviewQueue();
    expect(await screen.findByText("Case 1")).toBeVisible();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByText("User report")).toBeVisible();
    expect(screen.getByText("Automated check")).toBeVisible();
    expect(screen.getByText(/Reported for.*Spam/)).toBeVisible();
    expect(screen.getByText("Automated outcome: Rejected")).toBeVisible();
    expect(
      screen.getByText("Open reports: 3 · Checks needing review: 2")
    ).toBeVisible();
    expect(screen.getByRole("tab", { name: "Needs review (1)" })).toBeVisible();
    expect(
      screen.getByText("Items needing review").nextElementSibling
    ).toHaveTextContent("1");
    const target = new URL(
      screen.getByRole("link", { name: "Review case" }).getAttribute("href")!,
      "https://example.com"
    );
    expect(target.searchParams.get("case_id")).toBe(caseFixture().id);
    expect(target.searchParams.get("report")).toBe("report-1");
    expect(target.searchParams.get("review_status")).toBe("NEEDS_REVIEW");
    expect(
      screen.getByRole("link", { name: "Open original post" })
    ).toHaveAttribute("href", "/waves/wave-1?drop=drop-1");
  });

  it("paginates cases without fetching individual report or check lists", async () => {
    jest
      .mocked(fetchModerationReviewCases)
      .mockResolvedValueOnce({
        items: [caseFixture()],
        next_cursor: "100.cursor",
      })
      .mockResolvedValueOnce({ items: [caseFixture(2)], next_cursor: null });
    renderReviewQueue();
    await userEvent.click(
      await screen.findByRole("button", { name: "Load more" })
    );
    expect(await screen.findByText("Case 2")).toBeVisible();
    expect(fetchModerationReviewCases).toHaveBeenLastCalledWith(
      "100.cursor",
      expect.any(AbortSignal)
    );
    expect(mockFetchContentModerationQueue).not.toHaveBeenCalled();
    expect(fetchModerationChecks).not.toHaveBeenCalled();
  });

  it("retries failed case loads without falsely showing an empty queue", async () => {
    jest
      .mocked(fetchModerationReviewCases)
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce({ items: [caseFixture()], next_cursor: null });
    renderReviewQueue();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load WatchTower."
    );
    expect(
      screen.queryByText("There are no items needing review.")
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Case 1")).toBeVisible();
  });

  it("refreshes cases and the shared count after a moderation action invalidates the parent query", async () => {
    mockReviewCaseCount = 1;
    jest
      .mocked(fetchModerationReviewCases)
      .mockResolvedValueOnce({ items: [caseFixture()], next_cursor: null })
      .mockResolvedValue({ items: [], next_cursor: null });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = renderReviewQueue(client);
    expect(await screen.findByText("Case 1")).toBeVisible();
    mockReviewCaseCount = 0;
    await act(async () => {
      await client.invalidateQueries({
        queryKey: BLOCK_ACTIVITY_QUERY_KEY.slice(0, 1),
      });
    });
    view.rerender(
      <QueryClientProvider client={client}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    expect(
      await screen.findByText("There are no items needing review.")
    ).toBeVisible();
    expect(screen.getByRole("tab", { name: "Needs review (0)" })).toBeVisible();
    expect(
      screen.getByText("Items needing review").nextElementSibling
    ).toHaveTextContent("0");
  });

  it("hides stale authorization on failure and retries without treating it as denial", async () => {
    mockAccessState = "error";
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const page = () => (
      <QueryClientProvider client={client}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    const { rerender } = render(page());
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn't check your WatchTower access. Try again."
    );
    expect(screen.queryByText("No moderator access")).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(mockFetchContentModerationQueue).not.toHaveBeenCalled();
    expect(fetchSuspendedModerationProfiles).not.toHaveBeenCalled();

    const retry = screen.getByRole("button", {
      name: "Retry permission check",
    });
    await userEvent.click(retry);
    expect(mockRefetchAccess).toHaveBeenCalledTimes(1);
    mockAccessState = "retrying";
    rerender(page());
    expect(screen.getByRole("button", { name: "Retry permission check" })).toBe(
      retry
    );
    expect(retry).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking permissions…"
    );
    expect(screen.queryByText("No moderator access")).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(mockFetchContentModerationQueue).not.toHaveBeenCalled();

    mockAccessState = "success";
    mockFetchContentModerationQueue.mockResolvedValue([]);
    rerender(page());
    expect(await screen.findByRole("tablist")).toBeVisible();
    await waitFor(() => expect(fetchModerationReviewCases).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Retry permission check" })
    ).not.toBeInTheDocument();
  });

  it("shows the access requirement only after a successful denial", () => {
    mockCanModerate = false;
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    expect(screen.getByText("No moderator access")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(mockFetchContentModerationQueue).not.toHaveBeenCalled();
  });

  describe.each(["proxy", "signed out"])("when %s", (identity) => {
    it.each([
      "needs-review",
      "open-reports",
      "resolved-reports",
      "suspended-profiles",
      "block-activity",
    ])(
      "hides cached %s despite a stale positive access result",
      async (tab) => {
        globalThis.history.replaceState(null, "", `/content-moderation/${tab}`);
        mockFetchContentModerationQueue.mockResolvedValue([createQueueItem(1)]);
        jest
          .mocked(fetchModerationReviewCases)
          .mockResolvedValue({ items: [caseFixture()], next_cursor: null });

        mockFetchContentModerationBlockActivity.mockResolvedValue([
          createBlockActivityItem(1),
        ]);
        jest.mocked(fetchSuspendedModerationProfiles).mockResolvedValue([
          {
            profile_id: "suspended-1",
            handle: "suspended1",
            pfp: null,
            status: ApiModeratedProfileStatus.Suspended,
            updated_by_profile_id: "moderator-1",
            reason: "private reason",
            updated_at: Date.UTC(2026, 8, 2),
            cursor: "suspended-cursor-1",
          },
        ]);
        const client = new QueryClient();
        const page = () => (
          <QueryClientProvider client={client}>
            <ContentModerationPageClient />
          </QueryClientProvider>
        );
        const { rerender } = render(page());
        await waitFor(() =>
          expect(screen.getAllByRole("link").length).toBeGreaterThan(0)
        );
        if (identity === "proxy") {
          mockActiveProfileProxy = { id: "proxy-1" };
        } else {
          mockProfileId = null;
        }
        rerender(page());
        expect(screen.getByText("No moderator access")).toBeVisible();
        expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
        expect(screen.queryByRole("tabpanel")).not.toBeInTheDocument();
        expect(
          screen.queryByText("Synthetic test content")
        ).not.toBeInTheDocument();
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
        jest.clearAllMocks();
        mockFetchContentModerationQueue.mockReset();
        mockFetchContentModerationBlockActivity.mockReset();
        await act(async () => {
          mockBlockActivityIntersection?.(true);
          await client.invalidateQueries();
        });
        expect(mockFetchContentModerationQueue).not.toHaveBeenCalled();
        expect(mockFetchContentModerationBlockActivity).not.toHaveBeenCalled();
        expect(fetchSuspendedModerationProfiles).not.toHaveBeenCalled();
        expect(fetchModerationChecks).not.toHaveBeenCalled();
        expect(fetchModerationReviewCases).not.toHaveBeenCalled();
        expect(fetchModerationCounts).not.toHaveBeenCalled();
      }
    );
  });

  it("does not fetch a mounted disabled block feed until access is enabled", async () => {
    mockFetchContentModerationBlockActivity.mockResolvedValue([]);
    const client = new QueryClient();
    const feed = (enabled: boolean) => (
      <QueryClientProvider client={client}>
        <BlockActivityFeed enabled={enabled} profileId="moderator-1" />
      </QueryClientProvider>
    );
    const { container, rerender } = render(feed(false));
    await act(async () => {
      mockBlockActivityIntersection?.(true);
    });
    expect(container).toBeEmptyDOMElement();
    expect(mockFetchContentModerationBlockActivity).not.toHaveBeenCalled();

    rerender(feed(true));
    expect(
      await screen.findByText("There is no block activity yet.")
    ).toBeVisible();
    expect(mockFetchContentModerationBlockActivity).toHaveBeenCalledTimes(1);
  });

  it("hides cached block activity and prevents pagination after access is disabled", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    client.setQueryData([...BLOCK_ACTIVITY_QUERY_KEY, "moderator-1"], {
      pages: [
        Array.from({ length: 50 }, (_, index) =>
          createBlockActivityItem(index)
        ),
      ],
      pageParams: [undefined],
    });
    const feed = (enabled: boolean) => (
      <QueryClientProvider client={client}>
        <BlockActivityFeed enabled={enabled} profileId="moderator-1" />
      </QueryClientProvider>
    );
    const { container, rerender } = render(feed(true));
    expect(screen.getByRole("button", { name: "Load more" })).toBeVisible();
    rerender(feed(false));
    await act(async () => {
      mockBlockActivityIntersection?.(true);
      await client.invalidateQueries({ queryKey: BLOCK_ACTIVITY_QUERY_KEY });
    });
    expect(container).toBeEmptyDOMElement();
    expect(mockFetchContentModerationBlockActivity).not.toHaveBeenCalled();
  });

  it("waits for the profile to finish loading before requesting block activity", async () => {
    mockFetchingProfile = true;
    mockFetchContentModerationBlockActivity.mockResolvedValue([]);
    globalThis.history.replaceState(
      null,
      "",
      "/content-moderation/block-activity"
    );
    const client = new QueryClient();
    const page = (
      <QueryClientProvider client={client}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    const { rerender } = render(page);
    await act(async () => {
      mockBlockActivityIntersection?.(true);
    });
    expect(mockFetchContentModerationBlockActivity).not.toHaveBeenCalled();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();

    mockFetchingProfile = false;
    rerender(
      <QueryClientProvider client={client}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    expect(
      await screen.findByText("There is no block activity yet.")
    ).toBeVisible();
    expect(mockFetchContentModerationBlockActivity).toHaveBeenCalledTimes(1);
  });

  it.each([
    "open-reports",
    "resolved-reports",
    "suspended-profiles",
    "block-activity",
  ])(
    "does not request private data without moderator access at %s",
    async (slug) => {
      mockCanModerate = false;
      globalThis.history.replaceState(null, "", `/content-moderation/${slug}`);
      render(
        <QueryClientProvider client={new QueryClient()}>
          <ContentModerationPageClient />
        </QueryClientProvider>
      );
      expect(await screen.findByText("No moderator access")).toBeVisible();
      expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
      expect(mockFetchContentModerationQueue).not.toHaveBeenCalled();
      expect(mockFetchContentModerationBlockActivity).not.toHaveBeenCalled();
      expect(fetchSuspendedModerationProfiles).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["needs-review", "Needs review", "There are no items needing review."],
    ["open-reports", "Needs review", "There are no items needing review."],
    ["resolved-reports", "Resolved reports", "There are no resolved reports."],
    [
      "suspended-profiles",
      "Suspended profiles",
      "There are no suspended profiles.",
    ],
    ["block-activity", "Block activity", "There is no block activity yet."],
  ])(
    "opens the %s deep link within the shared frame",
    async (slug, label, empty) => {
      globalThis.history.replaceState(null, "", `/content-moderation/${slug}`);
      mockFetchContentModerationQueue.mockResolvedValue([]);
      mockFetchContentModerationBlockActivity.mockResolvedValue([]);
      const { container } = render(
        <QueryClientProvider
          client={
            new QueryClient({ defaultOptions: { queries: { retry: false } } })
          }
        >
          <ContentModerationPageClient />
        </QueryClientProvider>
      );
      expect(
        screen.getByRole("tab", { name: new RegExp(label), selected: true })
      ).toHaveAttribute("tabindex", "0");
      expect(container.firstElementChild).toHaveClass(
        "tw-border-r",
        "tw-border-iron-800",
        "lg:tw-px-8"
      );
      expect(await screen.findByText(empty)).toBeVisible();
      expect(screen.getByRole("tabpanel")).toHaveAccessibleName(
        new RegExp(label)
      );
      if (slug === "block-activity" || slug === "suspended-profiles") {
        expect(mockFetchContentModerationQueue).not.toHaveBeenCalled();
      }
    }
  );

  it("switches shallowly, preserves the frame, and restores tabs with Back and Forward", async () => {
    globalThis.history.replaceState(
      null,
      "",
      "/content-moderation?context=watchtower#queue"
    );
    mockFetchContentModerationQueue.mockResolvedValue([]);
    mockFetchContentModerationBlockActivity.mockResolvedValue([]);
    const view = render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    const frame = view.container.firstElementChild;
    expect(frame).toBeInTheDocument();
    const historyLength = globalThis.history.length;
    await userEvent.click(screen.getByRole("tab", { name: "Block activity" }));
    expect(globalThis.location.pathname).toBe(
      "/content-moderation/block-activity"
    );
    expect(globalThis.location.search).toBe("?context=watchtower");
    expect(globalThis.location.hash).toBe("#queue");
    expect(view.container.firstElementChild).toBe(frame);
    await userEvent.click(screen.getByRole("tab", { name: "Block activity" }));
    expect(globalThis.history.length).toBe(historyLength + 1);
    act(() => globalThis.history.back());
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: /Needs review/, selected: true })
      ).toBeVisible()
    );
    act(() => globalThis.history.forward());
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: "Block activity", selected: true })
      ).toBeVisible()
    );
    expect(view.container.firstElementChild).toBe(frame);
    view.unmount();
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    expect(
      screen.getByRole("tab", { name: "Block activity", selected: true })
    ).toBeVisible();
  });

  it("supports arrow, Home, End and keyboard activation without changing tabs on focus", async () => {
    mockFetchContentModerationQueue.mockResolvedValue([]);
    mockFetchContentModerationBlockActivity.mockResolvedValue([]);
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    screen.getByRole("tab", { name: /Needs review/ }).focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Block activity" })).toHaveFocus();
    expect(globalThis.location.pathname).toBe("/content-moderation");
    await userEvent.keyboard("{Home}{ArrowRight}{ArrowRight}{Enter}");
    expect(globalThis.location.pathname).toBe(
      "/content-moderation/resolved-reports"
    );
    await userEvent.keyboard("{End} ");
    expect(globalThis.location.pathname).toBe(
      "/content-moderation/block-activity"
    );
  });

  it.each([false, true])(
    "links the actual original post and labels deleted=%s",
    async (deleted) => {
      globalThis.history.replaceState(
        null,
        "",
        "/content-moderation/resolved-reports"
      );
      const item = createQueueItem(1);
      item.drop_deleted = deleted;
      item.content_snapshot = {
        wave_id: "wave-1",
        parts: [{ content: "https://example.com/unrelated-embedded-link" }],
      };
      mockFetchContentModerationQueue.mockResolvedValue([item]);
      render(
        <QueryClientProvider client={new QueryClient()}>
          <ContentModerationPageClient />
        </QueryClientProvider>
      );
      await screen.findByText(deleted ? "State: Deleted" : "State: Visible");
      if (deleted) {
        expect(
          screen.queryByRole("link", { name: "Open original post" })
        ).not.toBeInTheDocument();
      } else {
        expect(
          screen.getByRole("link", { name: "Open original post" })
        ).toHaveAttribute("href", "/waves/wave-1?drop=drop-1");
      }
      expect(
        screen.getByText(deleted ? "State: Deleted" : "State: Visible")
      ).toBeVisible();
      expect(
        screen.getByRole("link", { name: "Review evidence and decide" })
      ).toHaveAttribute("href", "/content-moderation/checks?report=report-1");
      if (deleted) {
        expect(screen.queryByText("State: Visible")).not.toBeInTheDocument();
        expect(
          screen.getByText("Original post deleted. Saved evidence retained.")
        ).toBeVisible();
      }
    }
  );

  it("shows a deleted resolution in preserved report history", async () => {
    globalThis.history.replaceState(
      null,
      "",
      "/content-moderation/resolved-reports"
    );
    mockFetchContentModerationQueue.mockResolvedValue([
      {
        ...createQueueItem(1),
        drop_deleted: true,
        status: ApiContentModerationReportStatus.ResolvedDeleted,
        resolution_reason: "Closed after post deletion.",
      },
    ]);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    expect(await screen.findByText("Resolved: Post deleted")).toBeVisible();
    expect(screen.getByText("Closed after post deletion.")).toBeVisible();
    expect(screen.getByText("content-1")).toBeVisible();
  });

  it("identifies the profile that submitted each report", async () => {
    globalThis.history.replaceState(
      null,
      "",
      "/content-moderation/resolved-reports"
    );
    mockFetchContentModerationQueue.mockResolvedValue([createQueueItem(1)]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );

    expect(await screen.findByText("Reported by @reporter1")).toBeVisible();
  });

  it("hides a neutral AI category instead of rendering Category: None", async () => {
    globalThis.history.replaceState(
      null,
      "",
      "/content-moderation/resolved-reports"
    );
    const item = createQueueItem(1);
    item.ai_recommendation =
      ApiContentModerationRecommendation.NoViolationDetected;
    item.ai_category = "NONE";
    item.ai_confidence = 0.95;
    mockFetchContentModerationQueue.mockResolvedValue([item]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );

    expect(await screen.findByText(/No Violation Detected/)).toBeVisible();
    expect(screen.queryByText(/Potential category:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Category: None/i)).not.toBeInTheDocument();
  });

  it("labels a substantive AI category as a potential category", async () => {
    globalThis.history.replaceState(
      null,
      "",
      "/content-moderation/resolved-reports"
    );
    const item = createQueueItem(1);
    item.ai_recommendation =
      ApiContentModerationRecommendation.NeedsHumanReview;
    item.ai_category = "SCAM_OR_PHISHING";
    item.ai_confidence = 0.85;
    mockFetchContentModerationQueue.mockResolvedValue([item]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );

    await userEvent.click(await screen.findByText(/AI assessment:/i));
    expect(
      await screen.findByText("Potential category: Scam Or Phishing")
    ).toBeVisible();
  });

  it("attributes each state-history action to its actor", async () => {
    globalThis.history.replaceState(
      null,
      "",
      "/content-moderation/resolved-reports"
    );
    const item = createQueueItem(1);
    item.history = [
      {
        id: "audit-1",
        created_at: Date.UTC(2026, 7, 24, 11, 0),
        actor_profile_id: "moderator-2",
        actor_handle: "watcher",
        actor_pfp: "https://example.com/watcher.png",
        action: "CONTENT_REPORTED",
        target_drop_id: item.drop_id,
        target_profile_id: null,
        previous_state: null,
        new_state: null,
        reason: "Reported for review",
        metadata: null,
      },
      {
        id: "audit-2",
        created_at: Date.UTC(2026, 7, 24, 11, 1),
        actor_profile_id: "moderator-2",
        actor_handle: "watcher",
        actor_pfp: null,
        action: "DROP_HIDDEN",
        target_drop_id: item.drop_id,
        target_profile_id: null,
        previous_state: "SHOWN",
        new_state: "HIDDEN",
        reason: null,
        metadata: null,
      },
    ];
    mockFetchContentModerationQueue.mockResolvedValue([item]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );

    await userEvent.click(await screen.findByText("State history (2)"));

    expect(screen.getByText("Content Reported")).toBeVisible();
    expect(screen.getByText("Drop Hidden")).toBeVisible();
    expect(screen.getAllByRole("link", { name: "@watcher" })).toHaveLength(2);
    screen
      .getAllByRole("link", { name: "@watcher" })
      .forEach((link) => expect(link).toHaveAttribute("href", "/watcher"));
    expect(screen.getByText("Shown → Hidden")).toBeVisible();
    expect(screen.queryByText("moderator-2")).not.toBeInTheDocument();
  });

  it("shows a neutral permission check while profile state is hydrating", () => {
    mockFetchingProfile = true;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );

    expect(screen.getByText("Checking permissions…")).toBeVisible();
    expect(screen.queryByText("No moderator access")).not.toBeInTheDocument();
  });

  it("loads the next cursor page and renders author context", async () => {
    globalThis.history.replaceState(
      null,
      "",
      "/content-moderation/resolved-reports"
    );
    const firstPage = Array.from({ length: 50 }, (_, index) =>
      createQueueItem(index + 1)
    );
    const secondPage = [createQueueItem(51)];
    mockFetchContentModerationQueue
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(secondPage);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );

    expect(await screen.findByText("content-1")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "WatchTower - Content Moderation",
      })
    ).toBeVisible();
    expect(container.firstElementChild).toHaveClass("tw-min-h-dvh");
    expect(container.firstElementChild).not.toHaveClass("tw-max-w-4xl");
    expect(screen.getByRole("link", { name: "author1" })).toHaveAttribute(
      "href",
      "/author1"
    );
    expect(mockFetchContentModerationQueue).toHaveBeenNthCalledWith(1, {
      limit: 50,
      signal: expect.any(AbortSignal),
      view: "RESOLVED",
    });

    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByText("content-51")).toBeInTheDocument();
    expect(mockFetchContentModerationQueue).toHaveBeenNthCalledWith(2, {
      before: "cursor-50",
      limit: 50,
      signal: expect.any(AbortSignal),
      view: "RESOLVED",
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Load more" })
      ).not.toBeInTheDocument()
    );
  });

  it("loads resolved reports through the separate moderation view", async () => {
    const resolvedItem = {
      ...createQueueItem(2),
      status: ApiContentModerationReportStatus.ResolvedAllowed,
      resolution_reason: "No policy violation",
    };
    mockFetchContentModerationQueue.mockResolvedValueOnce([resolvedItem]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );

    await screen.findByText("There are no items needing review.");
    await userEvent.click(
      screen.getByRole("tab", { name: /Resolved reports/ })
    );

    expect(await screen.findByText("content-2")).toBeInTheDocument();
    expect(mockFetchContentModerationQueue).toHaveBeenLastCalledWith({
      limit: 50,
      signal: expect.any(AbortSignal),
      view: "RESOLVED",
    });
    expect(screen.getByText("Resolved: Resolved Allowed")).toBeInTheDocument();
    expect(
      screen.queryByText("Choose a content decision")
    ).not.toBeInTheDocument();
  });

  it("opens encrypted reports from their own tab for moderators", async () => {
    mockFetchContentModerationQueue.mockResolvedValue([]);
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    await userEvent.click(
      screen.getByRole("tab", { name: "Encrypted reports" })
    );
    expect(globalThis.location.pathname).toBe(
      "/content-moderation/encrypted-reports"
    );
    expect(
      screen.getByRole("tab", { name: "Encrypted reports", selected: true })
    ).toBeVisible();
    expect(await screen.findByText("No encrypted reports.")).toBeVisible();
    expect(fetchE2eeReports).toHaveBeenCalledTimes(1);
  });

  it("lazy-loads the newest-first block activity trail", async () => {
    mockFetchContentModerationQueue.mockResolvedValue([]);
    const firstPage = Array.from({ length: 50 }, (_, index) =>
      createBlockActivityItem(index + 1)
    );
    mockFetchContentModerationBlockActivity
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(
        Array.from({ length: 50 }, (_, index) =>
          createBlockActivityItem(index + 51)
        )
      )
      .mockResolvedValueOnce([createBlockActivityItem(101)]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );

    await userEvent.click(screen.getByRole("tab", { name: "Block activity" }));

    expect(
      await screen.findByRole("link", { name: "@blocker1" })
    ).toHaveAttribute("href", "/blocker1");
    expect(screen.getByRole("link", { name: "@blocked1" })).toHaveAttribute(
      "href",
      "/blocked1"
    );
    expect(screen.getAllByText("Blocked")[0]).toBeVisible();
    expect(screen.getAllByText("Unblocked")[0]).toBeVisible();
    const feed = screen.getByRole("list").parentElement;
    expect(feed).toHaveClass("tw-w-full", "tw-@container");
    expect(feed?.className).not.toContain("tw-max-w-");
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(
      "@blocker1 Blocked @blocked1"
    );
    expect(screen.getAllByRole("listitem")[1]).toHaveTextContent(
      "@blocker2 Unblocked @blocked2"
    );
    expect(mockFetchContentModerationBlockActivity).toHaveBeenNthCalledWith(1, {
      limit: 50,
      signal: expect.any(AbortSignal),
    });
    expect(screen.getByRole("button", { name: "Load more" })).toBeVisible();

    act(() => mockBlockActivityIntersection?.(true));

    expect(
      await screen.findByRole("link", { name: "@blocker51" })
    ).toBeVisible();
    expect(mockFetchContentModerationBlockActivity).toHaveBeenNthCalledWith(2, {
      before: "block-cursor-50",
      limit: 50,
      signal: expect.any(AbortSignal),
    });

    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(
      await screen.findByRole("link", { name: "@blocker101" })
    ).toBeVisible();
    expect(mockFetchContentModerationBlockActivity).toHaveBeenNthCalledWith(3, {
      before: "block-cursor-100",
      limit: 50,
      signal: expect.any(AbortSignal),
    });
  });
});

it.each(["initializing", "connecting"])(
  "does not deny WatchTower access while %s",
  (state) => {
    mockConnectionState = state;
    mockProfileId = null;
    mockFetchingProfile = false;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <ContentModerationPageClient />
      </QueryClientProvider>
    );
    expect(screen.getByText("Checking permissions…")).toBeInTheDocument();
    expect(
      screen.queryByText(
        "WatchTower requires membership in the 6529 Dev Team group."
      )
    ).not.toBeInTheDocument();
    client.clear();
  }
);
