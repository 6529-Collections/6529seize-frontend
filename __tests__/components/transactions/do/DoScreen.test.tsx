import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import DoScreen from "@/components/transactions/do/DoScreen";
import type { MessageKey } from "@/i18n/messages";
import type { CheckedDraft } from "@/lib/chain-transactions/checkedDraft";
import type {
  DoBody,
  DoEntry,
  DoField,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import type { Quote } from "@/lib/chain-transactions/flow";
import type { Cover } from "@/lib/chain-transactions/reads";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";
import {
  DELEGATION_TEST_ENTRY,
  DO_COLLECTION,
  DO_OTHER_WALLET,
  DO_TOKEN,
  DO_WALLET,
} from "@/tests/support/doScreenEntries";

/**
 * A /transactions/do screen (DoScreen.tsx) from its entry: a link's value
 * the entry refuses stops it before anything is read; the entry's check
 * of the body shows where it stands, and no draft is asked for until it
 * is clear; a read of the item picked that fails says so, with Try again;
 * at Sign the entry's last look at the checked draft comes before the
 * wallet.
 */

let mockSearch = new URLSearchParams();
let mockWallet: string | null = DO_WALLET;
/** The fee the probe shows; null while it is still asked. */
let mockShown: Quote | null = null;
const mockQuote = jest.fn((_input: { readonly key: string | null }) => ({
  data: mockShown ?? undefined,
  isPending: mockShown === null,
  isError: false,
  error: null,
  refetch: jest.fn(),
}));
const mockDraftChecked = jest.fn<Promise<CheckedDraft>, unknown[]>();
const mockSign = jest.fn<Promise<void>, unknown[]>();
/** The record signDo keeps: none, so only what it was made from is read. */
const mockRecord = jest.fn<null, unknown[]>(() => null);
/** What GET /v1/ops gives: the delegation's operation, at rule version 99. */
const OPS = {
  ruleVersion: 99,
  currencyAsset: `0x${"0e".repeat(32)}`,
  maxValidityMs: 600_000,
  names: new Set([SIGNED_OPS.DELEGATION_SET.codec.name]),
  schemas: [],
};
let mockOps = OPS;
const mockBase = {
  ready: true,
  open: true,
  wallet: DO_WALLET,
  connected: DO_WALLET,
  ops: {
    isError: false,
    isPending: false,
    refetch: jest.fn(),
  },
  network: { data: null },
  identity: {
    data: null,
    isError: false,
    isPending: false,
    refetch: jest.fn(),
  },
};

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
  useTxBase: () => ({
    ...mockBase,
    wallet: mockWallet,
    ops: { ...mockBase.ops, data: mockOps },
  }),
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
jest.mock("@/lib/chain-transactions/opRecords", () => ({
  ...jest.requireActual("@/lib/chain-transactions/opRecords"),
  signedOpRecord: (...args: unknown[]) => mockRecord(...args),
}));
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

/** A value a fixed field gives (entry.ts `DoJson`). */
type FixedValue = ReturnType<Extract<DoField, { kind: "fixed" }>["value"]>;

const fixed = (value: FixedValue): DoField => ({
  kind: "fixed",
  value: () => value,
});

/** Every field of the body set by the screen: the form is filled at once. */
const ALL_FIXED: Readonly<Record<string, DoField>> = {
  collection: fixed(DO_COLLECTION),
  delegate: fixed(DO_OTHER_WALLET),
  useCase: fixed(1),
  allTokens: fixed(0),
  tokenId: fixed(DO_TOKEN),
  expiry: fixed("1798761600"),
};

/** The entry's own words when its check refuses. */
const NO: DoSay = {
  words: "transactions.doScreen.problem.handle" as MessageKey,
};
const NO_TEXT = "A handle is 3 to 15 letters, digits or underscores.";
const ONLY: DoSay = { words: "transactions.doScreen.field" as MessageKey };

const entryWith = (more: Partial<DoEntry>): DoEntry => ({
  ...DELEGATION_TEST_ENTRY,
  fields: ALL_FIXED,
  ...more,
});

/** The key of the last draft the fee probe was asked for; null for none. */
const lastQuoteKey = (): string | null =>
  mockQuote.mock.calls.at(-1)?.[0].key ?? null;

function renderScreen(entry: DoEntry) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DoScreen entry={entry} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  mockSearch = new URLSearchParams();
  mockWallet = DO_WALLET;
  mockShown = null;
  mockOps = OPS;
  mockQuote.mockClear();
  mockDraftChecked.mockReset();
  mockSign.mockReset();
  mockRecord.mockClear();
});

describe("DoScreen: a kind of change the network doesn't take yet", () => {
  const NOT_YET = "The 6529 Network doesn't take this kind of change yet.";

  it("says so, reads nothing and asks for no fee when GET /v1/ops doesn't list it", () => {
    mockOps = { ...OPS, names: new Set<string>() };
    const reads = jest.fn(() => Promise.resolve(null));
    renderScreen(entryWith({ reads }));
    expect(screen.queryAllByText(NOT_YET)).toHaveLength(1);
    expect(reads).not.toHaveBeenCalled();
    expect(mockQuote).not.toHaveBeenCalled();
  });

  it("says the same before the rule version its operation opens at", () => {
    const later = jest.replaceProperty(SIGNED_OPS, "DELEGATION_SET", {
      ...SIGNED_OPS.DELEGATION_SET,
      fromRule: OPS.ruleVersion + 1,
    });
    try {
      const reads = jest.fn(() => Promise.resolve(null));
      renderScreen(entryWith({ reads }));
      expect(screen.queryAllByText(NOT_YET)).toHaveLength(1);
      expect(reads).not.toHaveBeenCalled();
      expect(mockQuote).not.toHaveBeenCalled();
    } finally {
      later.restore();
    }
  });

  it("opens the form at the rule version its operation opens at", async () => {
    const later = jest.replaceProperty(SIGNED_OPS, "DELEGATION_SET", {
      ...SIGNED_OPS.DELEGATION_SET,
      fromRule: OPS.ruleVersion,
    });
    try {
      const reads = jest.fn(() => Promise.resolve(null));
      renderScreen(entryWith({ reads }));
      await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(NOT_YET)).not.toBeInTheDocument();
    } finally {
      later.restore();
    }
  });
});

describe("DoScreen: a link's values", () => {
  it("stops at a value the entry refuses, before anything is read", () => {
    const reads = jest.fn(() => Promise.resolve(null));
    mockSearch = new URLSearchParams("wave=abc");
    renderScreen(
      entryWith({ reads, query: { wave: (value) => /^\d+$/.test(value) } })
    );
    expect(
      screen.getByText(
        "This link has something this page can't use, so it hasn't looked anything up. Go back and open it again from where you found it."
      )
    ).toBeInTheDocument();
    expect(reads).not.toHaveBeenCalled();
  });

  it("stops at a refused value even before a wallet signs in", () => {
    mockWallet = null;
    mockSearch = new URLSearchParams("wave=abc");
    renderScreen(
      entryWith({ query: { wave: (value) => /^\d+$/.test(value) } })
    );
    expect(
      screen.getByText(
        "This link has something this page can't use, so it hasn't looked anything up. Go back and open it again from where you found it."
      )
    ).toBeInTheDocument();
  });

  it("reads with a value the entry takes", async () => {
    const reads = jest.fn(() => Promise.resolve(null));
    mockSearch = new URLSearchParams("wave=42");
    renderScreen(
      entryWith({ reads, query: { wave: (value) => /^\d+$/.test(value) } })
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));
    expect(reads.mock.calls[0]).toEqual([
      expect.objectContaining({ params: { wave: "42" } }),
    ]);
  });

  it("can't fill in a change whose own preset is wrong, reads nothing and names it in the console", async () => {
    const reads = jest.fn(() => Promise.resolve(null));
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    renderScreen(
      entryWith({
        reads,
        fields: {
          ...ALL_FIXED,
          useCase: {
            kind: "flags",
            bits: [
              { value: 1, words: "transactions.where.coming" as MessageKey },
              { value: 2, words: "transactions.where.onPages" as MessageKey },
            ],
          },
        },
        preset: () => ({ useCase: 4 }),
      })
    );
    expect(
      await screen.findByText("This page can't fill in this change yet.")
    ).toBeInTheDocument();
    expect(reads).not.toHaveBeenCalled();
    expect(mockQuote).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledWith(
      "/transactions/do/test-delegation: the screen can't start: preset gives useCase a flag it doesn't offer, or no whole number"
    );
    logged.mockRestore();
  });

  it("can't fill in a change with a field nothing can fill, and reads nothing for it", async () => {
    const reads = jest.fn(() => Promise.resolve(null));
    // The expiry is the entry's own and also what the token picked sets:
    // the entry's mistake, so the form can't fill it.
    renderScreen(
      entryWith({
        reads,
        fields: {
          ...ALL_FIXED,
          tokenId: { kind: "pick", items: () => [], fills: ["expiry"] },
        },
      })
    );
    expect(
      await screen.findByText("This page can't fill in this change yet.")
    ).toBeInTheDocument();
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(reads).not.toHaveBeenCalled();
    expect(mockQuote).not.toHaveBeenCalled();
  });
});

describe("DoScreen: the entry's check before signing", () => {
  it("says it is checking, then shows the entry's words when it refuses, and asks for no draft", async () => {
    const check = jest.fn(() => Promise.resolve(NO));
    renderScreen(entryWith({ check }));
    expect(
      await screen.findByText("Checking this change…")
    ).toBeInTheDocument();
    expect(await screen.findByText(NO_TEXT)).toBeInTheDocument();
    expect(check).toHaveBeenCalledTimes(1);
    expect(lastQuoteKey()).toBeNull();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("asks for the draft's fee once the check is clear", async () => {
    const check = jest.fn(() => Promise.resolve(null));
    renderScreen(entryWith({ check }));
    await waitFor(() => expect(check).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(lastQuoteKey()).not.toBeNull());
    expect(screen.queryByText("Checking this change…")).not.toBeInTheDocument();
  });

  it("says it couldn't check when the check fails, and Try again checks again", async () => {
    const check = jest
      .fn<Promise<DoSay | null>, []>()
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValue(null);
    renderScreen(entryWith({ check }));
    expect(
      await screen.findByText(
        "This page couldn't check this change with the 6529 Network, so it can't be signed yet. Try again in a moment."
      )
    ).toBeInTheDocument();
    expect(lastQuoteKey()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(check).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(lastQuoteKey()).not.toBeNull());
  });
});

describe("DoScreen: reading the item picked", () => {
  it("says the read failed, asks for no draft, and Try again reads it again", async () => {
    const read = jest
      .fn<Promise<unknown>, []>()
      .mockRejectedValueOnce(new Error("down"))
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue({ ok: true });
    const entry = entryWith({
      fields: {
        ...ALL_FIXED,
        tokenId: {
          kind: "pick",
          items: () => [{ key: "only", value: DO_TOKEN, say: ONLY }],
          read,
        },
      },
      prefill: () => ({ tokenId: DO_TOKEN }),
    });
    renderScreen(entry);
    expect(
      await screen.findByText(
        "This page couldn't look up the item you chose.",
        {},
        { timeout: 4000 }
      )
    ).toBeInTheDocument();
    expect(lastQuoteKey()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(3));
    await waitFor(() =>
      expect(
        screen.queryByText("This page couldn't look up the item you chose.")
      ).not.toBeInTheDocument()
    );
    await waitFor(() => expect(lastQuoteKey()).not.toBeNull());
  });
});

/** A pick item named "Chosen: <key>" on the screen. */
const named = (key: string, value: unknown) => ({
  key,
  value,
  say: {
    words: "transactions.doScreen.document.file" as MessageKey,
    values: { name: key },
  },
});

describe("DoScreen: what the item picked carries", () => {
  it("gives the entry what the item picked carries, under its field's name", async () => {
    renderScreen(
      entryWith({
        fields: {
          ...ALL_FIXED,
          tokenId: {
            kind: "pick",
            items: () => [{ ...named("a", DO_TOKEN), found: "carried" }],
          },
        },
        guard: (_body, _reads, _ctx, found) =>
          found["tokenId"] === "carried" ? NO : null,
      })
    );
    fireEvent.click(await screen.findByLabelText("Chosen: a"));
    expect(await screen.findByText(NO_TEXT)).toBeInTheDocument();
  });
});

describe("DoScreen: choosing the form", () => {
  it("empties every pick when the person chooses another form, a pick both share too", async () => {
    renderScreen(
      entryWith({
        fields: {
          ...ALL_FIXED,
          tokenId: {
            kind: "pick",
            items: () => [named("first", DO_TOKEN), named("second", DO_TOKEN)],
          },
        },
        forms: [
          {
            op: "DELEGATION_SET",
            say: { words: "transactions.records.words.scopeIdentity" },
          },
          {
            op: "DELEGATION_REVOKE",
            say: { words: "transactions.records.words.scopeWallet" },
          },
        ],
      })
    );
    fireEvent.click(await screen.findByLabelText("Chosen: second"));
    expect(screen.getByLabelText("Chosen: second")).toBeChecked();
    expect(screen.getByLabelText("The whole identity")).toBeChecked();

    fireEvent.click(screen.getByLabelText("One wallet"));
    expect(screen.getByLabelText("One wallet")).toBeChecked();
    // The other form has the same pick, and nothing in it is picked.
    expect(screen.getByLabelText("Chosen: second")).not.toBeChecked();
    expect(screen.getByLabelText("Chosen: first")).not.toBeChecked();
  });
});

describe("DoScreen: the form the chain decides", () => {
  it("drops a pick the form it switches to lacks, and keeps the pick that decided it", async () => {
    renderScreen(
      entryWith({
        fields: {
          ...ALL_FIXED,
          useCase: {
            kind: "pick",
            items: () => [named("set", 1), named("revoke", 2)],
          },
        },
        forms: [
          { op: "DELEGATION_SET", say: ONLY },
          {
            op: "DELEGATION_REVOKE",
            say: ONLY,
            fields: {
              holder: {
                kind: "pick",
                items: () => [named("h1", `0x${"11".repeat(32)}`)],
              },
            },
          },
        ],
        formOf: (body) =>
          Number(body["useCase"]) === 2
            ? "DELEGATION_REVOKE"
            : "DELEGATION_SET",
      })
    );
    fireEvent.click(await screen.findByLabelText("Chosen: revoke"));
    fireEvent.click(await screen.findByLabelText("Chosen: h1"));
    expect(screen.getByLabelText("Chosen: h1")).toBeChecked();

    // The form now signing has no holder: its pick goes.
    fireEvent.click(screen.getByLabelText("Chosen: set"));
    await waitFor(() =>
      expect(screen.queryByLabelText("Chosen: h1")).not.toBeInTheDocument()
    );
    expect(screen.getByLabelText("Chosen: set")).toBeChecked();

    // Back to the form with a holder: the pick that decided it stays, and
    // the holder picked before is gone.
    fireEvent.click(screen.getByLabelText("Chosen: revoke"));
    expect(await screen.findByLabelText("Chosen: h1")).not.toBeChecked();
    expect(screen.getByLabelText("Chosen: revoke")).toBeChecked();
  });
});

describe("DoScreen: a file field's item", () => {
  it("fills a field the form never shows with what the item picked sets", async () => {
    const PICKED: DoSay = {
      words: "transactions.doScreen.signers.head" as MessageKey,
    };
    const { useCase: _set, ...rest } = ALL_FIXED;
    const entry = entryWith({
      fields: {
        ...rest,
        tokenId: {
          kind: "file",
          read: () => [
            { key: "a", value: DO_TOKEN, say: PICKED, sets: { useCase: 2 } },
          ],
          fills: ["useCase"],
        },
      },
    });
    renderScreen(entry);
    const input = await screen.findByLabelText(/^Token/);
    // The use case ("Use") has no input of its own.
    expect(screen.queryByLabelText(/^Use/)).not.toBeInTheDocument();
    const bytes = new TextEncoder().encode("a\n");
    const file = new File([bytes], "tokens.txt");
    Object.defineProperty(file, "arrayBuffer", {
      value: () => Promise.resolve(bytes.buffer),
    });
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(await screen.findByLabelText("Also signing"));
    // The body asked for takes the use case from the item picked.
    await waitFor(() => expect(lastQuoteKey()).toContain('"useCase":2'));
    expect(screen.queryByLabelText(/^Use/)).not.toBeInTheDocument();
  });
});

describe("DoScreen: a field the item picked sets, as the entry sees it", () => {
  // As burning NFTs: the class comes from the item picked, and the entry's
  // notes, guard and check read it from the body. Two of a class are
  // burned; the wallet holds one of class 2 and five of class 3.
  const HELD: Readonly<Record<string, number>> = { "2": 1, "3": 5 };
  const BURNED = 2;
  const MOST: DoSay = {
    words: "transactions.doScreen.problem.tooMany" as MessageKey,
    values: { max: "1" },
  };
  const MOST_TEXT = "This holds at most 1.";
  const classOf = (body: DoBody): string | null =>
    body["useCase"] === undefined ? null : String(body["useCase"]);

  const burning = (check?: NonNullable<DoEntry["check"]>) => {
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
      ...(check === undefined ? {} : { check }),
    });
  };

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
    renderScreen(burning(check));
    fireEvent.click(await screen.findByLabelText("Chosen: b"));
    await waitFor(() => expect(lastQuoteKey()).toContain('"useCase":3'));
    expect(check.mock.lastCall?.[0]["useCase"]).toBe(3);
    expect(screen.queryAllByText("Chosen: class 3")).toHaveLength(1);
    expect(screen.queryAllByText(MOST_TEXT)).toHaveLength(0);
  });
});

describe("DoScreen: Sign", () => {
  const SHOWN: Quote = { about: 10n, most: 20n, maxWork: 100n, cover: null };
  const CHECKED = {
    draft: {},
    typedData: { primaryType: "DelegationSet" },
    txId: `0x${"aa".repeat(32)}`,
  } as unknown as CheckedDraft;
  const EXPIRY = "1798761600";
  type Look = NonNullable<DoEntry["beforeSign"]>;

  /** The token picked sets the expiry, which the form never shows. */
  const signing = (beforeSign: Look) => {
    const { tokenId: _picked, expiry: _set, ...rest } = ALL_FIXED;
    return entryWith({
      fields: {
        ...rest,
        tokenId: {
          kind: "pick",
          items: () => [{ ...named("a", DO_TOKEN), sets: { expiry: EXPIRY } }],
          fills: ["expiry"],
        },
      },
      beforeSign,
    });
  };

  /** Picks the token, then Continue, then Sign. */
  async function toSign() {
    fireEvent.click(await screen.findByLabelText("Chosen: a"));
    const go = screen.getByRole("button", { name: "Continue" });
    await waitFor(() => expect(go).toBeEnabled());
    fireEvent.click(go);
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign and send" })
    );
  }

  beforeEach(() => {
    mockShown = SHOWN;
    mockDraftChecked.mockResolvedValue(CHECKED);
    mockSign.mockResolvedValue(undefined);
  });

  it("looks at the body asked for and the fee limit shown, then signs", async () => {
    const beforeSign = jest.fn<DoSay | null, Parameters<Look>>(() => null);
    renderScreen(signing(beforeSign));
    await toSign();
    await waitFor(() => expect(mockSign).toHaveBeenCalledTimes(1));
    expect(beforeSign).toHaveBeenCalledTimes(1);
    const call = beforeSign.mock.lastCall;
    expect(call?.[0]).toBe(CHECKED.typedData);
    // Only the body asked for has the expiry the token picked set.
    expect(call?.[1]["expiry"]).toBe(EXPIRY);
    expect(call?.[3].mostFee).toBe(20n);
  });

  it("signs nothing when the entry's look refuses, and says why in its words", async () => {
    renderScreen(signing(() => NO));
    await toSign();
    expect(await screen.findByText(NO_TEXT)).toBeInTheDocument();
    expect(mockDraftChecked).toHaveBeenCalledTimes(1);
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("asks to type a value the item picked sets, as the change asked for has it", async () => {
    renderScreen({
      ...signing(() => null),
      confirm: {
        kind: "type",
        words: "transactions.doScreen.confirmType" as MessageKey,
        text: (body: DoBody) => String(body["expiry"] ?? "nothing"),
      },
    });
    fireEvent.click(await screen.findByLabelText("Chosen: a"));
    const go = screen.getByRole("button", { name: "Continue" });
    await waitFor(() => expect(go).toBeEnabled());
    fireEvent.click(go);
    const sign = await screen.findByRole("button", { name: "Sign and send" });
    // The form never shows the expiry: only the body asked for has it.
    const typed = screen.queryAllByLabelText(
      `Type ${EXPIRY} exactly to go on.`
    );
    expect(typed).toHaveLength(1);
    expect(sign).toBeDisabled();
    fireEvent.change(typed[0]!, { target: { value: EXPIRY } });
    expect(sign).toBeEnabled();
  });

  /** A sponsorship that pays this wallet's fee. */
  const COVER: Cover = {
    allowanceId: `0x${"77".repeat(32)}`,
    sponsor: `0x${"55".repeat(20)}`,
    covers: [],
    address: true,
    left: 1_000_000n,
    expiresAt: Date.UTC(2027, 0, 1),
    paysFailures: false,
  };

  /** The wallet signs, and the change goes out: the record is kept then. */
  const sends = () =>
    mockSign.mockImplementation((...args: unknown[]) => {
      (args[3] as () => void)();
      return Promise.resolve();
    });

  it("drafts with the sponsorship the fee line names, and keeps the record with it", async () => {
    mockShown = { ...SHOWN, cover: COVER };
    sends();
    renderScreen(signing(() => null));
    await toSign();
    await waitFor(() => expect(mockSign).toHaveBeenCalledTimes(1));
    expect(
      screen.getAllByText(
        `Fee paid by ${shortHex(COVER.sponsor)}'s sponsorship.`
      ).length
    ).toBeGreaterThan(0);
    expect(mockDraftChecked.mock.calls[0]?.[0]).toMatchObject({
      feeMode: 1,
      sponsorRef: COVER.allowanceId,
    });
    expect(mockRecord.mock.calls[0]?.[1]).toMatchObject({
      sponsor: COVER.sponsor,
    });
  });

  it("drafts with no sponsorship when the wallet pays its own fee, and keeps the record so", async () => {
    sends();
    renderScreen(signing(() => null));
    await toSign();
    await waitFor(() => expect(mockSign).toHaveBeenCalledTimes(1));
    const asked = mockDraftChecked.mock.calls[0]?.[0];
    expect(asked).not.toHaveProperty("feeMode");
    expect(asked).not.toHaveProperty("sponsorRef");
    expect(mockRecord.mock.calls[0]?.[1]).toMatchObject({ sponsor: null });
  });

  it("signs nothing when the entry's look fails, and says the draft couldn't be checked", async () => {
    renderScreen(
      signing(() => {
        throw new Error("look failed");
      })
    );
    await toSign();
    expect(
      await screen.findByText(
        "This page couldn't check this change before your wallet signs it, so nothing was signed. Try again in a moment."
      )
    ).toBeInTheDocument();
    expect(mockSign).not.toHaveBeenCalled();
  });
});
