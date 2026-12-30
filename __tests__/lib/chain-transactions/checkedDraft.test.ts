/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import { encodeCe, toHex, zeroValue } from "@/lib/chain/codec/ce";
import {
  encodeType,
  hashStruct,
  typedDataDigest,
  typeHash,
} from "@/lib/chain/codec/eip712";
import {
  encodeUnsignedTx,
  primaryStruct,
  txHeader,
  txIdOf,
} from "@/lib/chain/codec/envelope";
import { familyOperation } from "@/lib/chain/codec/ops";
import type { CeType, StructType } from "@/lib/chain/codec/schema";
import type { ChainDraft, ChainTypedData } from "@/lib/chain-identity/gateway";
import { chainGateway, ChainGatewayError } from "@/lib/chain-identity/gateway";
import { ChainOperationError, digestOf } from "@/lib/chain-identity/operation";
import {
  pinnedTypes,
  type PinnedTypes,
} from "@/lib/chain-identity/typedDataTypes";
import * as envelope from "@/lib/chain/codec/envelope";
import * as typedDataTypes from "@/lib/chain-identity/typedDataTypes";
import {
  MORE_SIGNERS_PROBLEM,
  OTHER_ACTION_PROBLEM,
  OTHER_VERSION_PROBLEM,
} from "@/lib/chain-transactions/askRefusal";
import {
  type CheckedDraft,
  checkedDraft,
  draftProblems,
  NOT_YET_PROBLEM,
} from "@/lib/chain-transactions/checkedDraft";
import type {
  DraftAsk,
  DraftCheckContext,
} from "@/lib/chain-transactions/draftAsk";
import { CLOCK_PROBLEM } from "@/lib/chain-transactions/draftHeader";
import { opSchemasOf } from "@/lib/chain-transactions/opSchema";
import { type Cover, readNetwork } from "@/lib/chain-transactions/reads";
import {
  SIGNED_OPS,
  type SignedOpName,
} from "@/lib/chain-transactions/signedOps";
import {
  draftChecked,
  draftRequest,
  quote,
  signAndSubmit,
} from "@/lib/chain-transactions/flow";
import {
  CHAIN_OPS,
  type ChainOpCase,
  SCHEMA_REF,
} from "@/tests/support/chainOps";
import { FAMILY_OPS } from "@/lib/chain/codec/families";
import type { FamilyOp, OpFamily } from "@/lib/chain/codec/families/types";
import {
  MERGE_VECTORS,
  OP_EXAMPLES,
  OP_TYPE_VECTORS,
} from "./fixtures/signedOpVectors";
import { FAMILY_FIXTURES } from "./fixtures/families";
import {
  EXAMPLE_BATCH_ROW,
  EXAMPLE_CHOICE_ROW,
  EXAMPLE_FAMILY,
  EXAMPLE_PAYMENT,
  EXAMPLE_PAYMENT_ROW,
  EXAMPLE_PROPOSE_ROW,
  withExampleFamily,
  type WithExample,
} from "../chain/codec/fixtures/exampleFamily";
import { fundIdentity } from "@/lib/chain-identity/identityOps";
import {
  ChainNonceGoneError,
  draftOperation,
} from "@/lib/chain-identity/operation";
import { placeGone } from "@/lib/chain-transactions/status";
import type { ChainDraftRequest } from "@/lib/chain-identity/gateway";
import type { Config } from "wagmi";

/** Every draft a wallet was asked to sign, in order. */
const mockSigned: unknown[] = [];

jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({
    keyType: 1,
    sign: async (draft: unknown) => {
      mockSigned.push(draft);
      return `0x${"12".repeat(65)}`;
    },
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
  // GET /v1/ops as a rule version 16 node serves it (the sandbox's list).
  schemas: opSchemasOf(CHAIN_OPS.filter((op) => op.listed)),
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
    principal: ask.principal ?? ZERO32,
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

/** A typed-data value in the codec's form: wide integers as bigint. */
function codecValue(type: CeType, value: unknown): unknown {
  if (type.kind === "uint" || type.kind === "int") {
    return type.bits > 32 ? BigInt(String(value)) : Number(value);
  }
  if (type.kind === "optional") {
    return codecValue(type.inner, value);
  }
  if (type.kind === "list" || type.kind === "set") {
    return (value as unknown[]).map((item) => codecValue(type.item, item));
  }
  if (type.kind === "struct") {
    const fields = value as Record<string, unknown>;
    return Object.fromEntries(
      type.fields.map(([name, field]) => [
        name,
        codecValue(field, fields[name]),
      ])
    );
  }
  return value;
}

/** An operation as SIGNED_OPS holds it. */
type Signed = (typeof SIGNED_OPS)[SignedOpName];

/**
 * The key GET /v1/ops gives the form of a variant body `op` is: its case,
 * or its action's "opType/opVersion"; null for an operation with one body.
 */
function formKey(op: Signed): string | null {
  if (op.codec.variantCase !== undefined) {
    return String(op.codec.variantCase);
  }
  return op.pair === undefined ? null : `${op.pair[0]}/${op.pair[1]}`;
}

/** The body as the node writes it: each left-out optional field as its zero. */
function nodeBody(
  ask: DraftAsk,
  signed: Signed = SIGNED_OPS[ask.opType]
): Record<string, unknown> {
  const { codec, optional } = signed;
  const body: Record<string, unknown> = { ...ask.body };
  for (const [name, type] of codec.body.fields) {
    if (optional.includes(name)) {
      body[name] ??= zeroValue(type);
    }
  }
  return body;
}

/** The codec's form of a header and body, for its own txId and bytes. */
function codecTx(
  ask: DraftAsk,
  header: Header,
  body: Record<string, unknown>,
  network: Hex,
  op = SIGNED_OPS[ask.opType].codec
) {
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
  const b = Object.fromEntries(
    op.body.fields.map(([name, type]) => [name, codecValue(type, body[name])])
  );
  return { networkId: network, header: h, op, body: b } as Parameters<
    typeof txIdOf
  >[0];
}

/**
 * A draft as the gateway answers it, consistent in itself; of `o.signed`
 * under `o.types` where SIGNED_OPS and the pinned types don't hold it.
 */
function nodeDraft(
  ask: DraftAsk,
  o: {
    header?: Header;
    body?: Record<string, unknown>;
    network?: Hex;
    fee?: Partial<ChainDraft["fee"]>;
    typedExtra?: (typed: ChainTypedData) => ChainTypedData;
    signed?: Signed;
    types?: PinnedTypes | null;
  } = {}
): ChainDraft {
  const signed = o.signed ?? SIGNED_OPS[ask.opType];
  const { codec } = signed;
  const primary = codec.primaryType;
  const types = o.types ?? pinnedTypes(primary) ?? {};
  const header = nodeHeader(ask, o.header);
  const body = o.body ?? nodeBody(ask, signed);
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
  const tx = codecTx(ask, header, body, network, codec);
  return {
    txId: txIdOf(tx),
    opType: codec.opType,
    opName: codec.name,
    opVersion: codec.opVersion,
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

describe("a change more than the wallet's own key signs", () => {
  const MEMBER: Hex = "0x4444444444444444444444444444444444444444";
  const COSIGNER: Hex = "0x5555555555555555555555555555555555555555";
  const MERGED: Hex = "0x6666666666666666666666666666666666666666";

  it.each([
    ["a member key for entry 0", { member: MEMBER }],
    ["signature entries", { signers: [{ role: 2, signer: COSIGNER }] }],
    ["no signature entries, named", { signers: [] }],
    ["co-signers", { cosigners: [COSIGNER] }],
    ["a merge's other side", { mergeSources: [MERGED] }],
  ] as const)(
    "is refused before signing until the page checks its entries: %s",
    (_name, over) => {
      const draft = nodeDraft(sendAsk());
      const ask = sendAsk(over);
      expect(draftProblems(draft, ask, ctx)).toEqual([MORE_SIGNERS_PROBLEM]);
      expect(() => checkedDraft(draft, ask, ctx)).toThrow(ChainOperationError);
    }
  );

  const COVER: Cover = {
    allowanceId: `0x${"77".repeat(32)}`,
    sponsor: "0x7777777777777777777777777777777777777777",
    covers: ["BALANCE_TRANSFER"],
    address: false,
    left: 10n ** 18n,
    expiresAt: 1_900_000_000_000,
    paysFailures: false,
  };

  it.each<[string, Partial<DraftAsk>]>([
    ["a member key for entry 0", { member: MEMBER }],
    ["no signature entries, named", { signers: [] }],
    ["co-signers", { cosigners: [COSIGNER] }],
    ["a merge's other side", { mergeSources: [MERGED] }],
    ["another version", { opVersion: 2 }],
    [
      "an operation the page doesn't sign",
      { opType: "toString" as SignedOpName },
    ],
  ])(
    "is refused before anything is asked of the node: %s",
    async (_name, over) => {
      const asked: ChainDraftRequest[] = [];
      const drafter = async (request: ChainDraftRequest) => {
        asked.push(request);
        return nodeDraft(sendAsk());
      };
      const ask = sendAsk(over);
      const refused = { reason: "draft_mismatch", resultName: "DRAFT_REFUSED" };
      await expect(
        draftChecked(ask, ctx, undefined, drafter)
      ).rejects.toMatchObject(refused);
      await expect(
        quote(() => ask, null, undefined, drafter)
      ).rejects.toMatchObject(refused);
      await expect(
        quote(() => ask, COVER, undefined, drafter)
      ).rejects.toMatchObject(refused);
      // The sponsored ask alone, beside an own-fee ask the page signs.
      await expect(
        quote((c) => (c === null ? sendAsk() : ask), COVER, undefined, drafter)
      ).rejects.toMatchObject(refused);
      expect(asked).toEqual([]);
    }
  );

  it("would be drafted with its member key and its own lists as given, and leaves out a list not given", () => {
    const named = draftRequest(
      sendAsk({
        member: MEMBER,
        cosigners: [COSIGNER],
        mergeSources: [MERGED],
      })
    );
    const plain = draftRequest(sendAsk());
    expect(named).toMatchObject({
      signer: SIGNER,
      member: MEMBER,
      cosigners: [COSIGNER],
      mergeSources: [MERGED],
    });
    expect(Object.keys(plain)).toEqual(
      expect.not.arrayContaining(["member", "cosigners", "mergeSources"])
    );
    expect(plain).toMatchObject({ signer: SIGNER });
  });
});

describe("the version of a change", () => {
  it("is refused when it isn't the one the page's codec writes", () => {
    const draft = nodeDraft(sendAsk());
    const ask = sendAsk({ opVersion: 2 });
    expect(draftProblems(draft, ask, ctx)).toEqual([OTHER_VERSION_PROBLEM]);
    expect(() => checkedDraft(draft, ask, ctx)).toThrow(ChainOperationError);
  });

  describe("of a family's operation at version 2, its structs nested two deep", () => {
    const listed = CHAIN_OPS.filter((op) => op.listed);
    const batchAsk = (over: Partial<DraftAsk> = {}): DraftAsk => ({
      opType: "EXAMPLE_BATCH" as SignedOpName,
      opVersion: 2,
      principal: null,
      keyType: 1,
      signer: SIGNER,
      nonceLane: 0,
      body: {
        legs: [
          { amount: "5", to: { id: word(TO) } },
          { amount: "7000000000000", to: { id: OTHER_IDENTITY } },
        ],
      },
      ...over,
    });
    /** The made-up family's draft check, with its operation and its draft. */
    const withBatch = <T>(
      run: (
        problems: (ask: DraftAsk, rows?: readonly unknown[]) => string[],
        signed: Signed,
        draft: ChainDraft
      ) => T
    ): T =>
      withExampleFamily((loaded) => {
        const signed = loaded.SIGNED_OPS["EXAMPLE_BATCH"] as Signed;
        const draft = nodeDraft(batchAsk(), {
          signed,
          types: loaded.pinnedTypes("ExampleBatch"),
        });
        return run(
          (ask, rows = [...listed, EXAMPLE_BATCH_ROW]) =>
            loaded.draftProblems(draft, ask, {
              ...ctx,
              schemas: opSchemasOf(rows),
            }),
          signed,
          draft
        );
      });

    it("passes the whole check", () => {
      withBatch((problems) => {
        expect(problems(batchAsk())).toEqual([]);
      });
    });

    it("is refused at version 1", () => {
      withBatch((problems) => {
        expect(problems(batchAsk({ opVersion: 1 }))).toEqual([
          OTHER_VERSION_PROBLEM,
        ]);
      });
    });

    it("is refused where the chain lists another version of it only", () => {
      withBatch((problems) => {
        expect(
          problems(batchAsk(), [
            ...listed,
            { ...EXAMPLE_BATCH_ROW, opVersion: 1 },
          ])
        ).toContain("the chain doesn't take this kind of change");
      });
    });

    it("writes its version into the bytes it sends, after its code", () => {
      withBatch((_problems, signed, draft) => {
        const ask = batchAsk();
        const tx = codecTx(
          ask,
          nodeHeader(ask),
          nodeBody(ask, signed),
          NETWORK,
          signed.codec
        );
        const v2 = encodeUnsignedTx(tx);
        const v1 = encodeUnsignedTx({ ...tx, op: { ...tx.op, opVersion: 1 } });
        const at = v2.findIndex((byte, i) => byte !== v1[i]);
        expect(toHex(v2)).toBe(draft.unsigned);
        expect(v2.length).toBe(v1.length);
        expect([...v2.slice(at - 3, at + 1)]).toEqual([0x09, 0xfb, 0x00, 0x02]);
        expect(v1[at]).toBe(1);
        expect([...v2.slice(at + 1)]).toEqual([...v1.slice(at + 1)]);
      });
    });
  });
});

describe("a variant body's form", () => {
  type Row = (typeof CHAIN_OPS)[number];
  const rows: readonly Row[] = [
    ...CHAIN_OPS.filter((op) => op.listed),
    EXAMPLE_CHOICE_ROW,
    EXAMPLE_PROPOSE_ROW,
  ];
  const PAYEE: Hex = `0x${"3c".repeat(32)}`;
  const choiceAsk = (over: Partial<DraftAsk> = {}): DraftAsk => ({
    opType: "EXAMPLE_CHOICE_TWO" as SignedOpName,
    opVersion: 1,
    principal: null,
    keyType: 1,
    signer: SIGNER,
    nonceLane: 0,
    body: { amount: "7000000000000" },
    ...over,
  });
  const proposeAsk = (over: Partial<DraftAsk> = {}): DraftAsk => ({
    opType: "EXAMPLE_PROPOSE_PAYMENT" as SignedOpName,
    opVersion: 2,
    principal: null,
    keyType: 1,
    signer: SIGNER,
    nonceLane: 0,
    body: {
      opType: 0x09fe,
      opVersion: 1,
      action: { amount: "5", to: { id: PAYEE } },
    },
    ...over,
  });
  /** The made-up family's draft check, with the node's draft of `asked`. */
  const withForm = <T>(
    asked: DraftAsk,
    run: (
      problems: (ask: DraftAsk, listing?: readonly unknown[]) => string[],
      signed: Signed,
      draft: ChainDraft,
      loaded: WithExample
    ) => T,
    types?: (pinned: PinnedTypes | null) => PinnedTypes
  ): T =>
    withExampleFamily((loaded) => {
      const signed = loaded.SIGNED_OPS[asked.opType] as Signed;
      const pinned = loaded.pinnedTypes(signed.codec.primaryType);
      const draft = nodeDraft(asked, {
        signed,
        types: types === undefined ? pinned : types(pinned),
      });
      return run(
        (ask, listing = rows) =>
          loaded.draftProblems(draft, ask, {
            ...ctx,
            schemas: opSchemasOf(listing),
          }),
        signed,
        draft,
        loaded
      );
    });
  /** The rows with `name`'s row changed, or left out where `change` gives null. */
  const rowsWith = (
    name: string,
    change: (row: Row) => Row | null
  ): readonly unknown[] =>
    rows.flatMap((row) => {
      const changed = row.name === name ? change(row) : row;
      return changed === null ? [] : [changed];
    });
  /** The draft requests the page sends the node for a fee quote of `asked`. */
  const requested = async (asked: DraftAsk): Promise<ChainDraftRequest[]> => {
    const out: ChainDraftRequest[] = [];
    await withForm(asked, (_problems, _signed, draft, loaded) =>
      loaded.quote(
        () => asked,
        null,
        undefined,
        async (request) => {
          out.push(request);
          return draft;
        }
      )
    );
    return out;
  };

  describe("by its case, as SERVING_GRANT's", () => {
    it("passes the whole check", () => {
      withForm(choiceAsk(), (problems) => {
        expect(problems(choiceAsk())).toEqual([]);
      });
    });

    it("writes its case after its version, before the case's own body", () => {
      withForm(choiceAsk(), (_problems, signed, draft) => {
        const ask = choiceAsk();
        const { codec } = signed;
        const tx = codecTx(
          ask,
          nodeHeader(ask),
          nodeBody(ask, signed),
          NETWORK,
          codec
        );
        const cased = encodeUnsignedTx(tx);
        const bare = encodeUnsignedTx({
          ...tx,
          op: familyOperation(
            codec.name,
            codec.opType,
            codec.primaryType,
            codec.body,
            { opVersion: codec.opVersion }
          ),
        });
        const body = encodeCe(codec.body, tx.body as never);
        const head = bare.slice(0, bare.length - body.length);
        expect(toHex(cased)).toBe(draft.unsigned);
        expect([...head.slice(-4)]).toEqual([0x09, 0xfa, 0x00, 0x01]);
        expect([...cased]).toEqual([...head, 0x00, 0x02, ...body]);
      });
    });

    it("is drafted by its operation's name, with its case", async () => {
      const asked = await requested(choiceAsk());
      expect(asked).toEqual([
        expect.objectContaining({
          opType: "EXAMPLE_CHOICE",
          opVersion: 1,
          variantCase: 2,
        }),
      ]);
    });

    it.each([
      [
        "under another primary type",
        (c: ChainOpCase): ChainOpCase | null => ({
          ...c,
          primaryType: "ExampleChoiceOther",
        }),
      ],
      [
        "with another field type",
        (c: ChainOpCase): ChainOpCase | null => ({
          ...c,
          body: [{ name: "amount", type: "uint128" }],
        }),
      ],
      ["not at all", (_c: ChainOpCase): ChainOpCase | null => null],
    ] as const)(
      "is refused where the chain lists that case %s",
      (_name, change) => {
        const listing = rowsWith("EXAMPLE_CHOICE", (row) => ({
          ...row,
          variant: {
            caseType: "uint16",
            cases: (row.variant?.cases ?? []).flatMap((c) => {
              const changed =
                "variantCase" in c && c.variantCase === 2 ? change(c) : c;
              return changed === null ? [] : [changed];
            }),
          },
        }));
        withForm(choiceAsk(), (problems) => {
          expect(problems(choiceAsk(), listing)).toContain(
            "it isn't written the way the chain writes this change"
          );
        });
      }
    );

    it("is refused where the chain lists the operation with one body", () => {
      const listing = rowsWith("EXAMPLE_CHOICE", (row) => ({
        ...row,
        primaryType: "ExampleChoiceTwo",
        body: [{ name: "amount", type: "uint64" }],
        variant: null,
      }));
      withForm(choiceAsk(), (problems) => {
        expect(problems(choiceAsk(), listing)).toContain(
          "it isn't written the way the chain writes this change"
        );
      });
    });

    it("is refused when the node drafts its other case", () => {
      const one = choiceAsk({
        opType: "EXAMPLE_CHOICE_ONE" as SignedOpName,
        body: { to: { id: PAYEE } },
      });
      withForm(one, (problems) => {
        expect(problems(choiceAsk())).toContain(
          "it isn't written the way the chain writes this change"
        );
      });
    });
  });

  describe("by the action it carries, as PROPOSAL_CREATE 2's", () => {
    it("passes the whole check", () => {
      withForm(proposeAsk(), (problems) => {
        expect(problems(proposeAsk())).toEqual([]);
      });
    });

    it.each([
      ["another operation", 0x09fb, 1],
      ["another version of it", 0x09fe, 2],
    ] as const)(
      "is refused when its body carries %s",
      (_name, opType, opVersion) => {
        const ask = proposeAsk({
          body: { ...proposeAsk().body, opType, opVersion },
        });
        withForm(ask, (problems) => {
          expect(problems(ask)).toEqual([OTHER_ACTION_PROBLEM]);
        });
      }
    );

    it("is refused where the chain lists another action only", () => {
      const listing = rowsWith("EXAMPLE_PROPOSE", (row) => ({
        ...row,
        variant: {
          caseType: "pair",
          cases: (row.variant?.cases ?? []).map((c) => ({
            ...c,
            opType: 0x09fb,
          })),
        },
      }));
      withForm(proposeAsk(), (problems) => {
        expect(problems(proposeAsk(), listing)).toContain(
          "it isn't written the way the chain writes this change"
        );
      });
    });

    it("is refused when the node's types give its action other fields", () => {
      withForm(
        proposeAsk(),
        (problems) => {
          expect(problems(proposeAsk())).toContain(
            "it isn't written the way the chain writes this change"
          );
        },
        (pinned) => ({
          ...pinned,
          ExamplePaymentBody: [
            { name: "amount", type: "uint128" },
            { name: "to", type: "ExamplePayee" },
          ],
        })
      );
    });

    it("is drafted by its operation's name, with no case", async () => {
      const asked = await requested(proposeAsk());
      expect(asked).toEqual([
        expect.objectContaining({ opType: "EXAMPLE_PROPOSE", opVersion: 2 }),
      ]);
      expect(asked[0]).not.toHaveProperty("variantCase");
    });
  });
});

// ------------------------------------------- every operation the page signs

/** A codec type as EIP-712 names it. */
function eip712Of(type: CeType): string {
  switch (type.kind) {
    case "uint":
      return `uint${type.bits}`;
    case "int":
      return `int${type.bits}`;
    case "bytesN":
      return `bytes${type.size}`;
    case "optional":
      return eip712Of(type.inner);
    case "list":
    case "set":
      return `${eip712Of(type.item)}[]`;
    case "struct":
      return type.name;
    default:
      return type.kind;
  }
}

/** Every struct `type` nests, however deep, into `out` by name. */
function nestedStructs(type: CeType, out: Map<string, StructType>): void {
  if (type.kind === "optional") {
    nestedStructs(type.inner, out);
  } else if (type.kind === "list" || type.kind === "set") {
    nestedStructs(type.item, out);
  } else if (type.kind === "struct" && !out.has(type.name)) {
    out.set(type.name, type);
    for (const [, field] of type.fields) {
      nestedStructs(field, out);
    }
  }
}

const pinnedBody = (name: SignedOpName) => {
  const primary = SIGNED_OPS[name].codec.primaryType;
  return pinnedTypes(primary)?.[`${primary}Body`];
};

/**
 * The kinds of operation among `ops` that no whole transaction in
 * `examples` (their names) is of: a form by its case, a form by the action
 * it carries, an operation at a later version than 1. The first of each a
 * family file adds brings the validator's example, so its bytes and txId
 * are held to the validator's (FamilyFixtures.examples).
 */
function missingExamples(
  ops: Readonly<Record<string, FamilyOp>>,
  examples: readonly string[]
): string[] {
  const kinds: readonly (readonly [string, (op: FamilyOp) => boolean])[] = [
    ["a form by its case", (op) => op.codec.variantCase !== undefined],
    ["a form by the action it carries", (op) => op.pair !== undefined],
    ["an operation at a later version", (op) => op.codec.opVersion > 1],
  ];
  const named = new Set(examples);
  const entries = Object.entries(ops);
  return kinds
    .filter(
      ([, is]) =>
        entries.some(([, op]) => is(op)) &&
        !entries.some(([name, op]) => is(op) && named.has(name))
    )
    .map(([kind]) => kind);
}

/** The rule version the test list of operations (CHAIN_OPS) is from. */
const LIST_RULE = 16;

/** A row of the test list of operations. */
type ChainRow = (typeof CHAIN_OPS)[number];

/** The form a row lists: its primary type and body, or a case's. */
interface OpForm {
  readonly primaryType: string | null;
  readonly body: unknown;
}

/**
 * How `rows`, the rule version 16 list, give `op` (`name` in SIGNED_OPS):
 * its row's form, and what is wrong. One the chain runs at 16 has a listed
 * row. One it opens later (`fromRule`) has none listed, and a row of its
 * own that opens at that rule version, copied from schema.rs at a
 * validator commit (chainOps.ts `opensAt`, `SCHEMA_REF`).
 */
function rule16Listing(
  name: string,
  op: Signed,
  rows: readonly ChainRow[]
): { readonly problems: string[]; readonly form: OpForm | undefined } {
  const later = (op.fromRule ?? 0) > LIST_RULE;
  const own = rows.filter(
    (r) => r.opType === op.codec.opType && r.opVersion === op.codec.opVersion
  );
  const problems: string[] = [];
  if (later && own.some((r) => r.listed)) {
    problems.push(`${name}: listed at rule version 16, which it opens after`);
  }
  const row = later
    ? own.find((r) => r.opensAt?.ruleVersion === op.fromRule)
    : own.find((r) => r.listed);
  if (row?.name !== op.codec.name) {
    return {
      problems: [...problems, `${name}: no row of its own`],
      form: undefined,
    };
  }
  if (later && !SCHEMA_REF.test(row.opensAt?.from ?? "")) {
    problems.push(`${name}: its row names no schema.rs ref`);
  }
  const [listed] = opSchemasOf([row]);
  const key = formKey(op);
  const form = key === null ? listed : listed?.cases.find((c) => c.key === key);
  return { problems, form };
}

describe("every operation the page signs", () => {
  const ops = Object.entries(SIGNED_OPS) as [
    SignedOpName,
    (typeof SIGNED_OPS)[SignedOpName],
  ][];

  it.each(ops)("%s: pins the body its codec writes", (name, op) => {
    // A variant body's form is keyed by its operation's name and "_".
    const named = formKey(op) === null ? op.codec.name : `${op.codec.name}_`;
    expect(formKey(op) === null ? name : name.slice(0, named.length)).toBe(
      named
    );
    expect(pinnedBody(name)).toEqual(
      op.codec.body.fields.map(([field, type]) => ({
        name: field,
        type: eip712Of(type),
      }))
    );
    const primary = op.codec.primaryType;
    const structs = new Map<string, StructType>();
    for (const [, type] of op.codec.body.fields) {
      nestedStructs(type, structs);
    }
    const pinned = pinnedTypes(primary) ?? {};
    expect(Object.keys(pinned).sort()).toEqual(
      [primary, "TxHeader", `${primary}Body`, ...structs.keys()].sort()
    );
    for (const [structName, { fields }] of structs) {
      expect(pinned[structName]).toEqual(
        fields.map(([field, type]) => ({ name: field, type: eip712Of(type) }))
      );
    }
  });

  it.each(ops)("%s: is listed so by a rule version 16 chain", (name, op) => {
    const { problems, form } = rule16Listing(name, op, CHAIN_OPS);
    expect(problems).toEqual([]);
    expect(form?.primaryType).toBe(op.codec.primaryType);
    expect(form?.body).toEqual(pinnedBody(name));
  });

  it("catches an operation the chain opens later listed at rule version 16", () => {
    // EXAMPLE_PAYMENT, made up: as the chain runs it now, and opening at
    // rule version 18.
    const now: Signed = { codec: EXAMPLE_PAYMENT, lanes: [3], optional: [] };
    const later: Signed = { ...now, fromRule: 18 };
    const unmarked: ChainRow = { ...EXAMPLE_PAYMENT_ROW, listed: false };
    const row: ChainRow = {
      ...EXAMPLE_PAYMENT_ROW,
      listed: false,
      opensAt: {
        ruleVersion: 18,
        from: "crates/chain-tx/src/schema.rs at 0123456789abcdef",
      },
    };
    const problems = (o: Signed, rows: readonly ChainRow[]) =>
      rule16Listing("EXAMPLE_PAYMENT", o, [...CHAIN_OPS, ...rows]).problems;
    expect(problems(later, [row])).toEqual([]);
    expect(problems(later, [{ ...row, listed: true }])).toEqual([
      "EXAMPLE_PAYMENT: listed at rule version 16, which it opens after",
    ]);
    expect(problems(later, [row, EXAMPLE_PAYMENT_ROW])).toEqual([
      "EXAMPLE_PAYMENT: listed at rule version 16, which it opens after",
    ]);
    expect(problems(later, [unmarked])).toEqual([
      "EXAMPLE_PAYMENT: no row of its own",
    ]);
    // A ref must name a commit, by at least 9 hex digits: never a branch.
    for (const from of [
      "",
      "crates/chain-tx/src/schema.rs at main",
      "crates/chain-tx/src/schema.rs at release/1.2.3",
      "crates/chain-tx/src/schema.rs at 01234567",
      "crates/chain-tx/src/schema.rs at 0123456789ABCDEF",
    ]) {
      expect(
        problems(later, [{ ...row, opensAt: { ruleVersion: 18, from } }])
      ).toEqual(["EXAMPLE_PAYMENT: its row names no schema.rs ref"]);
    }
    // Opening at 16 or before, it must be listed there.
    expect(problems(now, [row])).toEqual([
      "EXAMPLE_PAYMENT: no row of its own",
    ]);
    expect(problems(now, [EXAMPLE_PAYMENT_ROW])).toEqual([]);
  });

  it.each(Object.entries({ ...FAMILY_FIXTURES.vectors, ...OP_TYPE_VECTORS }))(
    "%s: has the validator's type and type hash",
    (name, vector) => {
      const { codec } = SIGNED_OPS[name as SignedOpName];
      const primary = codec.primaryType;
      const types = pinnedTypes(primary) ?? {};
      // The pinned body's struct, then every struct it nests, by name, as
      // EIP-712's encodeType writes a type and the types it uses.
      const body = `${primary}Body`;
      const nested = Object.keys(types)
        .filter((type) => ![primary, "TxHeader", body].includes(type))
        .sort();
      const written = [body, ...nested]
        .map(
          (type) =>
            `${type}(${(types[type] ?? []).map((f) => `${f.type} ${f.name}`).join(",")})`
        )
        .join("");
      expect(encodeType(codec.body)).toBe(vector.bodyType);
      expect(written).toBe(vector.bodyType);
      expect(vector.typeHash ?? vector.bodyTypeHash).toBeDefined();
      if (vector.typeHash !== undefined) {
        expect(typeHash(primaryStruct(codec))).toBe(vector.typeHash);
      }
      if (vector.bodyTypeHash !== undefined) {
        expect(typeHash(codec.body)).toBe(vector.bodyTypeHash);
      }
    }
  );

  it("waits in the lanes the validator app gives each", () => {
    // wallet-api.js LANES and lanesOf, crates/node-ui/assets/wallet-api.js
    // at validator commit 0d5bd14f, sha256
    // 3203fe83986722a00faf474fa61cb5e0baf9259e12158e1b3cf186c1b0f22208.
    // A wallet's removal may also take lanes 8 to 15 there, only where the
    // app knows the wallet's own rules (rulesProblem); this page doesn't
    // read them, so it keeps a removal to the everyday lanes.
    const everyday = [0, 1, 4, 5, 6, 7];
    // A family's fixture lanes come first, so none of them stands in for
    // the lanes of an operation the page signed before the family files.
    const special: Partial<Record<SignedOpName, readonly number[]>> = {
      ...FAMILY_FIXTURES.lanes,
      BALANCE_TRANSFER: [0, 3],
      PENDING_CLAIM: [0],
      IDENTITY_CREATE: [0],
      NONCE_SKIP: [...Array(16).keys()],
    };
    for (const [name, op] of ops) {
      expect([name, op.lanes]).toEqual([name, special[name] ?? everyday]);
    }
  });

  it.each(Object.entries({ ...FAMILY_FIXTURES.examples, ...OP_EXAMPLES }))(
    "%s: writes the validator's whole transaction, its bytes and txId",
    (name, example) => {
      const { codec } = SIGNED_OPS[name as SignedOpName];
      const tx = {
        networkId: example.networkId,
        header: txHeader(example.header),
        op: codec,
        body: example.body,
      } as Parameters<typeof txIdOf>[0];
      if (example.ceBody !== undefined) {
        expect(toHex(encodeCe(codec.body, example.body as never))).toBe(
          example.ceBody
        );
      }
      expect(toHex(encodeUnsignedTx(tx))).toBe(example.unsigned);
      expect(txIdOf(tx)).toBe(example.txId);
    }
  );

  it("bring a validator example for the first form by case, the first by action and the first later version", () => {
    expect(
      missingExamples(FAMILY_OPS, Object.keys(FAMILY_FIXTURES.examples))
    ).toEqual([]);
    const made = EXAMPLE_FAMILY.ops;
    expect(missingExamples(made, ["EXAMPLE_PAYMENT"])).toEqual([
      "a form by its case",
      "a form by the action it carries",
      "an operation at a later version",
    ]);
    expect(
      missingExamples(made, ["EXAMPLE_CHOICE_TWO", "EXAMPLE_BATCH"])
    ).toEqual(["a form by the action it carries"]);
    expect(
      missingExamples(made, ["EXAMPLE_CHOICE_ONE", "EXAMPLE_PROPOSE_PAYMENT"])
    ).toEqual([]);
  });

  it.each(["IDENTITY_MERGE", "IDENTITY_MERGE_STEP"] as const)(
    "encodes the merges file's %s to its bytes and txId",
    (name) => {
      const vector = MERGE_VECTORS[name];
      const { codec } = SIGNED_OPS[name];
      expect(toHex(encodeCe(codec.body, vector.body as never))).toBe(
        vector.ceBody
      );
      const message = { header: txHeader(vector.header), body: vector.body };
      expect(
        typedDataDigest(
          vector.domainSeparator,
          hashStruct(primaryStruct(codec), message)
        )
      ).toBe(vector.txId);
    }
  );
});

const IDENTITY: Hex = `0x${"7e".repeat(32)}`;
const OTHER_IDENTITY: Hex = `0x${"7f".repeat(32)}`;
const GRANT: Hex = `0x${"9a".repeat(32)}`;
const SESSION_KEY: Hex = `0x${"4b".repeat(32)}`;
const COLLECTION: Hex = "0x3333333333333333333333333333333333333333";
/** A made-up CIDv1 (raw, sha2-256) as the chain carries it: 36 bytes. */
const CID: Hex = `0x01551220${"6d".repeat(32)}`;
const OTHER_CID: Hex = `0x01551220${"6e".repeat(32)}`;

/** What a screen asks for `opType`: for the identity, unless `over` says. */
const opAsk = (
  opType: SignedOpName,
  body: Record<string, unknown>,
  over: Partial<DraftAsk> = {}
): DraftAsk => ({
  opType,
  opVersion: SIGNED_OPS[opType].codec.opVersion,
  principal: IDENTITY,
  keyType: 1,
  signer: SIGNER,
  nonceLane: 0,
  body,
  ...over,
});

const record = {
  scope: 2,
  holder: word(SIGNER),
  collection: COLLECTION,
  delegate: TO,
  useCase: 2,
  allTokens: 1,
  tokenId: ZERO32,
};

/**
 * One ask for each operation the page signs beyond Send and Claim, as
 * made-up data; "the asks cover every operation" keeps it whole.
 */
const ASKS: readonly DraftAsk[] = [
  opAsk(
    "IDENTITY_CREATE",
    { handle: "brightmoss", profileDocCid: CID },
    { principal: null }
  ),
  opAsk("PROFILE_REPLACE", { expectedVersion: 3, docCid: OTHER_CID }),
  opAsk("HANDLE_CLAIM", {
    handle: "quietharbor",
    expectedCurrent: "brightmoss",
  }),
  opAsk("RATING_SET", {
    matter: 1,
    targetKind: 1,
    target: OTHER_IDENTITY,
    category: `0x${"c1".repeat(32)}`,
    categoryName: "Art",
    value: "500",
    priorVersion: "0",
  }),
  opAsk("IDENTITY_JOIN", { wallet: TO }),
  opAsk("DELEGATION_SET", {
    collection: COLLECTION,
    delegate: TO,
    useCase: 2,
    allTokens: 1,
    tokenId: ZERO32,
    expiry: "1767225600000",
  }),
  opAsk("PTDH_GRANT", {
    scope: {
      flags: 4,
      categories: [`0x${"c1".repeat(32)}`, `0x${"c2".repeat(32)}`],
      repWaves: [],
      waves: [],
      decisions: [],
    },
    endDay: 20_450,
    grantees: [
      { kind: 1, id: OTHER_IDENTITY },
      { kind: 2, id: word(TO) },
    ],
    amounts: ["1000", "250"],
  }),
  opAsk("PTDH_REVOKE", { grantIds: [GRANT, `0x${"9b".repeat(32)}`] }),
  opAsk("NONCE_SKIP", { keyId: SESSION_KEY, lane: 4, newNext: "100" }),
  opAsk("HANDLE_RELEASE", { expectedCurrent: "brightmoss" }),
  opAsk("PTDH_END_SET", { grantId: GRANT, endDay: 20_450 }),
  opAsk("PTDH_RATE", {
    matter: 1,
    targetKind: 1,
    target: OTHER_IDENTITY,
    category: `0x${"c1".repeat(32)}`,
    categoryName: "Art",
    value: "-3",
    priorVersion: "2",
    grantId: GRANT,
  }),
  opAsk("PROFILE_STATEMENT_SET", {
    slot: 2,
    expectedVersion: 1,
    type: 3,
    contentHash: `0x${"5c".repeat(32)}`,
  }),
  opAsk("PROFILE_STATEMENT_REMOVE", { slot: 2, expectedVersion: 2 }),
  opAsk("IDENTITY_EXIT", { from: IDENTITY }, { principal: null }),
  opAsk(
    "DELEGATION_MANAGER_SET",
    { ...record, expiry: "1767225600000" },
    { principal: null }
  ),
  opAsk("DELEGATION_REVOKE", record),
  opAsk("DELEGATION_MANAGER_REVOKE", record, { principal: null }),
  opAsk("DELEGATION_RENOUNCE", record, { principal: null }),
  opAsk("IDENTITY_MERGE", { from: OTHER_IDENTITY, keepHandle: 1, maxUnits: 8 }),
  opAsk("IDENTITY_MERGE_STEP", { into: IDENTITY, maxUnits: 4 }),
  opAsk("IDENTITY_REMOVE", { wallet: TO }),
  ...FAMILY_FIXTURES.asks.map((ask) => opAsk(ask.op, ask.body, ask.over)),
];

describe("an operation the chain opens at a later rule version", () => {
  // The made-up family's EXAMPLE_PAYMENT, opening at rule version 18.
  const OPENS = 18;
  const family: OpFamily = {
    ...EXAMPLE_FAMILY,
    ops: {
      ...EXAMPLE_FAMILY.ops,
      EXAMPLE_PAYMENT: {
        ...EXAMPLE_FAMILY.ops.EXAMPLE_PAYMENT,
        fromRule: OPENS,
      },
    },
  };
  const ask: DraftAsk = {
    opType: "EXAMPLE_PAYMENT" as SignedOpName,
    opVersion: 1,
    principal: null,
    keyType: 1,
    signer: SIGNER,
    nonceLane: 3,
    body: { amount: "5", to: { id: word(TO) } },
  };
  const listed = CHAIN_OPS.filter((op) => op.listed);
  /** Its draft check at rule version `rule`, against `rows` as GET /v1/ops. */
  const problemsAt = (rule: number, rows: readonly unknown[]): string[] =>
    withExampleFamily((loaded) => {
      const signed = loaded.SIGNED_OPS["EXAMPLE_PAYMENT"] as Signed;
      expect(signed.fromRule).toBe(OPENS);
      const draft = nodeDraft(ask, {
        header: { ruleVersion: rule },
        signed,
        types: loaded.pinnedTypes("ExamplePayment"),
      });
      return loaded.draftProblems(draft, ask, {
        ...ctx,
        ruleVersion: rule,
        schemas: opSchemasOf(rows),
      });
    }, family);

  it("is refused before it opens, whether or not the chain lists it", () => {
    expect(problemsAt(LIST_RULE, listed)).toEqual([NOT_YET_PROBLEM]);
    expect(problemsAt(LIST_RULE, [...listed, EXAMPLE_PAYMENT_ROW])).toEqual([
      NOT_YET_PROBLEM,
    ]);
    expect(problemsAt(OPENS - 1, [...listed, EXAMPLE_PAYMENT_ROW])).toEqual([
      NOT_YET_PROBLEM,
    ]);
  });

  it("is refused at Sign before the node is asked for a draft, until it opens", async () => {
    /** What draftChecked asks of the node at `rule`, and what it comes to. */
    const atSign = async (rule: number) => {
      const asked: ChainDraftRequest[] = [];
      const outcome: unknown = await withExampleFamily((loaded) => {
        const draft = nodeDraft(ask, {
          header: { ruleVersion: rule },
          signed: loaded.SIGNED_OPS["EXAMPLE_PAYMENT"] as Signed,
          types: loaded.pinnedTypes("ExamplePayment"),
        });
        const chain = {
          ...ctx,
          ruleVersion: rule,
          schemas: opSchemasOf([...listed, EXAMPLE_PAYMENT_ROW]),
        };
        return loaded
          .draftChecked(ask, chain, undefined, async (request) => {
            asked.push(request);
            return draft;
          })
          .then(
            () => null,
            (error: unknown) => error
          );
      }, family);
      return { asked, outcome };
    };
    const early = await atSign(OPENS - 1);
    expect(early.asked).toHaveLength(0);
    expect(early.outcome).toMatchObject({
      reason: "draft_mismatch",
      resultName: "NOT_YET",
      message:
        "The 6529 Network doesn't take this kind of change yet. Nothing was signed.",
      values: { detail: NOT_YET_PROBLEM },
    });
    const open = await atSign(OPENS);
    expect(open.asked).toHaveLength(1);
    expect(open.outcome).toBeNull();
  });

  it("passes from the rule version it opens at, where the chain lists it", () => {
    expect(problemsAt(OPENS, [...listed, EXAMPLE_PAYMENT_ROW])).toEqual([]);
    expect(problemsAt(OPENS + 1, [...listed, EXAMPLE_PAYMENT_ROW])).toEqual([]);
    expect(problemsAt(OPENS, listed)).toEqual([
      "the chain doesn't take this kind of change",
    ]);
  });
});

/**
 * The chain an ask is checked against: ctx, or for an operation the chain
 * opens at a later rule version (`fromRule`), that rule version, with its
 * row from schema.rs (`opensAt`) listed where it opens after 16.
 */
function chainFor(ask: DraftAsk): DraftCheckContext {
  const { codec, fromRule } = SIGNED_OPS[ask.opType];
  if (fromRule === undefined || fromRule <= ctx.ruleVersion) {
    return ctx;
  }
  const opens = (r: ChainRow) =>
    r.name === codec.name &&
    r.opVersion === codec.opVersion &&
    r.opensAt?.ruleVersion === fromRule;
  return {
    ...ctx,
    ruleVersion: fromRule,
    schemas: opSchemasOf(CHAIN_OPS.filter((r) => r.listed || opens(r))),
  };
}

describe("a draft of another operation", () => {
  it.each(ASKS.map((ask) => [ask.opType, ask] as const))(
    "%s passes, with the page's own txId and bytes",
    (_name, ask) => {
      const { fromRule } = SIGNED_OPS[ask.opType];
      if (fromRule !== undefined && fromRule > LIST_RULE) {
        // Not open at rule version 16: refused there, before the list is read.
        const early = nodeDraft(ask, { header: { ruleVersion: LIST_RULE } });
        expect(
          draftProblems(early, ask, { ...ctx, ruleVersion: LIST_RULE })
        ).toEqual([NOT_YET_PROBLEM]);
      }
      const chain = chainFor(ask);
      const draft = nodeDraft(ask, {
        header: { ruleVersion: chain.ruleVersion },
      });
      expect(draftProblems(draft, ask, chain)).toEqual([]);
      const checked = checkedDraft(draft, ask, chain);
      expect(checked.txId).toBe(draft.txId);
      expect(checked.draft.unsigned).toBe(draft.unsigned);
      expect(checked.typedData.message["header"]).toMatchObject({
        principal: ask.principal ?? ZERO32,
      });
    }
  );

  it("the asks cover every operation the page signs, with Send's and Claim's", () => {
    expect(
      new Set([
        ...ASKS.map((ask) => ask.opType),
        "BALANCE_TRANSFER",
        "PENDING_CLAIM",
      ])
    ).toEqual(new Set(Object.keys(SIGNED_OPS)));
  });

  it("writes a left-out optional field as its zero in the page's own copy", () => {
    const ask = ASKS.find((a) => a.opType === "IDENTITY_CREATE") as DraftAsk;
    expect(ask.body).not.toHaveProperty("legacyId");
    const checked = checkedDraft(nodeDraft(ask), ask, ctx);
    expect(checked.typedData.message["body"]).toMatchObject({
      legacyId: `0x${"0".repeat(32)}`,
    });
  });

  it("takes a rating at either end of the chain's int64", () => {
    const ask = ASKS.find((a) => a.opType === "PTDH_RATE") as DraftAsk;
    for (const value of [(1n << 63n) - 1n, -(1n << 63n)].map(String)) {
      const end = { ...ask, body: { ...ask.body, value } };
      expect([value, draftProblems(nodeDraft(end), end, ctx)]).toEqual([
        value,
        [],
      ]);
    }
  });

  it("keeps a rating's sign", () => {
    const ask = ASKS.find((a) => a.opType === "PTDH_RATE") as DraftAsk;
    const checked = checkedDraft(nodeDraft(ask), ask, ctx);
    expect(checked.typedData.message["body"]).toMatchObject({ value: "-3" });
  });

  it("refuses a rating the chain's int64 can't hold, even when the node writes it too", () => {
    const ask = ASKS.find((a) => a.opType === "PTDH_RATE") as DraftAsk;
    for (const value of [1n << 63n, -(1n << 63n) - 1n].map(String)) {
      const big = { ...ask, body: { ...ask.body, value } };
      const draft = nodeDraft(ask, {
        typedExtra: (typed) => ({
          ...typed,
          message: {
            ...typed.message,
            body: { ...(typed.message["body"] as object), value },
          },
        }),
      });
      expect(draftProblems(draft, big, ctx)).toContain(
        "one of its details isn't the one you asked for"
      );
    }
  });

  it("refuses a detail other than the one asked", () => {
    const ask = ASKS.find((a) => a.opType === "PTDH_END_SET") as DraftAsk;
    const draft = nodeDraft(ask, { body: { grantId: GRANT, endDay: 20_451 } });
    expect(draftProblems(draft, ask, ctx)).toContain(
      "one of its details isn't the one you asked for"
    );
  });

  it("takes a nonce skip in any lane, and a handle's release or a wallet's removal in the everyday lanes only", () => {
    const skip = ASKS.find((a) => a.opType === "NONCE_SKIP") as DraftAsk;
    for (const lane of [2, 3, 12, 15]) {
      const ask = { ...skip, nonceLane: lane };
      expect(draftProblems(nodeDraft(ask), ask, ctx)).toEqual([]);
    }
    for (const op of ["HANDLE_RELEASE", "IDENTITY_REMOVE"] as const) {
      const asked = ASKS.find((a) => a.opType === op) as DraftAsk;
      for (const lane of [2, 3, 8, 9, 15]) {
        const ask = { ...asked, nonceLane: lane };
        expect([op, lane, draftProblems(nodeDraft(ask), ask, ctx)]).toEqual([
          op,
          lane,
          expect.arrayContaining([
            "it would wait in another line than this kind of change uses",
          ]),
        ]);
      }
    }
  });
});

describe("a draft for another identity than the one asked is refused", () => {
  const release = ASKS.find((a) => a.opType === "HANDLE_RELEASE") as DraftAsk;
  const exit = ASKS.find((a) => a.opType === "IDENTITY_EXIT") as DraftAsk;

  it.each([
    ["the wallet itself", release, ZERO32, "it acts for another identity"],
    [
      "another identity",
      release,
      OTHER_IDENTITY,
      "it acts for another identity",
    ],
    [
      "an identity, for a wallet's own change",
      exit,
      IDENTITY,
      "it acts for an identity, not this wallet",
    ],
  ] as const)("acting for %s", (_name, ask, principal, words) => {
    const draft = nodeDraft(ask, { header: { principal } });
    expect(draftProblems(draft, ask, ctx)).toContain(words);
    expect(() => checkedDraft(draft, ask, ctx)).toThrow(ChainOperationError);
  });

  it("an identity that isn't a 32-byte id", () => {
    const ask = { ...release, principal: "0x7e" as Hex };
    expect(draftProblems(nodeDraft(release), ask, ctx)).toContain(
      "it acts for another identity"
    );
  });
});

describe("a draft of a change the chain doesn't list so is refused", () => {
  const endSet = ASKS.find((a) => a.opType === "PTDH_END_SET") as DraftAsk;
  const listedWith = (
    change: (
      row: (typeof CHAIN_OPS)[number]
    ) => (typeof CHAIN_OPS)[number] | null
  ): DraftCheckContext => ({
    ...ctx,
    schemas: opSchemasOf(
      CHAIN_OPS.filter((op) => op.listed).flatMap((row) => {
        const changed = row.name === "PTDH_END_SET" ? change(row) : row;
        return changed === null ? [] : [changed];
      })
    ),
  });

  it.each([
    [
      "not listed",
      (_row: (typeof CHAIN_OPS)[number]): (typeof CHAIN_OPS)[number] | null =>
        null,
      "the chain doesn't take this kind of change",
    ],
    [
      "listed only at another version",
      (row: (typeof CHAIN_OPS)[number]) => ({ ...row, opVersion: 2 }),
      "the chain doesn't take this kind of change",
    ],
    [
      "listed with another field type",
      (row: (typeof CHAIN_OPS)[number]) => ({
        ...row,
        body: [
          { name: "grantId", type: "bytes32" },
          { name: "endDay", type: "uint64" },
        ],
      }),
      "it isn't written the way the chain writes this change",
    ],
    [
      "listed with its fields in another order",
      (row: (typeof CHAIN_OPS)[number]) => ({
        ...row,
        body: [...(row.body ?? [])].reverse(),
      }),
      "it isn't written the way the chain writes this change",
    ],
    [
      "listed under another primary type",
      (row: (typeof CHAIN_OPS)[number]) => ({ ...row, primaryType: "PtdhEnd" }),
      "it isn't written the way the chain writes this change",
    ],
  ] as const)("%s", (_name, change, words) => {
    const c = listedWith(change);
    const draft = nodeDraft(endSet);
    expect(draftProblems(draft, endSet, c)).toContain(words);
    expect(() => checkedDraft(draft, endSet, c)).toThrow(ChainOperationError);
  });

  it("a transfer, when the chain lists nothing", () => {
    const ask = sendAsk();
    expect(
      draftProblems(nodeDraft(ask), ask, { ...ctx, schemas: [] })
    ).toContain("the chain doesn't take this kind of change");
  });
});

/** What `run` threw, else undefined. */
function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("nothing of the node's stands in for what the page can't build", () => {
  const release = ASKS.find((a) => a.opType === "HANDLE_RELEASE") as DraftAsk;

  it("refuses when the page can't encode the bytes itself, never sending the node's", () => {
    const draft = nodeDraft(release);
    const realEncode = envelope.encodeUnsignedTx;
    // The check encodes twice: in draftProblems, then for the copy it keeps.
    jest
      .spyOn(envelope, "encodeUnsignedTx")
      .mockImplementationOnce(realEncode)
      .mockImplementationOnce(() => {
        throw new Error("no bytes");
      });
    const thrown = thrownBy(() => checkedDraft(draft, release, ctx));
    expect(thrown).toBeInstanceOf(ChainOperationError);
    expect((thrown as ChainOperationError).values).toMatchObject({
      detail: "what would be sent isn't what you would approve",
    });
  });

  it("refuses when the page has no pinned types for its copy", () => {
    const draft = nodeDraft(release);
    // The check reads the pinned types in draftProblems first, as many times
    // as it does there; the read after those is for the copy it keeps.
    const realPinned = typedDataTypes.pinnedTypes;
    const spy = jest.spyOn(typedDataTypes, "pinnedTypes");
    expect(draftProblems(draft, release, ctx)).toEqual([]);
    const reads = spy.mock.calls.length;
    expect(reads).toBeGreaterThan(0);
    spy.mockClear();
    spy.mockImplementation((primary) =>
      spy.mock.calls.length <= reads ? realPinned(primary) : null
    );
    const thrown = thrownBy(() => checkedDraft(draft, release, ctx));
    expect(spy).toHaveBeenCalledTimes(reads + 1);
    expect(thrown).toBeInstanceOf(ChainOperationError);
    expect((thrown as ChainOperationError).values).toMatchObject({
      detail: "it isn't a draft",
    });
  });

  // A chain operation the page doesn't sign, whichever is first now: a
  // named one would go stale when its group's screens come to sign it.
  const unsigned = CHAIN_OPS.map((op) => op.name).find(
    (name) => !Object.hasOwn(SIGNED_OPS, name)
  );

  it("has a chain operation the page doesn't sign to refuse", () => {
    expect(unsigned).toBeDefined();
  });

  it.each([unsigned ?? "", "toString", "__proto__"])(
    "refuses a change it doesn't sign (%s) in words",
    (opType) => {
      const ask = { ...release, opType } as unknown as DraftAsk;
      const draft = nodeDraft(release);
      expect(draftProblems(draft, ask, ctx)).toEqual([
        "this page doesn't sign that kind of change",
      ]);
      expect(thrownBy(() => checkedDraft(draft, ask, ctx))).toBeInstanceOf(
        ChainOperationError
      );
    }
  );
});

describe("a wallet signs only a draft the check returned", () => {
  const release = ASKS.find((a) => a.opType === "HANDLE_RELEASE") as DraftAsk;

  beforeEach(() => {
    mockSigned.length = 0;
  });

  it("refuses a checked draft's copy before the wallet opens", async () => {
    const checked = checkedDraft(nodeDraft(release), release, ctx);
    const submit = jest.spyOn(chainGateway, "submit");
    const copy: CheckedDraft = {
      draft: checked.draft,
      typedData: checked.typedData,
      txId: checked.txId,
    };
    await expect(
      signAndSubmit({} as Config, SIGNER, copy, () => undefined)
    ).rejects.toThrow(ChainOperationError);
    expect(mockSigned).toEqual([]);
    expect(submit).not.toHaveBeenCalled();
  });

  it("signs the draft the check returned", async () => {
    const checked = checkedDraft(nodeDraft(release), release, ctx);
    jest.spyOn(chainGateway, "submit").mockResolvedValue({} as never);
    await expect(
      signAndSubmit({} as Config, SIGNER, checked, () => undefined)
    ).resolves.toBe(checked.txId);
    expect(mockSigned).toEqual([checked.draft]);
  });
});
