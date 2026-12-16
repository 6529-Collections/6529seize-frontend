/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { DRAFT_VALID_MS } from "@/lib/chain-identity/delegationTerm";
import {
  CHANNEL_LIFETIMES_AT_OPENING,
  channelClaimRefusal,
  channelCloseRefusal,
  channelLimitsOf,
  channelOpenRefusal,
  MAX_GRANT_AHEAD_MS,
  modelRegisterRefusal,
  modelWithdrawRefusal,
  newKeysOf,
  providerRegisterRefusal,
  providerUpdateRefusal,
  servingGrantRefusal,
} from "@/lib/chain-ai/guards";
import type {
  ChannelClaimBody,
  ChannelCloseCoopBody,
  ChannelOpenBody,
  ModelRegisterBody,
  ProviderUpdateBody,
  ServingGrantOwnBody,
} from "@/lib/chain-ai/ops";
import type {
  ChannelFacts,
  ChannelRules,
  KeyOwnerFacts,
  ModelFacts,
  ProviderFacts,
  Read,
} from "@/lib/chain-ai/reads";

import { AI_VECTORS, CHANNEL_1 } from "./fixtures/aiOpVectors";

const PROVIDER: Hex = "0xcd2a3d9f938e13cd947ec05abc7fe734df8dd826";
const OTHER: Hex = "0x2b5ad5c4795c026514f8317c7a215e218dccd6cf";
const PAYER: Hex = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
const NOW = 1_799_419_350_000;
const [KEPT, ADDED] = AI_VECTORS.SERVING_GRANT_POST.body.keys;
const KEY_A = KEPT as Hex;
const KEY_B = ADDED as Hex;

const update = AI_VECTORS.PROVIDER_UPDATE.body as ProviderUpdateBody;

const provider = (over: Partial<ProviderFacts> = {}): ProviderFacts => ({
  wallet: PROVIDER,
  version: update.expectedVersion,
  status: "paused",
  offers: update.offers,
  classes: update.classes,
  docCid: update.docCid,
  docHash: update.docHash,
  contact: update.contact,
  grantVersion: 1n,
  nextKeyIndex: 1,
  registeredAt: 1,
  keys: [{ index: 0, publicKey: KEY_A, activeFrom: 1, retiredAt: 0 }],
  retired: [],
  ...over,
});

const model = (over: Partial<ModelFacts> = {}): ModelFacts => ({
  modelId: AI_VECTORS.MODEL_WITHDRAW.body.modelId,
  number: 1,
  status: "listed",
  registrant: "0x6813eb9362372eef6200f3b1dbc3f819671cba69",
  kind: 1,
  license: "Apache-2.0",
  totalBytes: 1n,
  baseModelId: `0x${"00".repeat(32)}`,
  registeredAt: 1,
  withdrawnAt: 0,
  ...over,
});

const channel = (over: Partial<ChannelFacts> = {}): ChannelFacts => ({
  channelId: CHANNEL_1,
  payer: PAYER,
  provider: PROVIDER,
  deposited: 5_000_000_000_000_000_000n,
  paid: 1_500_000_000_000_000_000n,
  keyType: 2,
  key: AI_VECTORS.CHANNEL_OPEN.body.key,
  openedAt: 1,
  expiresAt: NOW + 1_000_000,
  settleAt: NOW + 2_000_000,
  ...over,
});

const refused = (name: string, field: string | null = null) => ({
  name,
  field,
});

describe("PROVIDER_REGISTER", () => {
  it("refuses a wallet that is already a provider, and only that", () => {
    expect(providerRegisterRefusal(provider())).toEqual(
      refused("ALREADY_EXISTS")
    );
    expect(providerRegisterRefusal(null)).toBeNull();
    expect(providerRegisterRefusal("unknown")).toBeNull();
  });
});

describe("PROVIDER_UPDATE", () => {
  it("takes a change the chain would take", () => {
    expect(providerUpdateRefusal(update, provider())).toBeNull();
    expect(
      providerUpdateRefusal(
        { ...update, pause: 0, offers: 1, classes: 1 },
        provider()
      )
    ).toBeNull();
  });

  it("refuses in the chain's order: none, version, pause, nothing changes", () => {
    expect(providerUpdateRefusal(update, null)).toEqual(refused("NOT_FOUND"));
    expect(providerUpdateRefusal(update, provider({ version: 3 }))).toEqual(
      refused("STALE_VERSION", "expectedVersion")
    );
    expect(
      providerUpdateRefusal(update, provider({ status: "active" }))
    ).toEqual(refused("STATUS", "pause"));
    expect(
      providerUpdateRefusal(
        { ...update, pause: 1 },
        provider({ status: "paused" })
      )
    ).toEqual(refused("STATUS", "pause"));
    expect(providerUpdateRefusal({ ...update, pause: 0 }, provider())).toEqual(
      refused("NO_CHANGE")
    );
  });

  it("counts a contact's order and case as the chain does", () => {
    const upper = update.contact.map(
      (c) => c.toUpperCase().replace("0X", "0x") as Hex
    );
    expect(
      providerUpdateRefusal({ ...update, pause: 0, contact: upper }, provider())
    ).toEqual(refused("NO_CHANGE"));
    const swapped = [...update.contact].reverse();
    expect(
      providerUpdateRefusal(
        { ...update, pause: 0, contact: swapped },
        provider()
      )
    ).toBeNull();
  });

  it("refuses nothing on a read that failed", () => {
    expect(providerUpdateRefusal(update, "unknown")).toBeNull();
  });
});

describe("SERVING_GRANT, the own form", () => {
  const PROOF = AI_VECTORS.SERVING_GRANT_POST.body.keyProofs[0] as Hex;
  const grant = (
    over: Partial<ServingGrantOwnBody> = {}
  ): ServingGrantOwnBody => ({
    account: PROVIDER,
    authVersion: 2n,
    keys: [KEY_A, KEY_B],
    keyProofs: [PROOF],
    keyCount: 2,
    postBefore: BigInt(NOW + 3_600_000),
    postBeforeSeconds: BigInt((NOW + 3_600_000) / 1000),
    ...over,
  });
  const reads = (
    over: {
      record?: Read<ProviderFacts>;
      owners?: ReadonlyMap<string, Read<KeyOwnerFacts>>;
      now?: number;
    } = {}
  ) => ({
    record: provider({ status: "active" }),
    owners: new Map<string, Read<KeyOwnerFacts>>([[KEY_B, null]]),
    now: NOW,
    ...over,
  });

  it("needs a proof for each key the provider doesn't list now", () => {
    expect(newKeysOf([KEY_A, KEY_B], provider())).toEqual([KEY_B]);
    expect(servingGrantRefusal(grant(), reads())).toBeNull();
    expect(servingGrantRefusal(grant({ keyProofs: [] }), reads())).toEqual(
      refused("SERVING_KEY", "keyProofs")
    );
  });

  it("refuses a list posted late, or more than 7 days ahead", () => {
    expect(
      servingGrantRefusal(grant({ postBefore: BigInt(NOW) }), reads())
    ).toEqual(refused("EXPIRED_AT_EXECUTION", "postBefore"));
    const far = BigInt(NOW + MAX_GRANT_AHEAD_MS + 1);
    expect(servingGrantRefusal(grant({ postBefore: far }), reads())).toEqual(
      refused("LIMIT", "postBefore")
    );
    const edge = BigInt(NOW + MAX_GRANT_AHEAD_MS);
    expect(
      servingGrantRefusal(grant({ postBefore: edge }), reads())
    ).toBeNull();
  });

  it("refuses a wallet that isn't a provider, and a list version not one more", () => {
    expect(servingGrantRefusal(grant(), reads({ record: null }))).toEqual(
      refused("NOT_FOUND", "account")
    );
    expect(servingGrantRefusal(grant({ authVersion: 3n }), reads())).toEqual(
      refused("STALE_VERSION", "authVersion")
    );
  });

  it("refuses another provider's key", () => {
    const theirs: KeyOwnerFacts = {
      publicKey: KEY_B,
      provider: OTHER,
      keyIndex: 4,
      listed: true,
    };
    expect(
      servingGrantRefusal(
        grant(),
        reads({ owners: new Map([[KEY_B, theirs]]) })
      )
    ).toEqual(refused("SERVING_KEY", "keys"));
    const ours = { ...theirs, provider: PROVIDER, listed: false };
    expect(
      servingGrantRefusal(grant(), reads({ owners: new Map([[KEY_B, ours]]) }))
    ).toBeNull();
  });

  it("refuses more key indexes than a provider ever has", () => {
    expect(
      servingGrantRefusal(
        grant(),
        reads({ record: provider({ nextKeyIndex: 65_535 }) })
      )
    ).toEqual(refused("LIMIT", "keys"));
  });

  it("checks only the time on a read that failed", () => {
    expect(
      servingGrantRefusal(grant(), reads({ record: "unknown" }))
    ).toBeNull();
    expect(
      servingGrantRefusal(
        grant({ postBefore: 1n }),
        reads({ record: "unknown" })
      )
    ).toEqual(refused("EXPIRED_AT_EXECUTION", "postBefore"));
  });
});

describe("MODEL_REGISTER", () => {
  const listing = AI_VECTORS.MODEL_REGISTER.body as ModelRegisterBody;
  const derived = { ...listing, baseModelId: model().modelId, relation: 1 };

  it("refuses a listing already listed, and takes one withdrawn again", () => {
    expect(
      modelRegisterRefusal(listing, { entry: model(), base: null })
    ).toEqual(refused("ALREADY_EXISTS"));
    const gone = model({ status: "withdrawn" });
    expect(
      modelRegisterRefusal(listing, { entry: gone, base: null })
    ).toBeNull();
    expect(
      modelRegisterRefusal(listing, { entry: null, base: null })
    ).toBeNull();
  });

  it("refuses a base model with no entry, or one withdrawn", () => {
    expect(modelRegisterRefusal(derived, { entry: null, base: null })).toEqual(
      refused("NOT_FOUND", "baseModelId")
    );
    expect(
      modelRegisterRefusal(derived, {
        entry: null,
        base: model({ status: "withdrawn" }),
      })
    ).toEqual(refused("TARGET_INACTIVE", "baseModelId"));
    expect(
      modelRegisterRefusal(derived, { entry: null, base: model() })
    ).toBeNull();
    expect(
      modelRegisterRefusal(derived, { entry: "unknown", base: "unknown" })
    ).toBeNull();
  });
});

describe("MODEL_WITHDRAW", () => {
  const body = AI_VECTORS.MODEL_WITHDRAW.body;
  const signer = "0x6813EB9362372EEF6200F3B1DBC3F819671CBA69";

  it("takes the wallet that listed it last, while it is listed", () => {
    expect(modelWithdrawRefusal(body, { entry: model(), signer })).toBeNull();
  });

  it("refuses in the chain's order: none, not the registrant, withdrawn", () => {
    expect(modelWithdrawRefusal(body, { entry: null, signer })).toEqual(
      refused("NOT_FOUND", "modelId")
    );
    expect(
      modelWithdrawRefusal(body, { entry: model(), signer: OTHER })
    ).toEqual(refused("NOT_AUTHORIZED_FOR_OBJECT", "modelId"));
    expect(
      modelWithdrawRefusal(body, {
        entry: model({ status: "withdrawn" }),
        signer,
      })
    ).toEqual(refused("TARGET_INACTIVE", "modelId"));
    expect(
      modelWithdrawRefusal(body, { entry: "unknown", signer: OTHER })
    ).toBeNull();
  });
});

describe("CHANNEL_OPEN", () => {
  const open = (over: Partial<ChannelOpenBody> = {}): ChannelOpenBody => ({
    ...(AI_VECTORS.CHANNEL_OPEN.body as ChannelOpenBody),
    expiresAt: BigInt(NOW + 30 * 86_400_000),
    ...over,
  });
  const FEE = 100_000_000_000_000_000n;
  const HOUR = 3_600_000;
  /** Rule version 15's channel rules, as GET /v1/channel-rules gives them. */
  const RULES: ChannelRules = {
    minDeposit: 100_000_000_000_000_000n,
    maxDeposit: 10_000_000_000_000_000_000n,
    minLifetimeMs: HOUR,
    maxLifetimeMs: 90 * 86_400_000,
    graceMs: 86_400_000,
  };
  const reads = (
    over: Partial<Parameters<typeof channelOpenRefusal>[1]> = {}
  ): Parameters<typeof channelOpenRefusal>[1] => ({
    signer: PAYER,
    provider: provider({ status: "active" }),
    keyOwner: null,
    balance: 5_000_000_000_000_000_000n + FEE,
    feeMost: FEE,
    now: NOW,
    rules: RULES,
    ...over,
  });
  const BAD_EXPIRY = refused("BAD_EXPIRY", "expiresAt");
  /**
   * The earliest end date that still holds the shortest lifetime when the
   * opening block comes, at most a draft's window after now.
   */
  const soonest = (minMs: number) => NOW + minMs + DRAFT_VALID_MS;

  it("takes a channel to a provider that answers AI requests", () => {
    expect(channelOpenRefusal(open(), reads())).toBeNull();
  });

  it("refuses a channel to the paying wallet itself, before its terms", () => {
    const own = reads({ signer: PROVIDER.toUpperCase().replace("0X", "0x") });
    expect(channelOpenRefusal(open(), own)).toEqual(
      refused("FIELD_RULE", "provider")
    );
    const late = open({ expiresAt: BigInt(NOW + HOUR), amount: 1n });
    expect(channelOpenRefusal(late, own)).toEqual(
      refused("FIELD_RULE", "provider")
    );
    expect(channelOpenRefusal(late, reads())).toEqual(
      refused("FIELD_BOUND", "amount")
    );
  });

  it("checks against the channel rules read, or rule version 15's lifetimes from a node without it", () => {
    expect(channelLimitsOf(RULES)).toEqual({
      deposits: { min: RULES.minDeposit, max: RULES.maxDeposit },
      lifetimes: { minMs: HOUR, maxMs: 90 * 86_400_000 },
    });
    expect(channelLimitsOf(null)).toEqual({
      deposits: null,
      lifetimes: CHANNEL_LIFETIMES_AT_OPENING,
    });
    expect(channelLimitsOf("unknown")).toEqual({
      deposits: null,
      lifetimes: null,
    });
  });

  it("refuses an amount outside the deposits the chain gives, and leaves it to the chain without them", () => {
    const rich = { balance: 20_000_000_000_000_000_000n };
    for (const amount of [RULES.minDeposit - 1n, RULES.maxDeposit + 1n]) {
      expect(channelOpenRefusal(open({ amount }), reads(rich))).toEqual(
        refused("FIELD_BOUND", "amount")
      );
      expect(
        channelOpenRefusal(open({ amount }), reads({ ...rich, rules: null }))
      ).toBeNull();
      expect(
        channelOpenRefusal(
          open({ amount }),
          reads({ ...rich, rules: "unknown" })
        )
      ).toBeNull();
    }
    for (const amount of [RULES.minDeposit, RULES.maxDeposit]) {
      expect(channelOpenRefusal(open({ amount }), reads(rich))).toBeNull();
    }
  });

  it("refuses an end date the opening block could find outside the lifetimes", () => {
    // The lifetimes count from the opening block's time, which comes after
    // the send: an end date exactly the shortest lifetime from now is
    // refused there.
    const exact = open({ expiresAt: BigInt(NOW + HOUR) });
    expect(channelOpenRefusal(exact, reads())).toEqual(BAD_EXPIRY);
    const at = (ms: number) => open({ expiresAt: BigInt(ms) });
    expect(channelOpenRefusal(at(soonest(HOUR) - 1), reads())).toEqual(
      BAD_EXPIRY
    );
    expect(channelOpenRefusal(at(soonest(HOUR)), reads())).toBeNull();
    const latest = NOW + 90 * 86_400_000 - 600_000;
    expect(channelOpenRefusal(at(latest), reads())).toBeNull();
    expect(channelOpenRefusal(at(latest + 1), reads())).toEqual(BAD_EXPIRY);
  });

  it("takes the lifetimes the read gives, rule version 15's from a node without it, and none on a failed read", () => {
    const short = { ...RULES, minLifetimeMs: 600_000 };
    const early = open({ expiresAt: BigInt(soonest(600_000)) });
    expect(channelOpenRefusal(early, reads({ rules: short }))).toBeNull();
    expect(channelOpenRefusal(early, reads())).toEqual(BAD_EXPIRY);
    expect(channelOpenRefusal(early, reads({ rules: null }))).toEqual(
      BAD_EXPIRY
    );
    expect(channelOpenRefusal(early, reads({ rules: "unknown" }))).toBeNull();
  });

  it("refuses in the chain's order: none, paused, no AI answers, no keys", () => {
    expect(channelOpenRefusal(open(), reads({ provider: null }))).toEqual(
      refused("NOT_FOUND", "provider")
    );
    expect(channelOpenRefusal(open(), reads({ provider: provider() }))).toEqual(
      refused("TARGET_INACTIVE", "provider")
    );
    const vms = provider({ status: "active", offers: 2 });
    expect(channelOpenRefusal(open(), reads({ provider: vms }))).toEqual(
      refused("OFFER_NOT_MADE", "provider")
    );
    const keyless = provider({ status: "active", keys: [] });
    expect(channelOpenRefusal(open(), reads({ provider: keyless }))).toEqual(
      refused("SERVING_KEY", "provider")
    );
  });

  it("refuses a payment key of the provider's own, either kind", () => {
    const owner: KeyOwnerFacts = {
      publicKey: open().key,
      provider: PROVIDER,
      keyIndex: 3,
      listed: false,
    };
    expect(channelOpenRefusal(open(), reads({ keyOwner: owner }))).toEqual(
      refused("PAY_KEY_OF_PROVIDER", "key")
    );
    const theirs = { ...owner, provider: OTHER };
    expect(channelOpenRefusal(open(), reads({ keyOwner: theirs }))).toBeNull();
    const wallet = open({
      keyType: 1,
      key: `0x${"00".repeat(12)}${PROVIDER.slice(2).toUpperCase()}` as Hex,
    });
    expect(channelOpenRefusal(wallet, reads())).toEqual(
      refused("PAY_KEY_OF_PROVIDER", "key")
    );
  });

  it("refuses an amount the wallet can't cover once the fee limit is set aside", () => {
    const short = 5_000_000_000_000_000_000n + FEE - 1n;
    expect(channelOpenRefusal(open(), reads({ balance: short }))).toEqual(
      refused("INSUFFICIENT_BALANCE", "amount")
    );
    expect(
      channelOpenRefusal(open(), reads({ balance: "unknown" }))
    ).toBeNull();
    expect(
      channelOpenRefusal(open(), reads({ provider: "unknown" }))
    ).toBeNull();
  });
});

describe("CHANNEL_CLAIM", () => {
  const claim = (over: Partial<ChannelClaimBody> = {}): ChannelClaimBody => ({
    ...(AI_VECTORS.CHANNEL_CLAIM.body as ChannelClaimBody),
    cumulative: 2_000_000_000_000_000_000n,
    increase: 500_000_000_000_000_000n,
    seq: 2n,
    issuedAt: BigInt(NOW - 60_000),
    ...over,
  });
  const reads = (
    over: Partial<ChannelFacts> = {},
    signer: string = PROVIDER
  ) => ({
    channel: channel(over),
    signer,
    now: NOW,
  });

  it("takes the provider's claim of more than it has taken", () => {
    expect(channelClaimRefusal(claim(), reads())).toBeNull();
  });

  it("refuses in the chain's order", () => {
    expect(channelClaimRefusal(claim(), { ...reads(), channel: null })).toEqual(
      refused("NOT_FOUND", "channelId")
    );
    expect(channelClaimRefusal(claim(), reads({}, PAYER))).toEqual(
      refused("NOT_AUTHORIZED_FOR_OBJECT", "channelId")
    );
    expect(channelClaimRefusal(claim(), reads({ settleAt: NOW }))).toEqual(
      refused("CHANNEL_STATE", "channelId")
    );
    expect(
      channelClaimRefusal(claim({ issuedAt: BigInt(NOW + 1) }), reads())
    ).toEqual(refused("VOUCHER_EARLY", "issuedAt"));
    expect(
      channelClaimRefusal(
        claim({ cumulative: 5_000_000_000_000_000_001n }),
        reads()
      )
    ).toEqual(refused("OVER_DEPOSIT", "cumulative"));
    expect(
      channelClaimRefusal(
        claim({ cumulative: 1_500_000_000_000_000_000n }),
        reads()
      )
    ).toEqual(refused("NO_CHANGE"));
  });

  it("refuses nothing on a read that failed", () => {
    expect(
      channelClaimRefusal(claim(), {
        channel: "unknown",
        signer: PAYER,
        now: NOW,
      })
    ).toBeNull();
  });
});

describe("CHANNEL_CLOSE_COOP", () => {
  const byProvider = AI_VECTORS.CHANNEL_CLOSE_COOP_BY_PROVIDER
    .body as ChannelCloseCoopBody;
  const close = (
    over: Partial<ChannelCloseCoopBody> = {}
  ): ChannelCloseCoopBody => ({
    ...byProvider,
    validUntil: BigInt(NOW + 600_000),
    ...over,
  });
  const reads = (
    over: Partial<ChannelFacts> = {},
    signer: string = PROVIDER
  ) => ({
    channel: channel(over),
    signer,
    now: NOW,
  });

  it("takes either side sending it with only its own signature left empty", () => {
    expect(channelCloseRefusal(close(), reads())).toBeNull();
    const byPayer = close({ payerSig: "0x", providerSig: byProvider.payerSig });
    expect(channelCloseRefusal(byPayer, reads({}, PAYER))).toBeNull();
  });

  it("refuses in the chain's order", () => {
    expect(channelCloseRefusal(close(), { ...reads(), channel: null })).toEqual(
      refused("NOT_FOUND", "channelId")
    );
    expect(channelCloseRefusal(close(), reads({}, OTHER))).toEqual(
      refused("NOT_AUTHORIZED_FOR_OBJECT", "channelId")
    );
    expect(channelCloseRefusal(close(), reads({ settleAt: NOW }))).toEqual(
      refused("CHANNEL_STATE", "channelId")
    );
    expect(
      channelCloseRefusal(close({ validUntil: BigInt(NOW) }), reads())
    ).toEqual(refused("EXPIRED_AT_EXECUTION", "validUntil"));
    expect(
      channelCloseRefusal(
        close({ finalPaid: 1_000_000_000_000_000_000n }),
        reads()
      )
    ).toEqual(refused("OVER_DEPOSIT", "finalPaid"));
    expect(
      channelCloseRefusal(
        close({ finalPaid: 5_000_000_000_000_000_001n }),
        reads()
      )
    ).toEqual(refused("OVER_DEPOSIT", "finalPaid"));
  });

  it("refuses an empty signature of the side that isn't sending it", () => {
    expect(channelCloseRefusal(close(), reads({}, PAYER))).toEqual(
      refused("BAD_VOUCHER_SIG", "providerSig")
    );
    const noPayerSig = close({ payerSig: "0x" });
    expect(channelCloseRefusal(noPayerSig, reads())).toEqual(
      refused("BAD_VOUCHER_SIG", "payerSig")
    );
  });
});
