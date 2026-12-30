import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AccountPanel } from "@/components/stream-sepolia/AccountPanel";

const viewer = "0x7777777777777777777777777777777777777777";
const other = "0x1111111111111111111111111111111111111111";
const mockReadAccount = jest.fn();

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/lib/stream/instances", () => ({
  getStreamInstance: () => ({ name: "test" }),
}));
jest.mock("@/lib/stream/accountChange", () => ({
  readArtistAccount: (...args: string[]) => mockReadAccount(...args),
}));
jest.mock("@/components/stream-sepolia/createShared", () => ({}));
jest.mock("@/components/stream-sepolia/OneOfOnePanel", () => ({}));
jest.mock("@/components/stream-sepolia/StreamIdentity", () => ({
  StreamIdentity: () => null,
}));
jest.mock("@/components/stream-sepolia/StepRunner", () => ({}));
jest.mock("@/components/stream-sepolia/TxAction", () => ({}));
jest.mock("@/components/stream-sepolia/useStreamData", () => ({
  useNow: () => 1000,
}));

let client: QueryClient;
beforeEach(() => {
  jest.useFakeTimers();
  mockReadAccount.mockReset();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 10_000 } },
  });
});
afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

function renderAccount() {
  render(
    <QueryClientProvider client={client}>
      <AccountPanel viewer={viewer} />
    </QueryClientProvider>
  );
}

const otherReads = () =>
  mockReadAccount.mock.calls.filter(([, root]) => root === other).length;

it("pauses only the nested lookup when closed and refreshes on reopen with the address intact", async () => {
  mockReadAccount.mockImplementation(async (_viewer, root) =>
    root
      ? null
      : {
          artistId: 1n,
          identity: {
            root: viewer,
            payout: viewer,
            profileId: "id",
            profileDocHash: "hash",
          },
          pending: null,
          viewerIsWallet: false,
          viewerCanCancel: false,
          frozenUntil: 0,
        }
  );
  renderAccount();
  const summary = await screen.findByText("An artist account you act for");
  const field = screen.getByLabelText("Root wallet of the account");
  const toggle = async () => {
    fireEvent.click(summary);
    await act(() => jest.advanceTimersByTimeAsync(10));
  };
  await toggle();
  fireEvent.change(field, { target: { value: other } });
  await screen.findByText("No artist account is rooted at this wallet.");
  expect(otherReads()).toBe(1);
  await act(() => jest.advanceTimersByTimeAsync(60_000));
  expect(otherReads()).toBe(2);

  await toggle();
  await act(() => jest.advanceTimersByTimeAsync(120_000));
  expect(otherReads()).toBe(2);
  expect(mockReadAccount).toHaveBeenCalledTimes(6);
  await toggle();
  expect(field).toHaveValue(other);
  expect(otherReads()).toBe(3);
  await toggle();
  await toggle();
  expect(otherReads()).toBe(4);
});

it("keeps a standalone lookup polling for viewers without an account", async () => {
  mockReadAccount.mockResolvedValue(null);
  renderAccount();
  const field = await screen.findByLabelText("Root wallet of the account");
  fireEvent.change(field, { target: { value: other } });
  await screen.findByText("No artist account is rooted at this wallet.");
  await act(() => jest.advanceTimersByTimeAsync(60_000));
  expect(otherReads()).toBe(2);
});
