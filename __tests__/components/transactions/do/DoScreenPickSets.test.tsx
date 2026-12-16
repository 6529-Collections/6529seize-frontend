import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { Hex } from "viem";

import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import type { MessageKey } from "@/i18n/messages";
import type { DoBody, DoEntry, DoSay } from "@/lib/chain-transactions/do/entry";
import {
  SIGNED_OPS,
  type SignedOpName,
} from "@/lib/chain-transactions/signedOps";
import { DO_TOKEN, DO_WALLET } from "@/tests/support/doScreenEntries";

import { ALL_FIXED, entryWith, named, renderScreen } from "./doScreenTestUtils";

/**
 * What the item picked sets, as the /transactions/do screen reads it: a
 * pick fills fields the form never shows (`fills`), and each reader of the
 * body gets them: the form the chain decides (`formOf`), the entry's
 * guard, notes and check, whom the change acts for, and who else signs.
 * The fixed values aren't in that body: only the change asked for has them.
 */

type QuoteInput = {
  readonly key: string | null;
  readonly sponsorable: boolean;
};
/** The fee probe, never answered: what it was asked for is what counts. */
const mockQuote = jest.fn((_input: QuoteInput) => ({
  data: undefined,
  isPending: true,
  isError: false,
  error: null,
  refetch: jest.fn(),
}));
const mockBase = {
  ready: true,
  open: true,
  wallet: DO_WALLET,
  connected: DO_WALLET,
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
  useTxBase: () => mockBase,
}));
jest.mock("@/components/transactions/do/doFlow", () => ({
  ...jest.requireActual("@/components/transactions/do/doFlow"),
  useDoQuote: (input: QuoteInput) => mockQuote(input),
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

/** The key of the last draft the fee probe was asked for; null for none. */
const lastQuoteKey = (): string | null =>
  mockQuote.mock.calls.at(-1)?.[0].key ?? null;

beforeEach(() => {
  mockQuote.mockClear();
});

// As burning NFTs: the class comes from the item picked, and the entry
// reads it from the body. Two of a class are burned; the wallet holds one
// of class 2 and five of class 3.
const HELD: Readonly<Record<string, number>> = { "2": 1, "3": 5 };
const BURNED = 2;
const MOST: DoSay = {
  words: "transactions.doScreen.problem.tooMany" as MessageKey,
  values: { max: "1" },
};
const MOST_TEXT = "This holds at most 1.";
const SIGNER: Hex = "0x00000000000000000000000000000000000000b2";
const ALSO = "transactions.doScreen.signers.each" as MessageKey;

const classOf = (body: DoBody): string | null =>
  body["useCase"] === undefined ? null : String(body["useCase"]);

/** The form the chain decides: none until a class is picked. */
const formFor = (body: DoBody): SignedOpName | null =>
  classOf(body) === null ? null : "DELEGATION_SET";

/** A burn whose class the item picked sets: item a is class 2, b class 3. */
const burning = (more: Partial<DoEntry> = {}): DoEntry => {
  const { useCase: _set, ...rest } = ALL_FIXED;
  return entryWith({
    fields: {
      ...rest,
      tokenId: {
        kind: "pick",
        items: () => [
          { ...named("a", DO_TOKEN), sets: { useCase: 2 } },
          { ...named("b", DO_TOKEN), sets: { useCase: 3 } },
        ],
        fills: ["useCase"],
      },
    },
    notes: (body) => {
      const at = classOf(body);
      return at === null
        ? []
        : [
            {
              words: "transactions.doScreen.document.file" as MessageKey,
              values: { name: `class ${at}` },
            },
          ];
    },
    guard: (body) => {
      const at = classOf(body);
      return at !== null && (HELD[at] ?? 0) < BURNED ? MOST : null;
    },
    ...more,
  });
};

describe("DoScreen: a field the item picked sets, as the entry sees it", () => {
  it("refuses to burn more than the wallet holds of the class picked, and asks for no fee", async () => {
    renderScreen(burning());
    fireEvent.click(await screen.findByLabelText("Chosen: a"));
    await waitFor(() =>
      expect(screen.queryAllByText(MOST_TEXT)).toHaveLength(1)
    );
    expect(screen.queryAllByText("Chosen: class 2")).toHaveLength(1);
    expect(lastQuoteKey()).toBeNull();
  });

  it("gives the notes and the check the class picked, and asks for the fee of a burn the wallet holds enough for", async () => {
    const check = jest.fn((_body: DoBody) => Promise.resolve(null));
    renderScreen(burning({ check }));
    fireEvent.click(await screen.findByLabelText("Chosen: b"));
    await waitFor(() => expect(lastQuoteKey()).toContain('"useCase":3'));
    expect(check.mock.lastCall?.[0]["useCase"]).toBe(3);
    expect(screen.queryAllByText("Chosen: class 3")).toHaveLength(1);
    expect(screen.queryAllByText(MOST_TEXT)).toHaveLength(0);
  });

  it("decides the form from the class picked, which it waits for", async () => {
    renderScreen(burning({ formOf: formFor }));
    fireEvent.click(await screen.findByLabelText("Chosen: b"));
    await waitFor(() => expect(lastQuoteKey() ?? "").toContain('"useCase":3'));
  });

  it("decides the form without the fixed values, which only the change asked for carries", async () => {
    const formOf = jest.fn(formFor);
    renderScreen(burning({ formOf }));
    fireEvent.click(await screen.findByLabelText("Chosen: b"));
    // The expiry ALL_FIXED gives: in the change asked for, not in formOf's.
    await waitFor(() =>
      expect(lastQuoteKey() ?? "").toContain('"expiry":"1798761600"')
    );
    expect(formOf.mock.lastCall?.[0]["expiry"]).toBeUndefined();
  });

  it("looks for a sponsorship of the fee where the class picked says the wallet acts for itself", async () => {
    renderScreen(
      burning({
        actor: (body) => (body["useCase"] === 3 ? "wallet" : "identity"),
      })
    );
    fireEvent.click(await screen.findByLabelText("Chosen: b"));
    await waitFor(() => expect(lastQuoteKey()).toContain('"useCase":3'));
    expect(mockQuote.mock.lastCall?.[0].sponsorable).toBe(true);
  });

  it("lists who else signs from the class picked", async () => {
    renderScreen(
      burning({
        signers: [
          {
            role: 2,
            words: ALSO,
            wallets: (body) => (body["useCase"] === 3 ? [SIGNER] : []),
          },
        ],
      })
    );
    fireEvent.click(await screen.findByLabelText("Chosen: b"));
    await waitFor(() =>
      expect(screen.queryAllByText(shortHex(SIGNER))).toHaveLength(1)
    );
  });

  it("offers a wallet to sign by the class picked", async () => {
    renderScreen(
      burning({
        signers: [
          {
            role: 2,
            words: ALSO,
            wallets: () => [SIGNER],
            pick: {
              complete: (picked) => picked.length === 1,
              helps: (_picked, _wallet, body) => body["useCase"] === 3,
            },
          },
        ],
      })
    );
    fireEvent.click(await screen.findByLabelText("Chosen: b"));
    const tick = await screen.findByRole("checkbox", {
      name: shortHex(SIGNER),
    });
    expect(tick).toHaveProperty("disabled", false);
  });
});
