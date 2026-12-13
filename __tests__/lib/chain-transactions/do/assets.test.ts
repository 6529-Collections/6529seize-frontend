/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import type { HeldTokens } from "@/lib/chain-assets/reads";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { ASSETS_ENTRIES } from "@/lib/chain-transactions/do/entries/assets";
import type {
  DoContext,
  DoEntry,
  DoField,
} from "@/lib/chain-transactions/do/entry";
import { pickItemsProblems } from "@/lib/chain-transactions/do/pickRules";
import { refusalKey } from "@/lib/chain-transactions/records/index";
import { offeredGroups } from "@/lib/chain-transactions/rows";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";

/**
 * The assets group's /transactions/do screens: burning a token. What it
 * reads, the tokens it offers, and the refusals it sees before any draft,
 * in the record's own words for the chain's.
 */

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

const get = chainGatewayGet as jest.Mock;
const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const word = (byte: string) => `0x${byte.repeat(32)}` as Hex;
const WALLET = `0x${"ab".repeat(20)}` as Hex;
const MEME = word("0a");
const MOSS = word("0b");
const CURRENCY = word("00");

const ctx = (wallet: Hex | null = WALLET): DoContext => ({
  wallet,
  identity: null,
  params: {},
  signal: new AbortController().signal,
});

const entryOf = (slug: string): DoEntry => {
  const entry = ASSETS_ENTRIES.find((e) => e.slug === slug);
  if (entry === undefined) {
    throw new Error(`no entry ${slug}`);
  }
  return entry;
};

const fieldOf = (entry: DoEntry, name: string): DoField => {
  const field = entry.fields?.[name];
  if (field === undefined) {
    throw new Error(`no field ${name}`);
  }
  return field;
};

const held = (over: Partial<HeldTokens> = {}): HeldTokens => ({
  rows: [
    {
      assetId: CURRENCY,
      amount: 5000n,
      kind: 1,
      symbol: "FAKE6529",
      decimals: 18,
    },
    { assetId: MOSS, amount: 250n, kind: 2, symbol: "MOSS", decimals: 0 },
    { assetId: MEME, amount: 1234n, kind: 2, symbol: "MEME", decimals: 2 },
    { assetId: word("0c"), amount: 0n, kind: 2, symbol: "GONE", decimals: 0 },
  ],
  partial: false,
  ...over,
});

beforeEach(() => {
  get.mockReset();
});

describe("burning a token", () => {
  const burn = entryOf("burn-tokens");

  it("signs ASSET_BURN for the wallet itself, behind a tick, from its row", () => {
    expect(burn.op).toBe("ASSET_BURN");
    expect(burn.actor).toBe("wallet");
    expect(burn.lane).toBeUndefined();
    expect(SIGNED_OPS.ASSET_BURN.lanes).toContain(0);
    expect(burn.confirm).toEqual({
      kind: "tick",
      words: "transactions.do.tokenBurn.confirm",
    });
    const row = offeredGroups(new Set(["ASSET_BURN"]), true)
      .flatMap((g) => g.rows)
      .find((r) => r.op === "ASSET_BURN");
    expect(row?.id).toBe("tokenBurn");
    expect(burn.row).toBe(row?.id);
    expect(row?.where).toEqual({
      kind: "screen",
      href: "/transactions/do/burn-tokens",
    });
    expect(messages["transactions.do.tokenBurn.lede"]).toEqual(
      expect.any(String)
    );
  });

  it("reads what the connected wallet holds, and nothing without one", async () => {
    get.mockResolvedValueOnce([
      { assetId: MEME, amount: "1234", kind: 2, symbol: "MEME", decimals: 2 },
    ]);
    await expect(burn.reads?.(ctx())).resolves.toEqual({
      held: {
        rows: [
          {
            assetId: MEME,
            amount: 1234n,
            kind: 2,
            symbol: "MEME",
            decimals: 2,
          },
        ],
        partial: false,
      },
    });
    expect(get).toHaveBeenCalledWith(
      `/v1/assets/by-wallet/${WALLET}`,
      expect.objectContaining({
        query: expect.objectContaining({ at: "head" }),
      })
    );
    get.mockReset();
    await expect(burn.reads?.(ctx(null))).resolves.toEqual({
      held: "unknown",
    });
    expect(get).not.toHaveBeenCalled();
  });

  it("offers each token an identity made that the wallet holds, by symbol", () => {
    const field = fieldOf(burn, "assetId");
    expect(field.kind).toBe("pick");
    if (field.kind !== "pick") {
      return;
    }
    const items = field.items({ held: held() }, ctx());
    expect(items.map((item) => item.value)).toEqual([MEME, MOSS]);
    expect(items.map((item) => item.key)).toEqual([MEME, MOSS]);
    expect(pickItemsProblems(items)).toEqual([]);
    expect(items[0]?.say).toEqual({
      words: "transactions.do.token.pick.held",
      values: { amount: "12.34", symbol: "MEME", id: "0x0a0a…0a0a" },
    });
    expect(field.items({ held: "unknown" }, ctx())).toEqual([]);
    expect(fieldOf(burn, "amount")).toEqual({
      kind: "amount",
      asset: "assetId",
      min: 1n,
    });
  });

  it("refuses more than the wallet holds, in the record's words", () => {
    const guard = burn.guard;
    if (guard === undefined) {
      throw new Error("no guard");
    }
    const over = refusalKey("ASSET_BURN", { name: "INSUFFICIENT_BALANCE" });
    expect(over).toBe(
      "transactions.records.ASSET_BURN.refused.INSUFFICIENT_BALANCE"
    );
    const reads = { held: held() };
    expect(guard({ assetId: MEME, amount: 1235n }, reads, ctx())).toEqual({
      words: over,
    });
    for (const amount of [1234n, "1234", 1234, "1"]) {
      expect(guard({ assetId: MEME, amount }, reads, ctx())).toBeNull();
    }
    expect(guard({ assetId: MEME, amount: "1235" }, reads, ctx())).toEqual({
      words: over,
    });
    // Nothing picked or typed yet: the screen asks for the field itself.
    expect(guard({ assetId: MEME }, reads, ctx())).toBeNull();
    expect(guard({ amount: 1n }, reads, ctx())).toBeNull();
  });

  it("says when the wallet holds nothing to burn, or the read failed", () => {
    const guard = burn.guard;
    if (guard === undefined) {
      throw new Error("no guard");
    }
    expect(guard({}, { held: "unknown" }, ctx())).toEqual({
      words: "transactions.do.token.heldUnread",
    });
    const none = held({ rows: held().rows.slice(0, 1) });
    expect(guard({}, { held: none }, ctx())).toEqual({
      words: "transactions.do.tokenBurn.pick.none",
    });
    // A full page may leave a token out, so it doesn't say there is none.
    expect(guard({}, { held: { ...none, partial: true } }, ctx())).toBeNull();
    for (const key of [
      "transactions.do.token.heldUnread",
      "transactions.do.tokenBurn.pick.none",
      "transactions.do.tokenBurn.confirm",
      "transactions.records.ASSET_BURN.refused.INSUFFICIENT_BALANCE",
    ]) {
      expect(messages[key]).toEqual(expect.any(String));
    }
  });
});
