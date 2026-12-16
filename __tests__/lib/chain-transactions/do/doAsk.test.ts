/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { doAsk, othersSign } from "@/lib/chain-transactions/do/doAsk";
import type { DoContext, DoEntry } from "@/lib/chain-transactions/do/entry";
import { formOf } from "@/lib/chain-transactions/do/form";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";
import {
  DELEGATION_TEST_ENTRY,
  DO_COLLECTION,
  DO_FROM_ID,
  DO_IDENTITY_ID,
  DO_OTHER_WALLET,
  DO_TOKEN,
  DO_WALLET,
  MERGE_TEST_ENTRY,
  PROFILE_TEST_ENTRY,
} from "@/tests/support/doScreenEntries";

/**
 * The draft request a /transactions/do screen asks for (doAsk.ts): the
 * entry's operation, for the identity or the wallet it acts for, with the
 * body the person filled in, what the screen sets itself, what a pick
 * sets, and every other signature the entry's roles name.
 */

const signal = new AbortController().signal;
const CTX: DoContext = {
  wallet: DO_WALLET,
  identity: { id: DO_IDENTITY_ID, handle: "tester" },
  params: {},
  signal,
};
const COVER = {
  allowanceId: `0x${"77".repeat(32)}` as Hex,
  sponsor: "sponsor",
} as unknown as Parameters<typeof doAsk>[0]["cover"];

const MERGE_BODY = { from: DO_FROM_ID, keepHandle: 1, maxUnits: 8 };
const MERGE_READS = { fromWallets: [DO_OTHER_WALLET, DO_WALLET] };

describe("doAsk", () => {
  it("asks for an identity's change, with the other wallet's signature in its role", () => {
    const result = doAsk({
      entry: MERGE_TEST_ENTRY,
      form: formOf(MERGE_TEST_ENTRY),
      body: MERGE_BODY,
      sets: {},
      reads: MERGE_READS,
      ctx: CTX,
      found: {},
      picks: {},
      cover: COVER,
    });
    expect(result).toEqual({
      ask: {
        opType: "IDENTITY_MERGE",
        opVersion: SIGNED_OPS.IDENTITY_MERGE.codec.opVersion,
        principal: DO_IDENTITY_ID,
        keyType: 1,
        signer: DO_WALLET,
        nonceLane: 0,
        body: MERGE_BODY,
        // The connected wallet signs entry 0 and is left out of its role;
        // an identity's change takes no sponsorship.
        signers: [{ role: 5, signer: DO_OTHER_WALLET }],
        mergeSources: [DO_OTHER_WALLET],
      },
    });
    expect("ask" in result && othersSign(result.ask)).toBe(true);
  });

  describe("wallets the person picks to co-sign", () => {
    const LOW: Hex = "0x2222222222222222222222222222222222222222";
    const MID: Hex = "0x4444444444444444444444444444444444444444";
    const HIGH: Hex = "0x5555555555555555555555555555555555555555";
    // Any two of the three others: the chain's set, as the entry gives it.
    const entry: DoEntry = {
      ...MERGE_TEST_ENTRY,
      signers: [
        {
          role: 2,
          words: "transactions.doScreen.signers.each",
          wallets: () => [HIGH, LOW, MID, DO_WALLET],
          pick: {
            complete: (picked) => picked.length === 2,
            helps: (picked) => picked.length < 2,
          },
        },
      ],
    };
    const ask = (picked: readonly Hex[]) =>
      doAsk({
        entry,
        form: formOf(entry),
        body: MERGE_BODY,
        sets: {},
        reads: MERGE_READS,
        ctx: CTX,
        found: {},
        picks: { 2: picked },
        cover: null,
      });
    const PICK_MORE = {
      refused: { words: "transactions.doScreen.signers.pickMore" },
    };

    it("asks with the wallets picked, ascending, once the pick is complete", () => {
      expect(ask([HIGH, LOW])).toMatchObject({
        ask: {
          signers: [
            { role: 2, signer: LOW },
            { role: 2, signer: HIGH },
          ],
          cosigners: [LOW, HIGH],
        },
      });
    });

    it("asks for nothing while the pick isn't one the chain takes", () => {
      expect(ask([])).toEqual(PICK_MORE);
      expect(ask([LOW])).toEqual(PICK_MORE);
      expect(ask([LOW, MID, HIGH])).toEqual(PICK_MORE);
    });

    it("asks for nothing with a wallet the role doesn't offer, entry 0's own, or one twice", () => {
      expect(ask([LOW, DO_OTHER_WALLET])).toEqual(PICK_MORE);
      expect(ask([LOW, DO_WALLET])).toEqual(PICK_MORE);
      expect(ask([LOW, LOW])).toEqual(PICK_MORE);
    });
  });

  it("asks for a wallet's own change with the sponsorship that covers it", () => {
    const body = {
      collection: DO_COLLECTION,
      delegate: DO_OTHER_WALLET,
      useCase: 1,
      allTokens: 0,
      tokenId: DO_TOKEN,
      expiry: "1798761600",
    };
    const result = doAsk({
      entry: DELEGATION_TEST_ENTRY,
      form: formOf(DELEGATION_TEST_ENTRY),
      body,
      sets: {},
      reads: null,
      ctx: CTX,
      found: {},
      picks: {},
      cover: COVER,
    });
    expect(result).toMatchObject({
      ask: {
        opType: "DELEGATION_SET",
        principal: null,
        signer: DO_WALLET,
        body,
        feeMode: 1,
        sponsorRef: `0x${"77".repeat(32)}`,
      },
    });
    expect("ask" in result && othersSign(result.ask)).toBe(false);
  });

  it("sets fixed fields in each list row without editing the draft inputs", () => {
    const entry: DoEntry = {
      ...PROFILE_TEST_ENTRY,
      op: "PTDH_GRANT",
      fields: {
        scope: { kind: "fixed", value: () => ({ flags: 1 }) },
        endDay: { kind: "number" },
        grantees: {
          kind: "list",
          item: {
            kind: "struct",
            fields: {
              kind: { kind: "fixed", value: () => 1 },
              id: { kind: "account" },
            },
          },
        },
        amounts: { kind: "list", item: { kind: "fixed", value: () => "7" } },
      },
    };
    const grantees = [{ id: DO_FROM_ID }, { id: DO_IDENTITY_ID }];
    const result = doAsk({
      entry,
      form: formOf(entry),
      body: { endDay: 21000, grantees, amounts: [undefined, undefined] },
      sets: {},
      reads: {},
      ctx: CTX,
      found: {},
      picks: {},
      cover: null,
    });
    expect(result).toMatchObject({
      ask: {
        body: {
          grantees: [
            { id: DO_FROM_ID, kind: 1 },
            { id: DO_IDENTITY_ID, kind: 1 },
          ],
          amounts: ["7", "7"],
        },
      },
    });
    expect(grantees).toEqual([{ id: DO_FROM_ID }, { id: DO_IDENTITY_ID }]);
  });

  it("sets a fixed field from the entry's reads", () => {
    const result = doAsk({
      entry: PROFILE_TEST_ENTRY,
      form: formOf(PROFILE_TEST_ENTRY),
      body: { docCid: "0x1234" },
      sets: {},
      reads: { version: 4 },
      ctx: CTX,
      found: {},
      picks: {},
      cover: null,
    });
    expect(result).toMatchObject({
      ask: { body: { docCid: "0x1234", expectedVersion: 4 } },
    });
  });

  it("fills a field only a pick fills from what the item picked sets", () => {
    const form = formOf(MERGE_TEST_ENTRY);
    const pickForm = {
      ...form,
      fields: form.fields.filter((field) => field.name !== "keepHandle"),
      fromPick: ["keepHandle"],
    };
    const { keepHandle: _kept, ...rest } = MERGE_BODY;
    const result = doAsk({
      entry: MERGE_TEST_ENTRY,
      form: pickForm,
      body: rest,
      sets: { keepHandle: 0 },
      reads: MERGE_READS,
      ctx: CTX,
      found: {},
      picks: {},
      cover: null,
    });
    expect(result).toMatchObject({ ask: { body: { ...rest, keepHandle: 0 } } });
    const strange = doAsk({
      entry: MERGE_TEST_ENTRY,
      form: pickForm,
      body: rest,
      sets: { keepHandle: 0, notInBody: 1 },
      reads: MERGE_READS,
      ctx: CTX,
      found: {},
      picks: {},
      cover: null,
    });
    expect(strange).toEqual({
      refused: { words: "transactions.doScreen.cantFill" },
    });
  });

  it("refuses in words without a wallet, without an identity, or with a field missing", () => {
    const base = {
      entry: MERGE_TEST_ENTRY,
      form: formOf(MERGE_TEST_ENTRY),
      body: MERGE_BODY,
      sets: {},
      reads: MERGE_READS,
      found: {},
      picks: {},
      cover: null,
    };
    expect(doAsk({ ...base, ctx: { ...CTX, wallet: null } })).toEqual({
      refused: { words: "transactions.doScreen.connect" },
    });
    expect(doAsk({ ...base, ctx: { ...CTX, identity: null } })).toEqual({
      refused: { words: "transactions.doScreen.noIdentity" },
    });
    expect(
      doAsk({ ...base, ctx: CTX, body: { from: DO_FROM_ID, keepHandle: 1 } })
    ).toEqual({ refused: { words: "transactions.doScreen.cantFill" } });
  });
});
