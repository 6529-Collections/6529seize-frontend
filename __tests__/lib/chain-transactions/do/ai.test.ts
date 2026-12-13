/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { readModel, type ModelFacts } from "@/lib/chain-ai/reads";
import { DO_ENTRIES } from "@/lib/chain-transactions/do/entries";
import {
  AI_ENTRIES,
  WITHDRAW_MODEL,
} from "@/lib/chain-transactions/do/entries/ai";
import type {
  DoContext,
  DoEntry,
  DoField,
  DoFound,
  DoPickItem,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import { reviewCheck } from "@/lib/chain-transactions/do/reviewCheck";
import {
  readOpRecords,
  type OpRecord,
} from "@/lib/chain-transactions/opRecords";
import { refusalKey } from "@/lib/chain-transactions/records";
import { offeredGroups } from "@/lib/chain-transactions/rows";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";

import { AI_VECTORS } from "../../chain-ai/fixtures/aiOpVectors";

/**
 * The ai group's /transactions/do entries: withdrawing a model listing,
 * written but not on the page yet. The models it offers, what it reads,
 * and the refusals it sees before any draft, in the record's own words
 * for the chain's.
 */

jest.mock("@/lib/chain-ai/reads", () => ({
  ...jest.requireActual("@/lib/chain-ai/reads"),
  readModel: jest.fn(),
}));
jest.mock("@/lib/chain-transactions/opRecords", () => ({
  ...jest.requireActual("@/lib/chain-transactions/opRecords"),
  readOpRecords: jest.fn(),
}));
jest.mock("@/lib/chain-transactions/records", () => {
  const actual = jest.requireActual("@/lib/chain-transactions/records");
  return { ...actual, refusalKey: jest.fn(actual.refusalKey) };
});

const read = readModel as jest.Mock;
const kept = readOpRecords as jest.Mock;
const wordsFor = refusalKey as jest.Mock;
const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;

const WALLET: Hex = "0x6813eb9362372eef6200f3b1dbc3f819671cba69";
const OTHER: Hex = `0x${"cd".repeat(20)}`;
/** The vectors' listing, whose ID MODEL_WITHDRAW's vector withdraws. */
const MODEL_ID = AI_VECTORS.MODEL_WITHDRAW.body.modelId;
const SECOND_ID: Hex = `0x${"0b".repeat(32)}`;

const ctx = (wallet: Hex | null = WALLET): DoContext => ({
  wallet,
  identity: null,
  params: {},
  signal: new AbortController().signal,
});

/** MODEL_REGISTER as this browser keeps it: integers in decimal. */
const listing = (over: Partial<OpRecord> = {}): OpRecord => ({
  txId: `0x${"01".repeat(32)}`,
  kind: "op",
  op: "MODEL_REGISTER",
  opType: 0x1001,
  opVersion: 1,
  from: WALLET,
  principal: null,
  body: { ...AI_VECTORS.MODEL_REGISTER.body, totalBytes: "2497281344" },
  feeMost: "1",
  signedAt: Date.UTC(2026, 11, 1, 12, 30),
  expiresAt: 0,
  ...over,
});

const facts = (over: Partial<ModelFacts> = {}): ModelFacts => ({
  modelId: MODEL_ID,
  number: 4,
  status: "listed",
  registrant: WALLET,
  kind: 1,
  license: "Apache-2.0",
  totalBytes: 2_497_281_344n,
  baseModelId: `0x${"00".repeat(32)}`,
  registeredAt: 1,
  withdrawnAt: 0,
  ...over,
});

const pickOf = (entry: DoEntry, name: string) => {
  const field: DoField | undefined = entry.fields?.[name];
  if (field?.kind !== "pick") {
    throw new Error(`no pick ${name}`);
  }
  return field;
};

/** The record's words for MODEL_WITHDRAW's refusal `name`. */
const refused = (name: string): DoSay => {
  const words = refusalKey("MODEL_WITHDRAW", { name });
  if (words === null) {
    throw new Error(`no words for ${name}`);
  }
  return { words };
};

beforeEach(() => {
  read.mockReset();
  kept.mockReset();
  kept.mockReturnValue([]);
});

describe("withdrawing a model listing", () => {
  const withdraw = WITHDRAW_MODEL;
  const pick = pickOf(withdraw, "modelId");
  const reads = withdraw.reads as NonNullable<DoEntry["reads"]>;
  const itemsOf = async (wallet: Hex | null = WALLET) => {
    const c = ctx(wallet);
    const r = await reads(c);
    return { items: pick.items(r, c), notes: pick.notes?.(r, c) ?? [] };
  };
  const guard = (found: DoFound, body = { modelId: MODEL_ID }) =>
    withdraw.guard?.(body, {}, ctx(), found);

  it("signs MODEL_WITHDRAW for the wallet itself, at an address of its own", () => {
    expect(withdraw).toMatchObject({
      op: "MODEL_WITHDRAW",
      row: "modelWithdraw",
      slug: "withdraw-model",
      actor: "wallet",
    });
    expect(withdraw.lane).toBeUndefined();
    expect(SIGNED_OPS.MODEL_WITHDRAW.lanes).toContain(0);
    expect(withdraw.confirm).toBeUndefined();
  });

  it("isn't on the page yet: its row still points to the 6529 validator app", () => {
    expect(AI_ENTRIES).toEqual([]);
    expect(DO_ENTRIES.some((e) => e.slug === "withdraw-model")).toBe(false);
    const row = offeredGroups(new Set(["MODEL_WITHDRAW"]), true)
      .flatMap((g) => g.rows)
      .find((r) => r.id === "modelWithdraw");
    expect(row?.where).toEqual({ kind: "validatorApp" });
  });

  it("offers each model the wallet listed from this browser, by its number on the list", async () => {
    kept.mockReturnValue([
      listing(),
      listing({ from: OTHER, txId: `0x${"02".repeat(32)}` }),
      listing({ op: "MODEL_WITHDRAW", body: { modelId: SECOND_ID } }),
    ]);
    read.mockResolvedValue(facts());
    const { items, notes } = await itemsOf();
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(MODEL_ID, expect.any(AbortSignal));
    expect(items).toEqual<DoPickItem[]>([
      {
        key: MODEL_ID,
        value: MODEL_ID,
        say: {
          words: "transactions.do.modelWithdraw.pick.model",
          values: { number: 4 },
        },
        lines: [
          {
            words: "transactions.do.modelWithdraw.pick.listedAt",
            values: { at: { kind: "time", ms: Date.UTC(2026, 11, 1, 12, 30) } },
          },
          {
            words: "transactions.do.modelWithdraw.pick.license",
            values: { license: "Apache-2.0" },
          },
        ],
      },
    ]);
    expect(notes).toEqual([]);
  });

  it("says an agent image is one, and leaves out a license the entry has none of", async () => {
    kept.mockReturnValue([listing()]);
    read.mockResolvedValue(facts({ kind: 2, license: null }));
    const [item] = (await itemsOf()).items;
    expect(item?.say).toEqual({
      words: "transactions.do.modelWithdraw.pick.agentImage",
      values: { number: 4 },
    });
    expect(item?.lines).toHaveLength(1);
  });

  it("says Other for the license the node names OTHER", async () => {
    kept.mockReturnValue([listing()]);
    read.mockResolvedValue(facts({ license: "OTHER" }));
    const [item] = (await itemsOf()).items;
    expect(item?.lines?.[1]).toEqual({
      words: "transactions.do.modelWithdraw.pick.licenseOther",
    });
  });

  const UNPICKABLE: readonly (readonly [
    string,
    Partial<ModelFacts>,
    string,
  ])[] = [
    ["withdrawn", { status: "withdrawn" }, "TARGET_INACTIVE"],
    [
      "listed again by another wallet",
      { registrant: OTHER },
      "NOT_AUTHORIZED_FOR_OBJECT",
    ],
  ];

  it.each(UNPICKABLE)(
    "shows a model %s, which can't be picked, with the chain's reason",
    async (_, over, name) => {
      kept.mockReturnValue([listing()]);
      read.mockResolvedValue(facts(over));
      const [item] = (await itemsOf()).items;
      expect(item?.unavailable).toEqual(refused(name));
    }
  );

  it("shows a listing the chain has no entry for by its ID, which can't be picked", async () => {
    kept.mockReturnValue([listing()]);
    read.mockResolvedValue(null);
    const [item] = (await itemsOf()).items;
    expect(item?.say).toEqual({
      words: "transactions.do.modelWithdraw.pick.byId",
      values: { id: `${MODEL_ID.slice(0, 10)}…${MODEL_ID.slice(-8)}` },
    });
    expect(item?.unavailable).toEqual(refused("NOT_FOUND"));
  });

  it("offers a model the chain didn't answer about, saying so, for the check at review to read again", async () => {
    kept.mockReturnValue([listing()]);
    read.mockResolvedValue("unknown");
    const [item] = (await itemsOf()).items;
    expect(item?.unavailable).toBeUndefined();
    expect(item?.lines?.[1]).toEqual({
      words: "transactions.do.modelWithdraw.pick.unread",
    });
  });

  it("says when there is nothing to pick, and reads nothing with no wallet connected", async () => {
    expect((await itemsOf()).notes).toEqual([
      { words: "transactions.do.modelWithdraw.pick.none" },
    ]);
    kept.mockReturnValue([listing()]);
    expect((await itemsOf(null)).items).toEqual([]);
    expect(kept).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
  });

  it("reads the model picked", async () => {
    read.mockResolvedValue(facts());
    const c = ctx();
    await expect(pick.read?.(MODEL_ID, c)).resolves.toEqual(facts());
    expect(read).toHaveBeenCalledWith(MODEL_ID, c.signal);
    await expect(pick.read?.(7, c)).resolves.toBe("unknown");
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("refuses, by the pick's read, what the chain would refuse, in the record's words", () => {
    expect(guard({ modelId: facts() })).toBeNull();
    expect(guard({ modelId: null })).toEqual(refused("NOT_FOUND"));
    expect(guard({ modelId: facts({ status: "withdrawn" }) })).toEqual(
      refused("TARGET_INACTIVE")
    );
    expect(guard({ modelId: facts({ registrant: OTHER }) })).toEqual(
      refused("NOT_AUTHORIZED_FOR_OBJECT")
    );
    expect(guard({ modelId: facts({ modelId: SECOND_ID }) })).toEqual(
      refused("NOT_FOUND")
    );
  });

  it("still refuses, as unchecked, a refusal the record has no words for", () => {
    wordsFor.mockReturnValueOnce(null);
    expect(guard({ modelId: facts({ status: "withdrawn" }) })).toEqual({
      words: "transactions.doCheck.unchecked",
    });
    expect(wordsFor).toHaveBeenLastCalledWith("MODEL_WITHDRAW", {
      name: "TARGET_INACTIVE",
    });
    expect(messages["transactions.doCheck.unchecked"]).toEqual(
      expect.any(String)
    );
  });

  it("refuses nothing before the pick's read has an answer", () => {
    expect(guard({})).toBeNull();
    expect(guard({ modelId: "unknown" })).toBeNull();
    expect(
      guard({ modelId: facts() }, { modelId: "0x01" } as never)
    ).toBeNull();
  });

  it("signs nothing at review until the model picked was read", async () => {
    const answer = (found: DoFound) =>
      reviewCheck(withdraw, { modelId: MODEL_ID }, {}, ctx(), found);
    await expect(answer({ modelId: facts() })).resolves.toEqual({
      kind: "clear",
    });
    await expect(answer({ modelId: "unknown" })).resolves.toEqual({
      kind: "unchecked",
      say: { words: "transactions.doCheck.unchecked" },
    });
    await expect(answer({})).resolves.toMatchObject({ kind: "unchecked" });
    await expect(
      answer({ modelId: facts({ status: "withdrawn" }) })
    ).resolves.toEqual({ kind: "refused", say: refused("TARGET_INACTIVE") });
  });

  it("has words for each line it shows and each refusal it sees first", () => {
    for (const key of [
      "transactions.do.modelWithdraw.lede",
      "transactions.do.modelWithdraw.fields.modelId.help",
      "transactions.do.modelWithdraw.pick.model",
      "transactions.do.modelWithdraw.pick.agentImage",
      "transactions.do.modelWithdraw.pick.byId",
      "transactions.do.modelWithdraw.pick.listedAt",
      "transactions.do.modelWithdraw.pick.license",
      "transactions.do.modelWithdraw.pick.licenseOther",
      "transactions.do.modelWithdraw.pick.unread",
      "transactions.do.modelWithdraw.pick.none",
      refused("NOT_FOUND").words,
      refused("NOT_AUTHORIZED_FOR_OBJECT").words,
      refused("TARGET_INACTIVE").words,
    ]) {
      expect(messages[key]).toEqual(expect.any(String));
    }
  });
});
