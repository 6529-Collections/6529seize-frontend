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
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { CheckedDraft } from "@/lib/chain-transactions/checkedDraft";
import type { DoEntry, DoSay } from "@/lib/chain-transactions/do/entry";
import type { Quote } from "@/lib/chain-transactions/flow";
import {
  SIGNED_OPS,
  type SignedOpName,
} from "@/lib/chain-transactions/signedOps";
import {
  DO_OTHER_WALLET,
  DO_TOKEN,
  DO_WALLET,
} from "@/tests/support/doScreenEntries";

import { ALL_FIXED, entryWith, fixed, named, ONLY } from "./doScreenTestUtils";

/**
 * The review on a /transactions/do screen stands only for the change it
 * shows: Sign stays off once a read that refreshes makes the entry's guard
 * or its check refuse, a typed confirmation counts only for the text asked
 * for now and never for an empty one, the wallet the change was asked for
 * is the one that signs it, and who else signs can't change under it. A
 * read that refreshes and changes the change asked for (an item picked, a
 * field the screen sets, the form the chain decides or the nonce lane)
 * takes the screen back to the form, which says so, also while the check
 * still runs, whether that check then passes or fails. A wallet picked to
 * sign after a check fails leaves the failure's words up. A read that
 * refreshes with the same data, a minute later, leaves the review up. The
 * clock stands still unless a test moves it.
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

/** The line the screen shows when it goes back to the form. */
const CHANGED_TEXT =
  "This change was updated while you were reviewing it. Look it over again, then press Continue.";

/**
 * What the test's entry reads: whether the change is refused, a name, the
 * token its pick offers, the expiry the screen sets, the form the chain
 * decides, and the nonce lane.
 */
interface Reads {
  readonly taken: boolean;
  readonly name: string;
  readonly token: Hex;
  readonly expiry: string;
  readonly form: SignedOpName;
  readonly lane: number;
}
const START: Reads = {
  taken: false,
  name: "alpha",
  token: DO_TOKEN,
  expiry: "1798761600",
  form: "DELEGATION_SET",
  lane: 0,
};
let latest: Reads = START;

/**
 * The time Date.now gives in each test, the instant of the minute clock
 * above, so nothing in the file goes stale by time alone.
 */
const START_MS = Date.UTC(2026, 11, 11, 12, 0);
let clock: jest.SpyInstance<number, []>;

/** The test's entry, reading `latest` each time its reads run. */
const reading = (more: Partial<DoEntry>): DoEntry =>
  entryWith({ reads: () => Promise.resolve(latest), ...more });

/** The test's entry, its token picked from the one its reads offer. */
const { tokenId: _picked, ...REST_FIXED } = ALL_FIXED;
const picking = (): DoEntry =>
  reading({
    fields: {
      ...REST_FIXED,
      tokenId: {
        kind: "pick",
        items: (reads) => [named("a", (reads as Reads).token)],
      },
    },
  });

/** The test's entry, with a wallet the person can pick to co-sign. */
const coSigning = (): DoEntry =>
  reading({
    signers: [
      {
        role: 2,
        words: "transactions.doScreen.signers.each" as MessageKey,
        wallets: () => [DO_OTHER_WALLET],
        pick: { complete: () => true, helps: () => true },
      },
    ],
  });

/** The token the pick offers once its reads refresh. */
const OTHER_TOKEN: Hex = `0x${"00".repeat(31)}08`;

/** The fields the screen sets in two forms of the same body. */
const KEYED = { scope: fixed(1), holder: fixed(`0x${"11".repeat(32)}`) };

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

/** Continue, once it can be pressed. */
async function pressContinue(): Promise<void> {
  const go = await screen.findByRole("button", { name: "Continue" });
  await waitFor(() => expect(go).toBeEnabled());
  fireEvent.click(go);
}

/** Continue, then the review's Sign button. */
async function toReview(): Promise<HTMLElement> {
  await pressContinue();
  return screen.findByRole("button", { name: "Sign and send" });
}

/**
 * The check at Continue held open; the function lets it finish, or fail
 * with `error` where one is given.
 */
function heldCheck(error?: Error): () => void {
  let finish = (): void => undefined;
  mockDraftChecked.mockImplementationOnce(
    () =>
      new Promise<CheckedDraft>((resolve, reject) => {
        finish = () => {
          if (error === undefined) {
            resolve(CHECKED);
          } else {
            reject(error);
          }
        };
      })
  );
  return () => finish();
}

/** A check that fails: the draft sent back isn't the one asked for. */
const MISMATCH = new ChainOperationError(
  "draft_mismatch",
  "The draft sent back isn't the one asked for."
);
const MISMATCH_TEXT =
  "The 6529 Network sent back something other than what you asked for, so nothing was signed.";

beforeEach(() => {
  clock = jest.spyOn(Date, "now").mockReturnValue(START_MS);
  latest = START;
  mockConnected = DO_WALLET;
  mockQuote.mockClear();
  mockDraftChecked.mockReset();
  mockDraftChecked.mockResolvedValue(CHECKED);
  mockSign.mockReset();
  mockSign.mockResolvedValue(undefined);
});

afterEach(() => {
  clock.mockRestore();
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
    renderScreen(coSigning());
    const box = await screen.findByRole("checkbox", {
      name: shortHex(DO_OTHER_WALLET),
    });
    expect(box).toBeEnabled();
    await toReview();
    expect(box).toBeDisabled();
  });

  it("keeps a failed check's words, and a wallet picked to sign after them", async () => {
    mockDraftChecked.mockRejectedValueOnce(MISMATCH);
    renderScreen(coSigning());
    const box = await screen.findByRole("checkbox", {
      name: shortHex(DO_OTHER_WALLET),
    });
    await pressContinue();
    await screen.findByText(MISMATCH_TEXT);
    fireEvent.click(box);
    expect(box).toBeChecked();
    expect(screen.queryByText(MISMATCH_TEXT)).not.toBeNull();
    expect(screen.queryByText(CHANGED_TEXT)).toBeNull();
  });

  it("goes back to the form, and says so, once a read that refreshes changes the item picked", async () => {
    const { client } = renderScreen(picking());
    fireEvent.click(await screen.findByLabelText("Chosen: a"));
    await toReview();
    latest = { ...latest, token: OTHER_TOKEN };
    await refresh(client);
    await waitFor(() =>
      expect(screen.queryByText(CHANGED_TEXT)).not.toBeNull()
    );
    expect(screen.queryByRole("button", { name: "Sign and send" })).toBeNull();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("goes back to the form, and says so, once a read that refreshes changes the form the chain decides", async () => {
    // Both forms ask for the same body: only the form changes.
    latest = { ...latest, form: "DELEGATION_REVOKE" };
    const { client } = renderScreen(
      reading({
        forms: [
          { op: "DELEGATION_REVOKE", say: ONLY, fields: KEYED },
          { op: "DELEGATION_RENOUNCE", say: ONLY, fields: KEYED },
        ],
        formOf: (_body, reads) => (reads as Reads).form,
      })
    );
    await toReview();
    latest = { ...latest, form: "DELEGATION_RENOUNCE" };
    await refresh(client);
    await waitFor(() =>
      expect(screen.queryByText(CHANGED_TEXT)).not.toBeNull()
    );
    expect(screen.queryByRole("button", { name: "Sign and send" })).toBeNull();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("goes back to the form, and says so, once a read that refreshes changes a field the screen sets", async () => {
    const { client } = renderScreen(
      reading({
        fields: {
          ...ALL_FIXED,
          expiry: {
            kind: "fixed",
            value: (_body, reads) => (reads as Reads).expiry,
          },
        },
      })
    );
    await toReview();
    latest = { ...latest, expiry: "1798848000" };
    await refresh(client);
    await waitFor(() =>
      expect(screen.queryByText(CHANGED_TEXT)).not.toBeNull()
    );
    expect(screen.queryByRole("button", { name: "Sign and send" })).toBeNull();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("goes back to the form, and says so, once a read that refreshes while the check runs changes the item picked", async () => {
    const finish = heldCheck();
    const { client } = renderScreen(picking());
    fireEvent.click(await screen.findByLabelText("Chosen: a"));
    await pressContinue();
    await waitFor(() => expect(mockDraftChecked).toHaveBeenCalledTimes(1));
    latest = { ...latest, token: OTHER_TOKEN };
    await refresh(client);
    await act(async () => {
      finish();
    });
    await waitFor(() =>
      expect(screen.queryByText(CHANGED_TEXT)).not.toBeNull()
    );
    expect(screen.queryByRole("button", { name: "Sign and send" })).toBeNull();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("goes back to the form, and says so, once a read that refreshes while the check runs changes the item picked and the check then fails", async () => {
    const fail = heldCheck(MISMATCH);
    const { client } = renderScreen(picking());
    fireEvent.click(await screen.findByLabelText("Chosen: a"));
    await pressContinue();
    await waitFor(() => expect(mockDraftChecked).toHaveBeenCalledTimes(1));
    latest = { ...latest, token: OTHER_TOKEN };
    await refresh(client);
    await act(async () => {
      fail();
    });
    await waitFor(() =>
      expect(screen.queryByText(CHANGED_TEXT)).not.toBeNull()
    );
    expect(screen.queryByText(MISMATCH_TEXT)).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign and send" })).toBeNull();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("goes back to the form, and says so, once a read that refreshes changes the nonce lane", async () => {
    const { client } = renderScreen(
      reading({ lane: (_body, reads) => (reads as Reads).lane })
    );
    await toReview();
    latest = { ...latest, lane: 1 };
    await refresh(client);
    await waitFor(() =>
      expect(screen.queryByText(CHANGED_TEXT)).not.toBeNull()
    );
    expect(screen.queryByRole("button", { name: "Sign and send" })).toBeNull();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("keeps the review up, and signs, once a read that refreshes a minute later finds the same data", async () => {
    const { client, rerender } = renderScreen(
      reading({ lane: (_body, reads) => (reads as Reads).lane })
    );
    const sign = await toReview();
    clock.mockReturnValue(START_MS + 60_000);
    latest = { ...latest };
    await refresh(client);
    rerender();
    expect(screen.queryByText(CHANGED_TEXT)).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign and send" })).toBe(sign);
    fireEvent.click(sign);
    await waitFor(() => expect(mockSign).toHaveBeenCalledTimes(1));
  });
});
