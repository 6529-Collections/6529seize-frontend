import { objectId } from "@/lib/chain/codec/ids";
import {
  appliesFromMs,
  assertControlCancel,
  cancelEndsMs,
  draftControlCancel,
  joinChangeId,
  joinStart,
  lapseReason,
} from "@/lib/chain-identity/controlChanges";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { controlCancel } from "@/lib/chain-identity/identityOps";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import {
  CHANGE_ID,
  cancelDraft,
  controlRead,
  OTHER_WALLET,
  waitingChange,
} from "./controlFixture";
import { IDENTITY_WALLET, JOIN_PRINCIPAL, JOINING_WALLET } from "./joinFixture";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { draft: jest.fn() },
}));

const gateway = chainGateway as unknown as Record<string, jest.Mock>;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 7, 20, 30);
/** The fixture's cancel ends one minute before 15 December 2026. */
const ENDS = Date.UTC(2026, 11, 14, 23, 59);

describe("when a waiting change applies", () => {
  it("applies from 00:00 UTC the day after its due day", () => {
    expect(appliesFromMs(Date.UTC(2026, 11, 14, 21, 5))).toBe(
      Date.UTC(2026, 11, 15)
    );
    expect(appliesFromMs(Date.UTC(2026, 11, 15))).toBe(Date.UTC(2026, 11, 16));
  });

  it("names a join's waiting change as the chain does", () => {
    const txId = `0x${"0d".repeat(32)}` as const;
    expect(joinChangeId(txId)).toBe(objectId(txId, 0, 0x010f));
    expect(joinChangeId("0x01")).toBeNull();
  });
});

describe("what a join this wallet signs alone does", () => {
  it("is open where the rule doesn't decide", () => {
    expect(joinStart(null, IDENTITY_WALLET, NOW)).toEqual({ kind: "open" });
    expect(
      joinStart(
        controlRead({ decides: false, policyInForce: true }),
        IDENTITY_WALLET,
        NOW
      )
    ).toEqual({ kind: "open" });
  });

  it("applies at once from the only long-standing wallet", () => {
    const read = controlRead({
      wallets: [
        { wallet: IDENTITY_WALLET, standing: "senior" },
        { wallet: OTHER_WALLET, standing: "probation" },
      ],
      seniors: 1,
      atOnceSigners: 1,
    });
    expect(joinStart(read, IDENTITY_WALLET, NOW)).toEqual({ kind: "atOnce" });
  });

  it("waits 7 days with two long-standing wallets, from the day after", () => {
    expect(joinStart(controlRead(), IDENTITY_WALLET, NOW)).toEqual({
      kind: "waits",
      seniors: 2,
      delayMs: 7 * DAY,
      appliesFromMs: Date.UTC(2026, 11, 15),
    });
  });

  it("can't start from a wallet that isn't long-standing", () => {
    for (const standing of ["probation", "junior"] as const) {
      const read = controlRead({
        wallets: [
          { wallet: IDENTITY_WALLET, standing },
          { wallet: OTHER_WALLET, standing: "senior" },
        ],
        seniors: 1,
        atOnceSigners: 1,
      });
      expect(joinStart(read, IDENTITY_WALLET, NOW)).toEqual({
        kind: "tooNew",
      });
    }
    expect(joinStart(controlRead(), JOINING_WALLET, NOW)).toEqual({
      kind: "tooNew",
    });
  });

  it("can't start a third waiting change from one wallet, or a 33rd", () => {
    const mine = [1, 2].map((n) =>
      waitingChange({
        changeId: `0x${String(n).padStart(64, "0")}`,
        proposer: IDENTITY_WALLET,
      })
    );
    expect(
      joinStart(controlRead({ pending: mine }), IDENTITY_WALLET, NOW)
    ).toEqual({ kind: "walletLimit" });
    expect(
      joinStart(controlRead({ pending: mine.slice(1) }), IDENTITY_WALLET, NOW)
        .kind
    ).toBe("waits");
    const full = Array.from({ length: 32 }, (_, n) =>
      waitingChange({ changeId: `0x${String(n + 1).padStart(64, "0")}` })
    );
    expect(
      joinStart(controlRead({ pending: full }), IDENTITY_WALLET, NOW)
    ).toEqual({ kind: "identityLimit" });
  });
});

it("has words for each reason a change lapses, and none for others", () => {
  expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(lapseReason)).toEqual([
    "identity",
    "policy",
    "proposer",
    "walletBound",
    "rejoinWait",
    "identityFull",
    "walletGone",
    "lastWallet",
    "memberGone",
    "walletRule",
  ]);
  expect(lapseReason(0)).toBeNull();
  expect(lapseReason(11)).toBeNull();
});

describe("cancelling a waiting change", () => {
  it("asks for POLICY_CANCEL kind 4 of that change, signed by one wallet", () => {
    expect(controlCancel(JOIN_PRINCIPAL, IDENTITY_WALLET, CHANGE_ID)).toEqual({
      primaryType: "PolicyCancel",
      request: {
        opType: "POLICY_CANCEL",
        principal: JOIN_PRINCIPAL,
        keyType: 1,
        signer: IDENTITY_WALLET,
        body: { kind: 4, proposalId: CHANGE_ID },
      },
    });
    expect(() =>
      controlCancel(JOIN_PRINCIPAL, IDENTITY_WALLET, `0x${"00".repeat(32)}`)
    ).toThrow(RangeError);
    expect(() =>
      controlCancel(JOIN_PRINCIPAL, IDENTITY_WALLET, "0x01")
    ).toThrow(RangeError);
  });

  it("pins the body the gateway's /v1/ops gives POLICY_CANCEL", () => {
    expect(pinnedTypes("PolicyCancel")?.["PolicyCancelBody"]).toEqual([
      { name: "kind", type: "uint8" },
      { name: "proposalId", type: "bytes32" },
    ]);
  });

  it("drafts the cancel to expire by its end and checks it", async () => {
    const draft = cancelDraft();
    gateway["draft"]!.mockResolvedValue(draft);
    await expect(
      draftControlCancel(JOIN_PRINCIPAL, IDENTITY_WALLET, CHANGE_ID, ENDS)
    ).resolves.toBe(draft);
    expect(gateway["draft"]).toHaveBeenCalledWith(
      {
        opType: "POLICY_CANCEL",
        principal: JOIN_PRINCIPAL,
        keyType: 1,
        signer: IDENTITY_WALLET,
        body: { kind: 4, proposalId: CHANGE_ID },
        expiresAt: ENDS,
      },
      undefined
    );
  });

  it("ends a cancel one minute before its change applies", () => {
    expect(cancelEndsMs(Date.UTC(2026, 11, 14, 21, 5))).toBe(
      Date.UTC(2026, 11, 14, 23, 59)
    );
    expect(cancelEndsMs(Date.UTC(2026, 11, 15))).toBe(
      Date.UTC(2026, 11, 15, 23, 59)
    );
  });

  it.each([
    [
      "another operation",
      cancelDraft({
        primaryType: "IdentityRemove",
        opType: 0x0110,
        body: { wallet: OTHER_WALLET },
      }),
    ],
    ["another kind", cancelDraft({ body: { kind: 1, proposalId: CHANGE_ID } })],
    [
      "another change",
      cancelDraft({ body: { kind: 4, proposalId: `0x${"c5".repeat(32)}` } }),
    ],
    [
      "a field more",
      cancelDraft({ body: { kind: 4, proposalId: CHANGE_ID, extra: 1 } }),
    ],
    ["another operation code", cancelDraft({ opType: 0x0105 })],
    [
      "a second signer",
      cancelDraft({
        signatures: [
          { role: 0, keyType: 1, signer: IDENTITY_WALLET },
          { role: 2, keyType: 1, signer: OTHER_WALLET },
        ],
      }),
    ],
    [
      "another signer",
      cancelDraft({
        signatures: [{ role: 0, keyType: 1, signer: OTHER_WALLET }],
      }),
    ],
    ["an expiry past its end", cancelDraft({ expiresAt: String(ENDS + 1) })],
    ["no expiry", cancelDraft({ expiresAt: "soon" })],
  ])("refuses %s, and nothing is signed", (_name, draft) => {
    expect(() =>
      assertControlCancel(
        draft,
        JOIN_PRINCIPAL,
        IDENTITY_WALLET,
        CHANGE_ID,
        ENDS
      )
    ).toThrow(/Nothing was signed\./);
  });

  it("accepts the exact cancel, ending by its end", () => {
    expect(() =>
      assertControlCancel(
        cancelDraft(),
        JOIN_PRINCIPAL,
        IDENTITY_WALLET,
        CHANGE_ID,
        ENDS
      )
    ).not.toThrow();
    expect(() =>
      assertControlCancel(
        cancelDraft({ expiresAt: String(ENDS) }),
        JOIN_PRINCIPAL,
        IDENTITY_WALLET,
        CHANGE_ID,
        ENDS
      )
    ).not.toThrow();
  });

  it("refuses a draft the gateway gives for another operation", async () => {
    gateway["draft"]!.mockResolvedValue(
      cancelDraft({
        primaryType: "IdentityRemove",
        opType: 0x0110,
        body: { wallet: OTHER_WALLET },
      })
    );
    await expect(
      draftControlCancel(JOIN_PRINCIPAL, IDENTITY_WALLET, CHANGE_ID, ENDS)
    ).rejects.toMatchObject({ reason: "draft_mismatch" });
  });
});
