import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ProfileActivityLogs from "@/components/profile-activity/ProfileActivityLogs";
import { INITIAL_ACTIVITY_LOGS_PARAMS } from "@/helpers/profile-logs.helpers";
import { commonApiFetch } from "@/services/api/common-api";

jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));
jest.mock("@/services/auth/profile-query-viewer", () => ({
  getCurrentProfileQueryViewer: () => null,
}));
jest.mock("@/hooks/useProfileQueryViewer", () => ({
  PENDING_PROFILE_QUERY_VIEWER: "pending",
  useProfileQueryViewer: () => null,
}));
jest.mock("@/contexts/ActiveGroupContext", () => ({
  useActiveGroup: () => ({ activeGroupId: null }),
}));
jest.mock("@/hooks/useDeviceInfo", () => () => ({ isApp: false }));
jest.mock("@/hooks/useIsMobileLayoutViewport", () => () => false);
jest.mock(
  "@/components/profile-activity/ProfileNicActivityLogs",
  () => () => null
);
jest.mock(
  "@/components/profile-activity/filter/ProfileActivityLogsFilter",
  () => () => null
);
jest.mock("@/components/utils/select/tabs/CommonTabs", () => () => null);
jest.mock(
  "@/components/profile-activity/ProfileActivityLogsSkeleton",
  () => () => null
);
jest.mock(
  "@/components/profile-activity/list/ProfileActivityLogsList",
  () =>
    ({ logs }: { readonly logs: readonly { id: string }[] }) => (
      <div>{logs.map((row) => row.id).join(",")}</div>
    )
);

const getLogs = jest.mocked(commonApiFetch);
const first = { page: 1, data: [{ id: "newest" }], next: true };
const empty = { page: 2, data: [], next: false };
const next = { name: "Next" };
const previous = { name: "Previous" };

function showLogs(handleOrWallet: string | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <ProfileActivityLogs
        initialParams={{ ...INITIAL_ACTIVITY_LOGS_PARAMS, handleOrWallet }}
        withFilters={false}
      />
    </QueryClientProvider>
  );
  return client;
}

beforeEach(() => {
  getLogs.mockReset();
});

it("keeps Previous when a refresh removes the only entry on page two", async () => {
  getLogs
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce({
      page: 2,
      data: [{ id: "older" }],
      next: false,
    })
    .mockResolvedValueOnce(empty);
  const client = showLogs(null);
  fireEvent.click(await screen.findByRole("button", next));
  expect(await screen.findByText("older")).toBeInTheDocument();
  await act(async () => {
    await client.invalidateQueries({ type: "active" });
  });
  expect(await screen.findByText("No Activity Log")).toBeInTheDocument();
  expect(screen.queryByRole("button", next)).not.toBeInTheDocument();
  const back = screen.getByRole("button", previous);
  back.focus();
  expect(back).toHaveFocus();
  fireEvent.click(back);
  expect(await screen.findByText("newest")).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Activity Log" })).toHaveFocus();
  expect(getLogs).toHaveBeenCalledTimes(3);
});

it("does not advance a profile using the previous page's Next flag", async () => {
  const pending = Promise.withResolvers<typeof empty>();
  getLogs.mockResolvedValueOnce(first).mockReturnValueOnce(pending.promise);
  showLogs("sample");
  fireEvent.click(await screen.findByRole("button", next));
  expect(screen.getByText("newest")).toBeInTheDocument();
  const region = screen.getByRole("region", { name: "Activity Log" });
  expect(region).toHaveFocus();
  expect(region).toHaveAttribute("aria-busy", "true");
  const button = screen.getByRole("button", next);
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(getLogs).toHaveBeenCalledTimes(2);
  pending.resolve(empty);
  expect(await screen.findByText("No Activity Log")).toBeInTheDocument();
  expect(screen.getByRole("button", previous)).toBeEnabled();
  expect(region).toHaveFocus();
  expect(region).toHaveAttribute("aria-busy", "false");
});

it("shows no pagination for an empty first page", async () => {
  getLogs.mockResolvedValueOnce({ ...empty, page: 1 });
  showLogs(null);
  expect(await screen.findByText("No Activity Log")).toBeInTheDocument();
  expect(screen.queryByRole("button", previous)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", next)).not.toBeInTheDocument();
});
