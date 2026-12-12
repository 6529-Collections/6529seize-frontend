/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import { toHex } from "@/lib/chain/codec/ce";
import { encodeUnsignedTx, txHeader, txIdOf } from "@/lib/chain/codec/envelope";
import { BALANCE_TRANSFER, PENDING_CLAIM } from "@/lib/chain/codec/ops";
import type { ChainDraft, ChainTypedData } from "@/lib/chain-identity/gateway";
import { chainGateway, ChainGatewayError } from "@/lib/chain-identity/gateway";
import { ChainOperationError, digestOf } from "@/lib/chain-identity/operation";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import {
  checkedDraft,
  CLOCK_PROBLEM,
  draftProblems,
  type DraftAsk,
  type DraftCheckContext,
} from "@/lib/chain-transactions/checkedDraft";
import { readNetwork } from "@/lib/chain-transactions/reads";
import { draftChecked, signAndSubmit } from "@/lib/chain-transactions/flow";
import { fundIdentity } from "@/lib/chain-identity/identityOps";
import {
  ChainNonceGoneError,
  draftOperation,
} from "@/lib/chain-identity/operation";
import { placeGone } from "@/lib/chain-transactions/status";
import type { ChainDraftRequest } from "@/lib/chain-identity/gateway";
import type { Config } from "wagmi";

jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({
    keyType: 1,
    sign: async () => `0x${"12".repeat(65)}`,
  }),
}));
jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});

afterEach(() => {
  setTestPublicEnv({});
  jest.restoreAllMocks();
});

/**
 * The whole-draft check (Send's item 9, and Claim's): a draft the node
 * would make for what the page asked passes, and every field the page
 * didn't ask for is refused before a wallet sees it. The drafts here are
 * built as the gateway writes them (chain-api draft.rs header_json: u64
 * and u128 as decimal strings), and their txIds are checked against the
 * codec's own digest.
 */

const NETWORK: Hex = `0x${"0".repeat(60)}6529`;
const ZERO32: Hex = `0x${"00".repeat(32)}`;
const SIGNER: Hex = "0x1111111111111111111111111111111111111111";
const TO: Hex = "0x2222222222222222222222222222222222222222";
const ASSET: Hex = `0x${"ab".repeat(32)}`;
const ALLOWANCE: Hex = `0x${"5a".repeat(32)}`;
const CLOCK = 1_765_000_000_000;
const RULE_VERSION = 11;
const WORK = 60_000n;
const WORST = 1_000_000_000_000n;
const MOST = 2_250_000_000_000n;

const word = (address: Hex): Hex => `0x${"00".repeat(12)}${address.slice(2)}`;

const ctx: DraftCheckContext = {
  networkId: NETWORK,
  ruleVersion: RULE_VERSION,
  maxValidityMs: 86_400_000,
  mostFee: MOST,
  mostWork: WORK,
  clock: CLOCK,
};

const sendAsk = (over: Partial<DraftAsk> = {}): DraftAsk => ({
  opType: "BALANCE_TRANSFER",
  opVersion: 1,
  principal: null,
  keyType: 1,
  signer: SIGNER,
  nonceLane: 0,
  body: {
    assetId: ASSET,
    amount: "5000000000000000000",
    recipientKind: 2,
    recipient: word(TO),
    memo: null,
  },
  ...over,
});

const claimAsk = (ids: Hex[]): DraftAsk => ({
  opType: "PENDING_CLAIM",
  opVersion: 1,
  principal: null,
  keyType: 1,
  signer: SIGNER,
  nonceLane: 0,
  body: { pendingIds: ids },
});

type Header = Record<string, unknown>;

/** The header the gateway writes for `ask`, with `over` changed. */
function nodeHeader(ask: DraftAsk, over: Header = {}): Header {
  return {
    ruleVersion: RULE_VERSION,
    principal: ZERO32,
    keyType: 1,
    keyId: word(ask.signer),
    authRef: ZERO32,
    nonceLane: ask.nonceLane,
    nonce: "7",
    notBefore: String(CLOCK - 60_000),
    expiresAt: String(CLOCK + 3_600_000),
    ethRefNumber: "0",
    ethRefHash: ZERO32,
    feeMode: ask.feeMode === 1 ? 1 : 3,
    sponsorRef: ask.feeMode === 1 ? ask.sponsorRef : ZERO32,
    maxFee: MOST.toString(),
    maxWork: WORK.toString(),
    tipPerRU: "0",
    ...over,
  };
}

const PRIMARY = {
  BALANCE_TRANSFER: "BalanceTransfer",
  PENDING_CLAIM: "PendingClaim",
} as const;

/** The codec's form of a header and body, for its own txId and bytes. */
function codecTx(
  ask: DraftAsk,
  header: Header,
  body: Record<string, unknown>,
  network: Hex
) {
  const op =
    ask.opType === "BALANCE_TRANSFER" ? BALANCE_TRANSFER : PENDING_CLAIM;
  const h = txHeader({
    ruleVersion: Number(header["ruleVersion"]),
    principal: header["principal"] as Hex,
    keyType: Number(header["keyType"]),
    keyId: header["keyId"] as Hex,
    authRef: header["authRef"] as Hex,
    nonceLane: Number(header["nonceLane"]),
    nonce: BigInt(String(header["nonce"])),
    notBefore: BigInt(String(header["notBefore"])),
    expiresAt: BigInt(String(header["expiresAt"])),
    ethRefNumber: BigInt(String(header["ethRefNumber"])),
    ethRefHash: header["ethRefHash"] as Hex,
    feeMode: Number(header["feeMode"]),
    sponsorRef: header["sponsorRef"] as Hex,
    maxFee: BigInt(String(header["maxFee"])),
    maxWork: BigInt(String(header["maxWork"])),
    tipPerRU: BigInt(String(header["tipPerRU"])),
  });
  const b =
    ask.opType === "BALANCE_TRANSFER"
      ? {
          assetId: body["assetId"] as Hex,
          amount: BigInt(String(body["amount"])),
          recipientKind: Number(body["recipientKind"]),
          recipient: body["recipient"] as Hex,
          memo: body["memo"] as Hex,
        }
      : { pendingIds: body["pendingIds"] as Hex[] };
  return { networkId: network, header: h, op, body: b } as Parameters<
    typeof txIdOf
  >[0];
}

/** A draft as the gateway answers it, consistent in itself. */
function nodeDraft(
  ask: DraftAsk,
  o: {
    header?: Header;
    body?: Record<string, unknown>;
    network?: Hex;
    fee?: Partial<ChainDraft["fee"]>;
    typedExtra?: (typed: ChainTypedData) => ChainTypedData;
  } = {}
): ChainDraft {
  const primary = PRIMARY[ask.opType];
  const types = pinnedTypes(primary) ?? {};
  const header = nodeHeader(ask, o.header);
  const body =
    o.body ??
    (ask.opType === "BALANCE_TRANSFER"
      ? { ...ask.body, memo: (ask.body["memo"] as Hex | null) ?? ZERO32 }
      : { ...ask.body });
  const network = o.network ?? NETWORK;
  let typedData: ChainTypedData = {
    domain: { name: "6529 Network", version: "1", salt: network },
    primaryType: primary,
    types: {
      EIP712Domain: [
        { name: "name", type: "string" },
        { name: "version", type: "string" },
        { name: "salt", type: "bytes32" },
      ],
      ...types,
    },
    message: { header, body },
  } as ChainTypedData;
  if (o.typedExtra) {
    typedData = o.typedExtra(typedData);
  }
  const tx = codecTx(ask, header, body, network);
  return {
    txId: txIdOf(tx),
    opType: ask.opType === "BALANCE_TRANSFER" ? 0x0901 : 0x0903,
    opName: ask.opType,
    opVersion: 1,
    typedData,
    unsigned: toHex(encodeUnsignedTx(tx)),
    envelope: { networkId: network, header },
    signatures: [{ role: 0, keyType: 1, signer: ask.signer }],
    fee: {
      maxWork: String(header["maxWork"]),
      worst: WORST.toString(),
      maxFee: String(header["maxFee"]),
      sizeBytes: 300,
      ...o.fee,
    },
  } as ChainDraft;
}

describe("a draft of what was asked", () => {
  it("passes, with the txId of the page's own copy", () => {
    const ask = sendAsk();
    const draft = nodeDraft(ask);
    expect(draftProblems(draft, ask, ctx)).toEqual([]);
    const checked = checkedDraft(draft, ask, ctx);
    expect(checked.txId).toBe(draft.txId);
    expect(digestOf(checked.typedData)).toBe(draft.txId);
    expect(checked.draft.unsigned).toBe(draft.unsigned);
  });

  it("is signed from a frozen copy", () => {
    const ask = sendAsk();
    const checked = checkedDraft(nodeDraft(ask), ask, ctx);
    expect(Object.isFrozen(checked)).toBe(true);
    expect(Object.isFrozen(checked.typedData.message)).toBe(true);
    expect(Object.isFrozen(checked.typedData.message["header"])).toBe(true);
    expect(checked.draft.typedData).toBe(checked.typedData);
  });

  it("passes with the domain's fields in another order", () => {
    const ask = sendAsk();
    const draft = nodeDraft(ask, {
      typedExtra: (typed) => {
        const { name, version, salt } = typed.domain;
        return { ...typed, domain: { salt, version, name } };
      },
    });
    expect(draftProblems(draft, ask, ctx)).toEqual([]);
  });

  it("passes for a sponsored transfer in fee mode 1", () => {
    const ask = sendAsk({ feeMode: 1, sponsorRef: ALLOWANCE });
    expect(draftProblems(nodeDraft(ask), ask, ctx)).toEqual([]);
  });

  it("passes for a claim of two transfers", () => {
    const ask = claimAsk([`0x${"01".repeat(32)}`, `0x${"02".repeat(32)}`]);
    expect(draftProblems(nodeDraft(ask), ask, ctx)).toEqual([]);
  });
});

describe("a draft that isn't what was asked is refused before signing", () => {
  const ask = sendAsk();
  const refused = (
    draft: ChainDraft,
    a: DraftAsk = ask,
    c: DraftCheckContext = ctx
  ) => {
    const problems = draftProblems(draft, a, c);
    expect(problems.length).toBeGreaterThan(0);
    expect(() => checkedDraft(draft, a, c)).toThrow(ChainOperationError);
    return problems;
  };

  it.each([
    [
      "another recipient",
      { recipient: word("0x3333333333333333333333333333333333333333") },
      "it pays someone else",
    ],
    [
      "another amount",
      { amount: "5000000000000000001" },
      "its amount isn't the one you entered",
    ],
    [
      "another currency",
      { assetId: `0x${"cd".repeat(32)}` },
      "it pays in another currency",
    ],
    ["into an identity", { recipientKind: 1 }, "it pays someone else"],
    ["a memo", { memo: `0x${"99".repeat(32)}` }, "it pays for another request"],
  ])("the body: %s", (_name, change, words) => {
    const body = { ...ask.body, memo: ZERO32, ...change };
    expect(refused(nodeDraft(ask, { body }))).toContain(words);
  });

  it.each([
    ["another signer", { keyId: word(TO) }, "it acts for another wallet"],
    [
      "for an identity",
      { principal: `0x${"52".repeat(32)}` },
      "it acts for an identity, not this wallet",
    ],
    [
      "another key type",
      { keyType: 2 },
      "it would be signed by another kind of signer",
    ],
    [
      "an Auto-approve key",
      { authRef: `0x${"77".repeat(32)}` },
      "it would be signed with an Auto-approve key",
    ],
    [
      "another lane",
      { nonceLane: 3 },
      "it would wait in another line than the one asked",
    ],
    [
      "another payer",
      { feeMode: 1, sponsorRef: ALLOWANCE },
      "its fee isn't paid by this wallet",
    ],
    ["a tip", { tipPerRU: "1" }, "it adds a tip"],
    ["an Ethereum tie", { ethRefNumber: "5" }, "it depends on Ethereum"],
    [
      "other rules",
      { ruleVersion: RULE_VERSION + 1 },
      "it is for other rules than the chain's",
    ],
  ])("the header: %s", (_name, change, words) => {
    expect(refused(nodeDraft(ask, { header: change }))).toContain(words);
  });

  it("a lane the operation never uses", () => {
    const claim = { ...claimAsk([`0x${"01".repeat(32)}`]), nonceLane: 3 };
    expect(refused(nodeDraft(claim), claim)).toContain(
      "it would wait in another line than this kind of change uses"
    );
  });

  it("another sponsorship than the one chosen", () => {
    const sponsored = sendAsk({ feeMode: 1, sponsorRef: ALLOWANCE });
    const draft = nodeDraft(sponsored, {
      header: { sponsorRef: `0x${"5b".repeat(32)}` },
    });
    expect(refused(draft, sponsored)).toContain(
      "its fee isn't paid the way you chose"
    );
  });

  it("a fee limit above the one the page showed", () => {
    const draft = nodeDraft(ask, {
      header: { maxFee: (MOST + 1n).toString() },
    });
    expect(refused(draft)).toContain(
      "its fee limit is higher than this page showed"
    );
  });

  it("a fee limit far above the network's fees", () => {
    const most = WORST * 9n + 2n;
    const draft = nodeDraft(ask, { header: { maxFee: most.toString() } });
    expect(refused(draft, ask, { ...ctx, mostFee: most })).toContain(
      "its fee limit is far above the network's fees"
    );
  });

  it("a fee limit the draft's own figures don't give", () => {
    const draft = nodeDraft(ask, { fee: { maxFee: (MOST - 1n).toString() } });
    expect(refused(draft)).toContain("its fee limit isn't the one asked for");
  });

  it("a work limit above the page's", () => {
    const draft = nodeDraft(ask, {
      header: { maxWork: (WORK + 1n).toString() },
    });
    expect(refused(draft)).toContain(
      "its work limit isn't the one the network quoted"
    );
  });

  it("no fee limit shown", () => {
    expect(refused(nodeDraft(ask), ask, { ...ctx, mostFee: null })).toContain(
      "this page didn't show its fee limit"
    );
  });

  it("another network", () => {
    const draft = nodeDraft(ask, { network: `0x${"0".repeat(60)}6530` });
    expect(refused(draft)).toContain("it is for another network");
  });

  it("no network named for the page", () => {
    expect(refused(nodeDraft(ask), ask, { ...ctx, networkId: null })).toContain(
      "it is for another network"
    );
  });

  it("a clock more than ten minutes off", () => {
    const problems = refused(nodeDraft(ask), ask, {
      ...ctx,
      clock: CLOCK + 11 * 60_000,
    });
    expect(problems).toEqual([CLOCK_PROBLEM]);
    // On 6529.io the other clock is the network's, not a validator's.
    expect(CLOCK_PROBLEM).toBe(
      "the network's clock is more than ten minutes from this computer's"
    );
    try {
      checkedDraft(nodeDraft(ask), ask, { ...ctx, clock: CLOCK + 11 * 60_000 });
    } catch (error) {
      expect((error as ChainOperationError).resultName).toBe("CLOCK");
      expect((error as ChainOperationError).values["minutes"]).toBe("11");
    }
  });

  it("a window longer than the chain allows", () => {
    expect(
      refused(nodeDraft(ask), ask, { ...ctx, maxValidityMs: 60_000 })
    ).toContain("its time window is longer than the chain allows");
  });

  it("a start later than the node's time", () => {
    const draft = nodeDraft(ask, {
      header: { notBefore: String(CLOCK + 120_000) },
    });
    expect(refused(draft)).toContain("its start time isn't the one asked for");
  });

  it("another kind of change", () => {
    const draft = { ...nodeDraft(ask), opType: 0x0903 };
    expect(refused(draft)).toContain("it is another kind of change");
  });

  it("an extra field in the header", () => {
    const draft = nodeDraft(ask, {
      typedExtra: (typed) => ({
        ...typed,
        message: {
          ...typed.message,
          header: { ...(typed.message["header"] as Header), extra: 1 },
        },
      }),
    });
    expect(refused(draft)).toContain(
      "it carries something you didn't ask for, or leaves out part of the change"
    );
  });

  it("types the chain doesn't use", () => {
    const draft = nodeDraft(ask, {
      typedExtra: (typed) => ({
        ...typed,
        types: { ...typed.types, Extra: [{ name: "x", type: "uint8" }] },
      }),
    });
    expect(refused(draft)).toContain(
      "it isn't written the way the chain writes this change"
    );
  });

  it("another domain name", () => {
    const draft = nodeDraft(ask, {
      typedExtra: (typed) => ({
        ...typed,
        domain: { ...typed.domain, name: "6529 Other" },
      }),
    });
    expect(refused(draft)).toContain("it isn't for the 6529 network");
  });

  it("a domain with a field the chain's domain doesn't have", () => {
    const draft = nodeDraft(ask, {
      typedExtra: (typed) => ({
        ...typed,
        domain: { ...typed.domain, chainId: 1 },
      }),
    });
    expect(refused(draft)).toContain("it isn't for the 6529 network");
  });

  it("a txId that isn't the digest of what is shown", () => {
    const draft = { ...nodeDraft(ask), txId: `0x${"ee".repeat(32)}` as Hex };
    expect(refused(draft)).toEqual([
      "what you would approve isn't this change",
    ]);
  });

  it("bytes that aren't what is shown", () => {
    const other = nodeDraft(
      sendAsk({ body: { ...ask.body, amount: "6000000000000000000" } })
    );
    const draft = { ...nodeDraft(ask), unsigned: other.unsigned };
    expect(refused(draft)).toEqual([
      "what would be sent isn't what you would approve",
    ]);
  });

  it("a nonce other than a kept place", () => {
    const kept = sendAsk({ nonce: "6" });
    expect(refused(nodeDraft(kept), kept)).toContain(
      "its number isn't the one asked for"
    );
  });

  it("the claim's ids", () => {
    const claim = claimAsk([`0x${"01".repeat(32)}`]);
    const draft = nodeDraft(claim, {
      body: { pendingIds: [`0x${"02".repeat(32)}`] },
    });
    expect(refused(draft, claim)).toContain(
      "it claims other transfers than the ones you chose"
    );
  });
});

describe("the network pin", () => {
  const ask = sendAsk();
  const PINNED: Hex = `0x${"0".repeat(60)}6531`;
  const gatewayNames = (network: Hex) =>
    jest.spyOn(chainGateway, "getStatus").mockResolvedValue({
      head: { network },
      finalized: { network },
    } as Awaited<ReturnType<typeof chainGateway.getStatus>>);

  it("refuses a draft for the gateway's network when the build pins another", () => {
    setTestPublicEnv({ NEXT_PUBLIC_CHAIN_NETWORK_ID: PINNED });
    // The page was told the gateway's network, and the draft is for it.
    expect(draftProblems(nodeDraft(ask), ask, ctx)).toContain(
      "it isn't for the network this site is built for"
    );
  });

  it("passes a draft for the pinned network", () => {
    setTestPublicEnv({ NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK });
    expect(draftProblems(nodeDraft(ask), ask, ctx)).toEqual([]);
  });

  it("takes the build's network over the gateway's", async () => {
    setTestPublicEnv({ NEXT_PUBLIC_CHAIN_NETWORK_ID: PINNED });
    const status = gatewayNames(NETWORK);
    await expect(readNetwork()).resolves.toBe(PINNED);
    expect(status).not.toHaveBeenCalled();
  });

  it("takes the gateway's network only when the build names none", async () => {
    gatewayNames(NETWORK);
    await expect(readNetwork()).resolves.toBe(NETWORK);
  });
});

describe("the nonce a Send or a Claim takes at Sign", () => {
  /** The gateway drafts `ask` at the nonce asked for, else at 7. */
  const drafterFor = (ask: DraftAsk) => async (request: ChainDraftRequest) =>
    nodeDraft(ask, { header: { nonce: request.nonce ?? "7" } });
  const sign = (checked: Awaited<ReturnType<typeof draftChecked>>) =>
    signAndSubmit({} as Config, SIGNER, checked, () => undefined);

  it("follows the wallet's last write, as an identity's move from the wallet does", async () => {
    jest.useFakeTimers({ now: CLOCK });
    try {
      jest.spyOn(chainGateway, "submit").mockResolvedValue({} as never);
      jest
        .spyOn(chainGateway, "getTx")
        .mockResolvedValue({ status: "pending" } as never);
      const send = sendAsk();
      const sent = await draftChecked(send, ctx, undefined, drafterFor(send));
      await sign(sent);
      const claim = claimAsk([`0x${"c1".repeat(32)}`]);
      const claimed = await draftChecked(
        claim,
        ctx,
        undefined,
        drafterFor(claim)
      );
      expect(claimed.typedData.message["header"]).toMatchObject({
        nonce: "8",
      });
      await sign(claimed);
      // A move to an identity from the same wallet goes after both.
      let asked: string | undefined;
      jest
        .spyOn(chainGateway, "draft")
        .mockImplementation(async (request: ChainDraftRequest) => {
          asked = request.nonce;
          throw new Error("The draft itself isn't under test here.");
        });
      const move = fundIdentity(SIGNER, `0x${"0a".repeat(32)}`, ASSET, 5n);
      await expect(
        draftOperation(move.request, move.primaryType)
      ).rejects.toThrow();
      expect(asked).toBe("9");
    } finally {
      jest.useRealTimers();
    }
  });

  it("isn't sent when another write from the wallet took its nonce after its draft, and counts as replaced", async () => {
    jest.useFakeTimers({ now: CLOCK });
    try {
      const submit = jest
        .spyOn(chainGateway, "submit")
        .mockResolvedValue({} as never);
      jest
        .spyOn(chainGateway, "getTx")
        .mockResolvedValue({ status: "pending" } as never);
      // A wallet of its own: this file's other writes stay out of its record.
      const wallet: Hex = "0x3333333333333333333333333333333333333333";
      const send = sendAsk({ signer: wallet });
      const sent = await draftChecked(send, ctx, undefined, drafterFor(send));
      // While the Send waits at the wallet, a Claim takes the same nonce.
      jest.setSystemTime(CLOCK + 1_000);
      const claim = { ...claimAsk([`0x${"c2".repeat(32)}`]), signer: wallet };
      await sign(await draftChecked(claim, ctx, undefined, drafterFor(claim)));
      const failure = await sign(sent).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(ChainNonceGoneError);
      expect(placeGone(failure)).toBe(true);
      expect(submit).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("lets the gateway pick again after the chain refused the nonce a Send asked for", async () => {
    jest.useFakeTimers({ now: CLOCK });
    try {
      jest
        .spyOn(chainGateway, "submit")
        .mockResolvedValueOnce({} as never)
        .mockRejectedValueOnce(
          new ChainGatewayError(422, "inadmissible", "0x0301 NONCE, detail 8")
        );
      jest
        .spyOn(chainGateway, "getTx")
        .mockResolvedValue({ status: "pending" } as never);
      const wallet: Hex = "0x4444444444444444444444444444444444444444";
      const send = sendAsk({ signer: wallet });
      const asked: (string | undefined)[] = [];
      const drafter = async (request: ChainDraftRequest) => {
        asked.push(request.nonce);
        return nodeDraft(send, { header: { nonce: request.nonce ?? "7" } });
      };
      await sign(await draftChecked(send, ctx, undefined, drafter));
      // Another device took 8 first.
      const refused = await draftChecked(send, ctx, undefined, drafter);
      await expect(sign(refused)).rejects.toThrow("0x0301");
      await draftChecked(send, ctx, undefined, drafter);
      expect(asked).toEqual([undefined, "8", undefined]);
    } finally {
      jest.useRealTimers();
    }
  });
});
