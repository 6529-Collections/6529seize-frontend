/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { MODEL_REGISTER_BODY } from "@/lib/chain-ai/ops";
import {
  keptChannels,
  keptModels,
  pastedId,
  readProviderWallets,
  valueFromSigned,
} from "@/lib/chain-ai/picks";
import { readProvider } from "@/lib/chain-ai/reads";
import { typedWord } from "@/lib/chain-transactions/do/typedWord";
import type { OpRecord } from "@/lib/chain-transactions/opRecords";
import { TYPED_WORDS } from "@/tests/support/typedWords";

import { AI_VECTORS, CHANNEL_1 } from "./fixtures/aiOpVectors";

jest.mock("@/lib/chain-ai/reads", () => ({ readProvider: jest.fn() }));

const MODEL_WALLET: Hex = "0x6813eb9362372eef6200f3b1dbc3f819671cba69";
const PROVIDER: Hex = "0xcd2a3d9f938e13cd947ec05abc7fe734df8dd826";
const PAYER: Hex = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";

/** MODEL_REGISTER's body as the wallet signed it: integers in decimal. */
const signedListing = {
  ...AI_VECTORS.MODEL_REGISTER.body,
  totalBytes: "2497281344",
};

const record = (over: Partial<OpRecord>): OpRecord => ({
  txId: `0x${"ab".repeat(32)}`,
  kind: "op",
  op: "MODEL_REGISTER",
  opType: 0x1001,
  opVersion: 1,
  from: MODEL_WALLET,
  principal: null,
  body: signedListing,
  feeMost: "100000000000000000",
  signedAt: 1,
  expiresAt: 2,
  ...over,
});

describe("6529 AI's picks", () => {
  it("takes a pasted ID of 32 bytes, and nothing else", () => {
    expect(pastedId(`  ${CHANNEL_1.toUpperCase().replace("0X", "0x")} `)).toBe(
      CHANNEL_1
    );
    expect(pastedId(CHANNEL_1.slice(0, -2))).toBeNull();
    expect(pastedId(CHANNEL_1.slice(2))).toBeNull();
    expect(pastedId(`${CHANNEL_1.slice(0, -1)}g`)).toBeNull();
  });

  it.each(TYPED_WORDS)(
    "reads %j as %j, as every field that takes a 32-byte value does",
    (text, word) => {
      expect(pastedId(text)).toBe(word);
      expect(pastedId(text)).toBe(typedWord(text));
    }
  );

  it("turns a signed body back into the codec's values", () => {
    expect(valueFromSigned(MODEL_REGISTER_BODY, signedListing)).toEqual(
      AI_VECTORS.MODEL_REGISTER.body
    );
    expect(
      valueFromSigned(MODEL_REGISTER_BODY, { ...signedListing, kind: "256" })
    ).toBeNull();
    expect(
      valueFromSigned(MODEL_REGISTER_BODY, {
        ...signedListing,
        filesRoot: "0x01",
      })
    ).toBeNull();
    const missing = Object.fromEntries(
      Object.entries(signedListing).filter(([name]) => name !== "relation")
    );
    expect(valueFromSigned(MODEL_REGISTER_BODY, missing)).toBeNull();
  });

  it("finds the models a wallet listed from this browser by their entry's ID", () => {
    const records = [
      record({ txId: `0x${"01".repeat(32)}`, signedAt: 3 }),
      record({ txId: `0x${"02".repeat(32)}`, signedAt: 2 }),
      record({ from: PAYER }),
      record({ body: { ...signedListing, totalBytes: "-1" } }),
      record({ op: "MODEL_WITHDRAW", body: AI_VECTORS.MODEL_WITHDRAW.body }),
      record({ replaced: true, body: { ...signedListing, kind: 2 } }),
    ];
    expect(
      keptModels(records, MODEL_WALLET.toUpperCase().replace("0X", "0x"))
    ).toEqual([
      {
        id: AI_VECTORS.MODEL_WITHDRAW.body.modelId,
        txId: `0x${"01".repeat(32)}`,
        signedAt: 3,
      },
    ]);
  });

  it("finds the channels a wallet opened, claimed from or closed", () => {
    const other: Hex = `0x${"cc".repeat(32)}`;
    const records = [
      record({
        op: "CHANNEL_CLAIM",
        from: PROVIDER,
        txId: AI_VECTORS.CHANNEL_CLAIM.txId,
        body: { ...AI_VECTORS.CHANNEL_CLAIM.body, cumulative: "1" },
      }),
      record({
        op: "CHANNEL_CLOSE_COOP",
        from: PROVIDER,
        body: { channelId: other.toUpperCase().replace("0X", "0x") },
      }),
      record({
        op: "CHANNEL_OPEN",
        from: PAYER,
        txId: AI_VECTORS.CHANNEL_OPEN.txId,
        body: {},
      }),
      record({
        op: "CHANNEL_CLAIM",
        from: PROVIDER,
        body: { channelId: "none" },
      }),
    ];
    expect(keptChannels(records, PAYER).map((p) => p.id)).toEqual([CHANNEL_1]);
    expect(keptChannels(records, PROVIDER).map((p) => p.id)).toEqual([
      CHANNEL_1,
      other,
    ]);
  });

  it("reads which of an identity's wallets is a provider, in its order", async () => {
    const read = jest.mocked(readProvider);
    read.mockImplementation(async (wallet) =>
      wallet === PROVIDER ? "unknown" : null
    );
    await expect(
      readProviderWallets([
        PAYER,
        PROVIDER.toUpperCase().replace("0X", "0x") as Hex,
      ])
    ).resolves.toEqual([
      { wallet: PAYER, provider: null },
      { wallet: PROVIDER, provider: "unknown" },
    ]);
  });
});
