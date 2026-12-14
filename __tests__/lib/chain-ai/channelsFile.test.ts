/**
 * @jest-environment node
 */
import { readChannelsFile } from "@/lib/chain-ai/channelsFile";
import {
  aiBodyCe,
  CHANNEL_CLAIM,
  CHANNEL_CLOSE_COOP,
} from "@/lib/chain-ai/ops";
import { wordOfAddress } from "@/lib/chain-ai/reads";

import { AI_VECTORS, CHANNEL_1 } from "./fixtures/aiOpVectors";

const PROVIDER = "0xcd2a3d9f938e13cd947ec05abc7fe734df8dd826";
const PAYER = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
const ZERO = `0x${"00".repeat(32)}`;
const claimed = AI_VECTORS.CHANNEL_CLAIM.body;
const closed = AI_VECTORS.CHANNEL_CLOSE_COOP_BY_PAYER.body;

/** A served channel as 6529 AI writes it, its best voucher the claim's. */
const served = (over: Record<string, unknown> = {}) => ({
  channelId: CHANNEL_1,
  payer: wordOfAddress(PAYER),
  provider: wordOfAddress(PROVIDER),
  deposited: "5000000000000000000",
  paid: "0",
  keyType: 2,
  key: AI_VECTORS.CHANNEL_OPEN.body.key,
  expiresAt: 1_802_010_330_000,
  settleAt: 1_802_096_730_000,
  progress: {
    authorized: "1500000000000000000",
    charged: "1500000000000000000",
    seq: 1,
    lastReceipt: ZERO,
  },
  best: {
    cumulative: "1500000000000000000",
    increase: "1500000000000000000",
    seq: 1,
    lastReceipt: ZERO,
    issuedAt: 1_799_419_320_000,
    sig: claimed.signature,
  },
  lastVoucherMs: 1_799_419_320_000,
  readMs: 1_799_419_000_000,
  claimTx: null,
  claimedMs: 0,
  ended: false,
  ...over,
});

/** A channel the payer's wallet opened, holding the provider's close. */
const paying = (over: Record<string, unknown> = {}) => ({
  channelId: closed.channelId,
  openTx: `0x${"0a".repeat(32)}`,
  provider: "0xCd2a3D9F938E13CD947Ec05AbC7FE734Df8DD826",
  payer: PAYER,
  deposited: "1000000000000000000",
  paid: "500000000000000000",
  expiresAt: 1_802_010_330_000,
  settleAt: 1_802_096_730_000,
  state: "open",
  problem: null,
  progress: {
    authorized: "500000000000000000",
    charged: "500000000000000000",
    seq: 1,
    lastReceipt: ZERO,
  },
  close: {
    finalPaid: "500000000000000000",
    validUntil: 1_799_424_090_000,
    sig: closed.providerSig,
  },
  closeTx: null,
  ...over,
});

const file = (s: unknown[], p: unknown[]) =>
  JSON.stringify({ paying: p, served: s });

describe("6529 AI's channels file", () => {
  it("makes the claim of a served channel's best voucher, byte for byte", () => {
    const read = readChannelsFile(file([served()], []));
    expect(read?.unreadable).toBe(0);
    expect(read?.claims).toHaveLength(1);
    const [claim] = read?.claims ?? [];
    if (claim === undefined) {
      throw new Error("the file gave no claim");
    }
    expect(claim.provider).toBe(PROVIDER);
    expect(claim.payer).toBe(PAYER);
    expect(aiBodyCe(CHANNEL_CLAIM, claim.body)).toBe(
      AI_VECTORS.CHANNEL_CLAIM.ceBody
    );
  });

  it("makes the payer's close from the provider's signed close, byte for byte", () => {
    const read = readChannelsFile(file([], [paying()]));
    expect(read?.closes).toHaveLength(1);
    const [close] = read?.closes ?? [];
    if (close === undefined) {
      throw new Error("the file gave no close");
    }
    expect(close.provider).toBe(PROVIDER);
    expect(close.body.payerSig).toBe("0x");
    expect(aiBodyCe(CHANNEL_CLOSE_COOP, close.body)).toBe(
      AI_VECTORS.CHANNEL_CLOSE_COOP_BY_PAYER.ceBody
    );
  });

  it("skips channels that ended or hold nothing to send", () => {
    const read = readChannelsFile(
      file(
        [served({ ended: true }), served({ best: null })],
        [
          paying({ state: "closed" }),
          paying({ state: "failed" }),
          paying({ close: null }),
        ]
      )
    );
    expect(read).toEqual({ claims: [], closes: [], unreadable: 0 });
  });

  it("counts a voucher or a close that doesn't read, and takes the rest", () => {
    const shortSig = {
      ...served().best,
      sig: `${claimed.signature.slice(0, -2)}`,
    };
    const read = readChannelsFile(
      file(
        [served({ best: shortSig }), served()],
        [paying({ close: { ...paying().close, finalPaid: "-1" } })]
      )
    );
    expect(read?.claims).toHaveLength(1);
    expect(read?.closes).toEqual([]);
    expect(read?.unreadable).toBe(2);
  });

  it("counts a paying channel whose state isn't a string, and takes the rest", () => {
    const text = JSON.stringify({
      served: [],
      paying: [
        paying({ state: { toString: null } }),
        paying({ state: 5 }),
        paying({ state: null }),
        paying(),
      ],
    });
    // A throw is recorded as a value, so a reader that throws fails on the
    // assertion below.
    let read: unknown;
    try {
      read = readChannelsFile(text);
    } catch {
      read = { threw: true };
    }
    expect(read).toMatchObject({ claims: [], unreadable: 3 });
    expect((read as { closes?: unknown[] }).closes).toHaveLength(1);
  });

  it("reads a close only with a 65-byte signature, as the chain takes one", () => {
    expect(closed.providerSig).toMatch(/^0x[0-9a-f]{130}$/);
    const read = readChannelsFile(
      file(
        [],
        [
          paying({
            close: { ...paying().close, sig: closed.providerSig.slice(0, -2) },
          }),
        ]
      )
    );
    expect(read).toEqual({ claims: [], closes: [], unreadable: 1 });
  });

  it("refuses text that isn't the file", () => {
    expect(readChannelsFile("not json")).toBeNull();
    expect(readChannelsFile("[]")).toBeNull();
    expect(readChannelsFile(JSON.stringify({ served: {} }))).toBeNull();
    expect(readChannelsFile("{}")).toEqual({
      claims: [],
      closes: [],
      unreadable: 0,
    });
  });
});
