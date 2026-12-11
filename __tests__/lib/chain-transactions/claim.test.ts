/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import {
  claimable,
  claimAsk,
  claimAskProblem,
  claimBody,
  claimCheck,
  claimSignedCheck,
  claimWalletCheck,
  defaultPick,
  senderAddress,
  soonestFirst,
} from "@/lib/chain-transactions/claim";
import { draftFee, quote, type Drafter } from "@/lib/chain-transactions/flow";
import type { HeldItem } from "@/lib/chain-transactions/reads";
import type { ChainDraft } from "@/lib/chain-identity/gateway";
import { nodeDraft } from "@/tests/support/transactionsGateway";

/**
 * Claim (the validator app's held.js Claim, P61 1.10): what can be
 * claimed, the soonest to go back first, up to 16 a claim, a fee that
 * comes only from what is claimed, and a claim always signed by the wallet
 * for itself.
 */

const UNIT = 10n ** 18n;
const WALLET = "0x1111111111111111111111111111111111111111" as Hex;
const id = (n: number): Hex => `0x${n.toString(16).padStart(64, "0")}`;
const item = (n: number, amount: bigint, expiresAt: number): HeldItem => ({
  pendingId: id(n),
  other: "0x2222222222222222222222222222222222222222",
  amount,
  expiresAt,
  sentAt: null,
  txId: null,
});
const date = (ms: number) => `day ${ms}`;

describe("what is claimed", () => {
  it("leaves out empty transfers and puts the soonest to go back first", () => {
    const items = [
      item(3, UNIT, 300),
      item(1, 0n, 100),
      item(2, UNIT, 200),
      item(4, UNIT, 200),
    ];
    expect(claimable(items).map((i) => i.pendingId)).toEqual([
      id(3),
      id(2),
      id(4),
    ]);
    expect(soonestFirst(claimable(items)).map((i) => i.pendingId)).toEqual([
      id(2),
      id(4),
      id(3),
    ]);
  });

  it("picks the soonest 16 by default", () => {
    const items = Array.from({ length: 20 }, (_, n) =>
      item(n + 1, UNIT, 1_000 - n)
    );
    const picked = defaultPick(items, 16);
    expect(picked).toHaveLength(16);
    expect(picked[0]).toBe(id(20));
    expect(picked).not.toContain(id(1));
  });

  it("names a sender's address, given as an address or an address word", () => {
    const address = "0x2222222222222222222222222222222222222222";
    expect(senderAddress(address.toUpperCase().replace("0X", "0x"))).toBe(
      address
    );
    expect(senderAddress(`0x${"00".repeat(12)}${address.slice(2)}`)).toBe(
      address
    );
    expect(senderAddress(`0x${"52".repeat(32)}`)).toBeNull();
  });

  it("asks the ids ascending, each once", () => {
    expect(
      claimBody([id(9), id(2), id(9).toUpperCase().replace("0X", "0x")])
    ).toEqual({
      pendingIds: [id(2), id(9)],
    });
  });
});

describe("the claim's fee comes only from what it claims (0x0305)", () => {
  it("asks for at least one", () => {
    expect(claimCheck([], UNIT, 16, date)).toMatchObject({
      ok: false,
      why: { key: "transactions.claim.check.none" },
    });
  });

  it("takes at most a claim's most", () => {
    const items = Array.from({ length: 17 }, (_, n) => item(n + 1, UNIT, 100));
    expect(claimCheck(items, UNIT, 16, date)).toMatchObject({
      ok: false,
      why: { key: "transactions.claim.check.tooMany", values: { max: 16 } },
    });
  });

  it("refuses one transfer too small for the fee at its most, with its date", () => {
    expect(
      claimCheck([item(1, UNIT / 10n, 500)], UNIT / 10n, 16, date)
    ).toMatchObject({
      ok: false,
      total: UNIT / 10n,
      why: {
        key: "transactions.claim.check.tooSmallOne",
        values: { date: "day 500" },
      },
    });
  });

  it("refuses several that together don't cover the fee at its most", () => {
    expect(
      claimCheck(
        [item(1, UNIT / 10n, 500), item(2, UNIT / 10n, 600)],
        UNIT / 2n,
        16,
        date
      )
    ).toMatchObject({
      ok: false,
      why: { key: "transactions.claim.check.tooSmallMany" },
    });
  });

  it("takes transfers that cover it, and says what arrives at the least", () => {
    expect(
      claimCheck([item(1, UNIT, 500), item(2, UNIT, 600)], UNIT / 2n, 16, date)
    ).toEqual({
      ok: true,
      total: 2n * UNIT,
      arrives: 2n * UNIT - UNIT / 2n,
    });
  });

  it("reads the fee from the draft's answer, never a figure of its own", async () => {
    // rule version 11's work rows: held_claim_start 27,300 and
    // held_claim_item 23,200 an item; the node prices them into maxWork.
    const work = 27_300n + 3n * 23_200n;
    const drafts: unknown[] = [];
    const drafter: Drafter = (request) => {
      drafts.push(request);
      return Promise.resolve({
        fee: {
          maxWork: work.toString(),
          worst: "1000",
          maxFee: "2250",
          sizeBytes: 220,
        },
      } as ChainDraft);
    };
    const shown = await quote(
      () => claimAsk(WALLET, [id(3), id(1), id(2)]),
      null,
      undefined,
      drafter
    );
    expect(shown).toEqual({
      about: 1000n,
      most: 2250n,
      maxWork: work,
      cover: null,
    });
    expect(drafts).toEqual([
      {
        opType: "PENDING_CLAIM",
        opVersion: 1,
        principal: null,
        keyType: 1,
        signer: WALLET,
        nonceLane: 0,
        body: { pendingIds: [id(1), id(2), id(3)] },
      },
    ]);
    expect(
      draftFee({ fee: { maxWork: "x" } } as unknown as ChainDraft)
    ).toBeNull();
  });
});

describe("a claim is signed by the wallet for itself", () => {
  it("asks principal zero, keyType 1, lane 0 and no sponsor", () => {
    const ask = claimAsk(WALLET, [id(1)]);
    expect(ask).toMatchObject({ principal: null, keyType: 1, nonceLane: 0 });
    expect(ask.feeMode).toBeUndefined();
    expect(claimAskProblem(ask)).toBeNull();
  });

  it("refuses an identity's principal before signing (0x020C)", () => {
    expect(
      claimAskProblem({
        principal: `0x${"52".repeat(32)}`,
        body: { pendingIds: [id(1)] },
      })
    ).toEqual({ tone: "bad", key: "transactions.refused.claim.principal" });
  });

  it("takes principal zero written out", () => {
    expect(
      claimAskProblem({
        principal: `0x${"00".repeat(32)}`,
        body: { pendingIds: [id(1)] },
      })
    ).toBeNull();
  });

  it("refuses none, and more than 16, before signing", () => {
    expect(
      claimAskProblem({ principal: null, body: { pendingIds: [] } })?.key
    ).toBe("transactions.claim.check.none");
    const seventeen = Array.from({ length: 17 }, (_, n) => id(n + 1));
    expect(
      claimAskProblem({ principal: null, body: { pendingIds: seventeen } })?.key
    ).toBe("transactions.claim.check.tooMany");
  });
});

describe("the claim's check card, against the message the wallet is given", () => {
  const items = [item(3, 25n * UNIT, 10), item(1, 7n * UNIT, 20)];
  // The draft as the node writes it at rule version 16 (the sandbox's
  // gateway, built on the page's own codec): u64 and up as strings.
  const message = nodeDraft(
    {
      opType: "PENDING_CLAIM",
      signer: WALLET,
      body: claimBody([id(3), id(1)]),
    },
    1_800_000_000_000
  ).typedData.message as unknown as {
    header: Record<string, unknown>;
    body: { pendingIds: string[] };
  };

  it("lists each pendingId's end in the message's order, with its transfer, and the draft's maxFee", () => {
    const check = claimSignedCheck(message, items);
    expect(check?.ids.map((i) => i.end)).toEqual(
      message.body.pendingIds.map((p) => p.slice(-8))
    );
    expect(check?.ids.map((i) => i.item?.amount)).toEqual([
      7n * UNIT,
      25n * UNIT,
    ]);
    // Two items: 328 bytes and a maxWork of 353,700 at the floors, and
    // 9/4 of that, raw as the wallet shows it and read plainly.
    expect(message.header["maxFee"]).toBe("13914000000000000");
    expect(check?.maxFeeRaw).toBe("13914000000000000");
    expect(check?.maxFee).toBe("0.013914");
  });

  it("before the draft is back, lists the body's order and no fee limit", () => {
    expect(claimWalletCheck([id(3), id(1)], items)).toEqual({
      ids: [
        { end: "00000001", item: items[1] },
        { end: "00000003", item: items[0] },
      ],
      maxFeeRaw: null,
      maxFee: null,
    });
  });

  it("reads nothing from a message that isn't a claim's", () => {
    expect(
      claimSignedCheck({ header: message.header, body: {} }, items)
    ).toBeNull();
    expect(
      claimSignedCheck(
        { ...message, header: { ...message.header, maxFee: 13914 } },
        items
      )
    ).toBeNull();
  });
});
