import { fireEvent, render, screen } from "@testing-library/react";
import { ActiveWaveVotes } from "@/components/waves/discovery/ActiveWaveVotes";
import type { InfiniteData } from "@tanstack/react-query";
import type { ApiActiveWaveVotesPage } from "@/generated/models/ApiActiveWaveVotesPage";
import { useActiveWaveVotes } from "@/hooks/useActiveWaveVotes";
jest.mock("@/hooks/useActiveWaveVotes");
const mockVotes = jest.mocked(useActiveWaveVotes);
const refetch = jest.fn();
function state({
  count = 0,
  isPending = false,
  isError = false,
  hasNextPage = false,
  isFetchingNextPage = false,
} = {}): ReturnType<typeof useActiveWaveVotes> {
  const data: InfiniteData<ApiActiveWaveVotesPage> = {
    pages: [{ count, data: [], page: 1, next: false }],
    pageParams: [1],
  };
  const shared = {
    data,
    dataUpdatedAt: 0,
    errorUpdatedAt: 0,
    failureCount: 0,
    failureReason: null,
    errorUpdateCount: 0,
    isFetched: true,
    isFetchedAfterMount: true,
    isFetching: isFetchingNextPage,
    isLoading: false as const,
    isPending: false as const,
    isLoadingError: false as const,
    isInitialLoading: false,
    isPaused: false,
    isPlaceholderData: false as const,
    isRefetching: false,
    isStale: false,
    isEnabled: true,
    refetch,
    fetchStatus: "idle" as const,
    promise: Promise.resolve(data),
    fetchNextPage: jest.fn(),
    fetchPreviousPage: jest.fn(),
    hasNextPage,
    hasPreviousPage: false,
    isFetchNextPageError: false as const,
    isFetchingNextPage,
    isFetchPreviousPageError: false as const,
    isFetchingPreviousPage: false,
  };
  if (isPending) {
    return {
      ...shared,
      data: undefined,
      status: "pending",
      isPending: true,
      isLoading: true,
      isInitialLoading: true,
      error: null,
      isError: false,
      isRefetchError: false,
      isSuccess: false,
    };
  }
  return isError
    ? {
        ...shared,
        status: "error",
        error: new Error("Unavailable"),
        isError: true,
        isRefetchError: true,
        isSuccess: false,
      }
    : {
        ...shared,
        status: "success",
        error: null,
        isError: false,
        isRefetchError: false,
        isSuccess: true,
      };
}

it("shows an error and retry without presenting cached zero as empty", () => {
  mockVotes.mockReturnValue(state({ isError: true }));
  render(<ActiveWaveVotes />);
  expect(screen.getByRole("alert")).toBeVisible();
  expect(
    screen.queryByText("No active TDH votes right now.")
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(refetch).toHaveBeenCalled();
});
it("shows an empty status only after a successful request", () => {
  mockVotes.mockReturnValue(state());
  render(<ActiveWaveVotes />);
  expect(screen.getByRole("status")).toHaveTextContent(
    "No active TDH votes right now."
  );
});
it.each([
  [1, "1 wave open for voting"],
  [13, "13 waves open for voting"],
  [1234, "1,234 waves open for voting"],
] as const)(
  "shows %i waves open for voting as a plain desktop heading",
  (count, label) => {
    mockVotes.mockReturnValue(state({ count }));
    render(<ActiveWaveVotes />);
    expect(
      screen.getByRole("heading", { name: label, level: 1 })
    ).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  }
);

it("marks pagination busy while fetching more votes", () => {
  mockVotes.mockReturnValue(
    state({ hasNextPage: true, isFetchingNextPage: true })
  );
  render(<ActiveWaveVotes />);
  const more = screen.getByRole("button", { name: "Loading waves…" });
  expect(more).toHaveAttribute("aria-busy", "true");
  expect(more).toBeDisabled();
});

it("shows the mobile count as a plain heading after loading", () => {
  mockVotes.mockReturnValue(state({ isPending: true }));
  const { rerender } = render(<ActiveWaveVotes phone />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading waves");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  mockVotes.mockReturnValue(state());
  rerender(<ActiveWaveVotes phone />);
  expect(
    screen.getByRole("heading", { name: "0 waves open for voting", level: 1 })
  ).toBeVisible();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "No active TDH votes right now."
  );
});

it("waits for the viewport before displaying cached vote results", () => {
  mockVotes.mockReturnValue(state({ count: 13, hasNextPage: true }));
  const { rerender } = render(<ActiveWaveVotes hydrating />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading waves");
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  rerender(<ActiveWaveVotes phone />);
  expect(screen.getByRole("heading")).toHaveTextContent(
    "13 waves open for voting"
  );
  expect(screen.getByRole("button", { name: "Load more" })).toBeVisible();
});

it("shows accessible shimmer loading without a visible loading message", () => {
  mockVotes.mockReturnValue(state({ isPending: true }));
  const { rerender } = render(<ActiveWaveVotes />);
  expect(screen.getByRole("region", { name: "Active Votes" })).toHaveAttribute(
    "aria-busy",
    "true"
  );
  expect(screen.getByRole("status")).toHaveClass("tw-sr-only");
  expect(
    screen.queryByText("No active TDH votes right now.")
  ).not.toBeInTheDocument();
  mockVotes.mockReturnValue(state());
  rerender(<ActiveWaveVotes />);
  expect(screen.getByRole("region", { name: "Active Votes" })).toHaveAttribute(
    "aria-busy",
    "false"
  );
  expect(screen.queryByText("Loading waves…")).not.toBeInTheDocument();
});
