import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { Hex } from "viem";

import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import DoScreen from "@/components/transactions/do/DoScreen";
import type { MessageKey } from "@/i18n/messages";
import type { CheckedDraft } from "@/lib/chain-transactions/checkedDraft";
import type { DoEntry, DoSay } from "@/lib/chain-transactions/do/entry";
import type { Quote } from "@/lib/chain-transactions/flow";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";
import { DO_OTHER_WALLET, DO_WALLET } from "@/tests/support/doScreenEntries";

import { entryWith } from "./doScreenTestUtils";

/**
 * The review on a /transactions/do screen stands only for the change it
 * shows: Sign stays off once a read that refreshes makes the entry's guard
 * or its check refuse, a typed confirmation counts only for the text asked
 * for now and never for an empty one, the wallet the change was asked for
 * is the one that signs it, and who else signs can't change under it.
 */

let mockConnected: Hex = DO_WALLET;
const SHOWN: Quote = { about: 10n, most: 20n, maxWork: 100n, cover: null };
const mockQuote = jest.fn((_input: { readonly key: string | null }) => ({
  data: SHOWN,
  isPending: false,
  isError: false,
  error: null,
  refetch: jest.fn(),
}));
const mockDraftChecked = jest.fn<Promise<CheckedDraft>, unknown[]>();
const mockSign = jest.fn<Promise<void>, unknown[]>();
const mockBase = {
  ready: true,
  open: true,
  wallet: DO_WALLET,
  ops: {
    isError: false,
    isPending: false,
    refetch: jest.fn(),
    data: {
      ruleVersion: 99,
      currencyAsset: `0x${"0e".repeat(32)}`,
      maxValidityMs: 600_000,
      names: new Set([SIGNED_OPS.DELEGATION_SET.codec.name]),
      schemas: [],
    },
  },
  network: { data: null },
  identity: {
    data: null,
    isError: false,
    isPending: false,
    refetch: jest.fn(),
  },
};

const mockSearch = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useSearchParams: () => mockSearch,
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("wagmi", () => ({
  useAccount: () => ({}),
  useConfig: () => ({}),
}));
jest.mock("@/components/transactions/useTxBase", () => ({
  ...jest.requireActual("@/components/transactions/useTxBase"),
  useTxBase: () => ({ ...mockBase, connected: mockConnected }),
}));
jest.mock("@/components/transactions/do/doFlow", () => ({
  ...jest.requireActual("@/components/transactions/do/doFlow"),
  useDoQuote: (input: { readonly key: string | null }) => mockQuote(input),
}));
jest.mock("@/lib/chain-transactions/flow", () => ({
  ...jest.requireActual("@/lib/chain-transactions/flow"),
  draftChecked: (...args: unknown[]) => mockDraftChecked(...args),
  signAndSubmit: (...args: unknown[]) => mockSign(...args),
}));
jest.mock("@/lib/chain-identity/gateway", () => {
  const actual = jest.requireActual("@/lib/chain-identity/gateway");
  return {
    ...actual,
    chainGateway: {
      ...actual.chainGateway,
      getIdentityByWallet: () => Promise.resolve(null),
    },
  };
});
jest.mock("@/components/chain-identity/ChainSignCheck", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: DO_WALLET,
    seizeConnect: jest.fn(),
  }),
}));
jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/device-signing/useMinuteClock", () => ({
  useMinuteClock: () => Date.UTC(2026, 11, 11, 12, 0),
}));

const CHECKED = {
  draft: {},
  typedData: { primaryType: "DelegationSet" },
  txId: `0x${"aa".repeat(32)}`,
} as unknown as CheckedDraft;

/** The entry's own words when its guard or its check refuses. */
const NO: DoSay = {
  words: "transactions.doScreen.problem.handle" as MessageKey,
};
const NO_TEXT = "A handle is 3 to 15 letters, digits or underscores.";

/** What the test's entry reads: whether the change is refused, and a name. */
interface Reads {
  readonly taken: boolean;
  readonly name: string;
}
let latest: Reads = { taken: false, name: "alpha" };

/** The test's entry, reading `latest` each time its reads run. */
const reading = (more: Partial<DoEntry>): DoEntry =>
  entryWith({ reads: () => Promise.resolve(latest), ...more });

/** The screen, with the query client its reads are kept in. */
function renderScreen(entry: DoEntry) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const ui = () => (
    <QueryClientProvider client={client}>
      <DoScreen entry={entry} />
    </QueryClientProvider>
  );
  const view = render(ui());
  return { client, rerender: () => view.rerender(ui()) };
}

/** The screen's reads read again, as when the browser comes back online. */
async function refresh(client: QueryClient) {
  await act(async () => {
    await client.invalidateQueries();
  });
}

/** Continue, then the review's Sign button. */
async function toReview(): Promise<HTMLElement> {
  const go = await screen.findByRole("button", { name: "Continue" });
  await waitFor(() => expect(go).toBeEnabled());
  fireEvent.click(go);
  return screen.findByRole("button", { name: "Sign and send" });
}

beforeEach(() => {
  latest = { taken: false, name: "alpha" };
  mockConnected = DO_WALLET;
  mockQuote.mockClear();
  mockDraftChecked.mockReset();
  mockDraftChecked.mockResolvedValue(CHECKED);
  mockSign.mockReset();
  mockSign.mockResolvedValue(undefined);
});

describe("DoScreen: the review stands only for the change it shows", () => {
  it("keeps Sign off, and signs nothing, once a read that refreshes makes the entry refuse", async () => {
    const { client } = renderScreen(
      reading({
        guard: (_body, reads) => ((reads as Reads).taken ? NO : null),
      })
    );
    const sign = await toReview();
    expect(sign).toBeEnabled();
    latest = { ...latest, taken: true };
    await refresh(client);
    expect(await screen.findByText(NO_TEXT)).toBeInTheDocument();
    expect(sign).toBeDisabled();
    fireEvent.click(sign);
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("keeps Sign off, and signs nothing, once a read that refreshes makes the entry's check refuse", async () => {
    const { client } = renderScreen(
      reading({
        check: (_body, reads) =>
          Promise.resolve((reads as Reads).taken ? NO : null),
      })
    );
    const sign = await toReview();
    expect(sign).toBeEnabled();
    latest = { ...latest, taken: true };
    await refresh(client);
    await waitFor(() => expect(screen.queryByText(NO_TEXT)).not.toBeNull());
    expect(sign).toBeDisabled();
    fireEvent.click(sign);
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("signs with the wallet the change was asked for, after another wallet connects", async () => {
    const { rerender } = renderScreen(reading({}));
    const sign = await toReview();
    mockConnected = DO_OTHER_WALLET;
    rerender();
    fireEvent.click(sign);
    await waitFor(() => expect(mockSign).toHaveBeenCalledTimes(1));
    expect(mockSign.mock.calls[0]?.[1]).toBe(DO_WALLET);
  });

  it("takes a typed confirmation only for the text it asks for now", async () => {
    const { client } = renderScreen(
      reading({
        confirm: {
          kind: "type",
          words: "transactions.doScreen.confirmType" as MessageKey,
          text: (_body, reads) => (reads as Reads).name,
        },
      })
    );
    const sign = await toReview();
    fireEvent.change(screen.getByLabelText("Type alpha exactly to go on."), {
      target: { value: "alpha" },
    });
    expect(sign).toBeEnabled();
    latest = { ...latest, name: "beta" };
    await refresh(client);
    const typed = await screen.findByLabelText("Type beta exactly to go on.");
    expect(sign).toBeDisabled();
    fireEvent.change(typed, { target: { value: "beta" } });
    expect(sign).toBeEnabled();
  });

  it("keeps Sign off for a typed confirmation whose text reads empty", async () => {
    latest = { ...latest, name: "" };
    renderScreen(
      reading({
        confirm: {
          kind: "type",
          words: "transactions.doScreen.confirmType" as MessageKey,
          text: (_body, reads) => (reads as Reads).name,
        },
      })
    );
    const sign = await toReview();
    expect(sign).toBeDisabled();
  });

  it("takes no change to who else signs while the review is shown", async () => {
    renderScreen(
      reading({
        signers: [
          {
            role: 2,
            words: "transactions.doScreen.signers.each" as MessageKey,
            wallets: () => [DO_OTHER_WALLET],
            pick: { complete: () => true, helps: () => true },
          },
        ],
      })
    );
    const box = await screen.findByRole("checkbox", {
      name: shortHex(DO_OTHER_WALLET),
    });
    expect(box).toBeEnabled();
    await toReview();
    expect(box).toBeDisabled();
  });
});
