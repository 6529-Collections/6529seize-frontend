/**
 * @jest-environment node
 */
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  addressOfWord,
  readChannel,
  readChannelRules,
  readKeyOwner,
  readModel,
  readProvider,
  wordOfAddress,
} from "@/lib/chain-ai/reads";

import { AI_VECTORS, CHANNEL_1 } from "./fixtures/aiOpVectors";

jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGatewayGet: jest.fn(),
  chainGateway: { getState: jest.fn() },
}));

const get = jest.mocked(chainGatewayGet);
const getState = jest.mocked(chainGateway.getState);

const PROVIDER = "0xcd2a3d9f938e13cd947ec05abc7fe734df8dd826";
const PAYER = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
const KEY = AI_VECTORS.SERVING_GRANT_POST.body.keys[0];

/** GET /v1/providers/{address} as the chain's API answers it. */
const providerJson = (over: Record<string, unknown> = {}) => ({
  provider: "0xCD2A3D9F938E13CD947EC05ABC7FE734DF8DD826",
  providerId: wordOfAddress(PROVIDER),
  version: 3,
  status: "active",
  offers: 3,
  classes: 1,
  docCid: AI_VECTORS.PROVIDER_REGISTER.body.docCid,
  docHash: AI_VECTORS.PROVIDER_REGISTER.body.docHash,
  contact: AI_VECTORS.PROVIDER_UPDATE.body.contact,
  grantVersion: "1",
  registeredAt: 1_797_330_330_000,
  nextKeyIndex: 2,
  keys: [
    { index: 0, publicKey: KEY, activeFrom: 1_797_338_000_000, retiredAt: 0 },
  ],
  retired: [
    {
      index: 1,
      publicKey: AI_VECTORS.SERVING_GRANT_POST.body.keys[1],
      activeFrom: 1_797_338_000_000,
      retiredAt: 1_797_341_600_000,
    },
  ],
  ...over,
});

const modelJson = (over: Record<string, unknown> = {}) => ({
  modelId: AI_VECTORS.MODEL_WITHDRAW.body.modelId,
  number: 1,
  status: "listed",
  registrant: "0x6813eb9362372eef6200f3b1dbc3f819671cba69",
  ...AI_VECTORS.MODEL_REGISTER.body,
  totalBytes: "2497281344",
  license: "Apache-2.0",
  registeredAt: 1_799_414_000_000,
  withdrawnAt: 0,
  ...over,
});

/** GET /v1/state/{0x1204 || channelId} at the head. */
const channelRecord = (over: Record<string, unknown> = {}) => ({
  key: `0x1204${CHANNEL_1.slice(2)}`,
  value: "0x01",
  valueFields: {
    payer: wordOfAddress(PAYER),
    provider: wordOfAddress(PROVIDER),
    assetId: `0x${"00".repeat(32)}`,
    deposited: "5000000000000000000",
    paid: "0",
    keyType: 2,
    key: AI_VECTORS.CHANNEL_OPEN.body.key,
    openedAt: "1799418030000",
    expiresAt: "1802010330000",
    settleAt: "1802096730000",
    ...over,
  },
});

beforeEach(() => {
  get.mockReset();
  getState.mockReset();
});

describe("6529 AI's reads", () => {
  it("turns an address into its word and back", () => {
    expect(wordOfAddress(PROVIDER.toUpperCase().replace("0X", "0x"))).toBe(
      `0x000000000000000000000000${PROVIDER.slice(2)}`
    );
    expect(addressOfWord(wordOfAddress(PROVIDER))).toBe(PROVIDER);
    expect(addressOfWord(CHANNEL_1)).toBeNull();
  });

  it("reads a wallet's provider record at the head", async () => {
    get.mockResolvedValue(providerJson());
    const read = await readProvider(PROVIDER.toUpperCase().replace("0X", "0x"));
    expect(get).toHaveBeenCalledWith(`/v1/providers/${PROVIDER}`, {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
    expect(read).toEqual({
      wallet: PROVIDER,
      version: 3,
      status: "active",
      offers: 3,
      classes: 1,
      docCid: AI_VECTORS.PROVIDER_REGISTER.body.docCid,
      docHash: AI_VECTORS.PROVIDER_REGISTER.body.docHash,
      contact: AI_VECTORS.PROVIDER_UPDATE.body.contact,
      grantVersion: 1n,
      nextKeyIndex: 2,
      registeredAt: 1_797_330_330_000,
      keys: [
        {
          index: 0,
          publicKey: KEY,
          activeFrom: 1_797_338_000_000,
          retiredAt: 0,
        },
      ],
      retired: [
        {
          index: 1,
          publicKey: AI_VECTORS.SERVING_GRANT_POST.body.keys[1],
          activeFrom: 1_797_338_000_000,
          retiredAt: 1_797_341_600_000,
        },
      ],
    });
  });

  it("says none for a wallet that isn't a provider, and unknown for a failed read", async () => {
    get.mockResolvedValueOnce(null);
    await expect(readProvider(PROVIDER)).resolves.toBeNull();
    get.mockRejectedValueOnce(new Error("offline"));
    await expect(readProvider(PROVIDER)).resolves.toBe("unknown");
  });

  it.each([
    ["a status it doesn't know", { status: "frozen" }],
    ["a grant version that isn't a number", { grantVersion: "one" }],
    ["a key with no public key", { keys: [{ index: 0, activeFrom: 1 }] }],
    ["a contact that isn't bytes", { contact: ["onion"] }],
  ])(
    "takes a provider record with %s as unknown, not none",
    async (_n, over) => {
      get.mockResolvedValue(providerJson(over));
      await expect(readProvider(PROVIDER)).resolves.toBe("unknown");
    }
  );

  it("reads which provider a serving key serves", async () => {
    get.mockResolvedValue({
      publicKey: KEY,
      provider: PROVIDER,
      keyIndex: 0,
      listed: true,
      activeFrom: 1_797_338_000_000,
      retiredAt: 0,
    });
    await expect(readKeyOwner(KEY)).resolves.toEqual({
      publicKey: KEY,
      provider: PROVIDER,
      keyIndex: 0,
      listed: true,
    });
    expect(get.mock.calls[0]?.[0]).toBe(`/v1/providers/keys/${KEY}`);
    get.mockResolvedValue(null);
    await expect(readKeyOwner(KEY)).resolves.toBeNull();
  });

  it("reads a model entry, its size as a whole number", async () => {
    get.mockResolvedValue(modelJson());
    await expect(
      readModel(AI_VECTORS.MODEL_WITHDRAW.body.modelId)
    ).resolves.toEqual({
      modelId: AI_VECTORS.MODEL_WITHDRAW.body.modelId,
      number: 1,
      status: "listed",
      registrant: "0x6813eb9362372eef6200f3b1dbc3f819671cba69",
      kind: 1,
      license: "Apache-2.0",
      totalBytes: 2_497_281_344n,
      baseModelId: `0x${"00".repeat(32)}`,
      registeredAt: 1_799_414_000_000,
      withdrawnAt: 0,
    });
    get.mockResolvedValue(modelJson({ status: 3 }));
    await expect(
      readModel(AI_VECTORS.MODEL_WITHDRAW.body.modelId)
    ).resolves.toBe("unknown");
  });

  it("reads nothing for text that isn't an address, a key or an ID, and says none", async () => {
    get.mockResolvedValue(modelJson());
    await expect(readProvider("0x1234")).resolves.toBeNull();
    await expect(readProvider(`${PROVIDER}/keys`)).resolves.toBeNull();
    await expect(readKeyOwner(PROVIDER)).resolves.toBeNull();
    await expect(readModel(`../${KEY}`)).resolves.toBeNull();
    await expect(readModel(PROVIDER)).resolves.toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("reads a channel's record by its state key", async () => {
    getState.mockResolvedValue(channelRecord() as never);
    const read = await readChannel(CHANNEL_1);
    expect(getState).toHaveBeenCalledWith(
      `0x1204${CHANNEL_1.slice(2)}`,
      undefined
    );
    expect(read).toEqual({
      channelId: CHANNEL_1,
      payer: PAYER,
      provider: PROVIDER,
      deposited: 5_000_000_000_000_000_000n,
      paid: 0n,
      keyType: 2,
      key: AI_VECTORS.CHANNEL_OPEN.body.key,
      openedAt: 1_799_418_030_000,
      expiresAt: 1_802_010_330_000,
      settleAt: 1_802_096_730_000,
    });
  });

  it("says none for a channel the chain doesn't hold, or an ID that is none", async () => {
    getState.mockResolvedValue({
      key: "0x",
      value: null,
      valueFields: null,
    } as never);
    await expect(readChannel(CHANNEL_1)).resolves.toBeNull();
    await expect(readChannel("0x1234")).resolves.toBeNull();
    expect(getState).toHaveBeenCalledTimes(1);
  });

  it("takes a channel read that failed, or one it can't read, as unknown", async () => {
    getState.mockRejectedValueOnce(new Error("offline"));
    await expect(readChannel(CHANNEL_1)).resolves.toBe("unknown");
    getState.mockResolvedValueOnce(channelRecord({ paid: "-1" }) as never);
    await expect(readChannel(CHANNEL_1)).resolves.toBe("unknown");
    getState.mockResolvedValueOnce(
      channelRecord({ payer: CHANNEL_1 }) as never
    );
    await expect(readChannel(CHANNEL_1)).resolves.toBe("unknown");
  });

  /** GET /v1/channel-rules as the chain's API answers it at rule version 15. */
  const rulesJson = (over: Record<string, unknown> = {}) => ({
    minDeposit: "100000000000000000",
    maxDeposit: "10000000000000000001",
    minLifetimeMs: 3_600_000,
    maxLifetimeMs: 7_776_000_000,
    graceMs: 86_400_000,
    ...over,
  });

  it("reads the paid channels' rules at the head, the deposits as whole numbers", async () => {
    get.mockResolvedValue(rulesJson());
    await expect(readChannelRules()).resolves.toEqual({
      minDeposit: 100_000_000_000_000_000n,
      maxDeposit: 10_000_000_000_000_000_001n,
      minLifetimeMs: 3_600_000,
      maxLifetimeMs: 7_776_000_000,
      graceMs: 86_400_000,
    });
    expect(get).toHaveBeenCalledWith("/v1/channel-rules", {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
  });

  it("says none before the channels' rule version, or from a node without the read", async () => {
    // The chain answers null; a node that doesn't serve it answers 404.
    get.mockResolvedValueOnce(null);
    await expect(readChannelRules()).resolves.toBeNull();
  });

  it.each([
    ["a deposit as a number", { minDeposit: 1 }],
    ["a deposit that isn't whole", { maxDeposit: "1.5" }],
    [
      "the least deposit above the most",
      { minDeposit: "20000000000000000000" },
    ],
    ["a lifetime that isn't a number", { minLifetimeMs: "an hour" }],
    ["the shortest lifetime above the longest", { minLifetimeMs: 8e9 }],
    ["no grace", { graceMs: null }],
  ])("takes channel rules with %s as unknown", async (_n, over) => {
    get.mockResolvedValue(rulesJson(over));
    await expect(readChannelRules()).resolves.toBe("unknown");
  });

  it("takes a channel rules read that failed as unknown", async () => {
    get.mockRejectedValueOnce(new Error("offline"));
    await expect(readChannelRules()).resolves.toBe("unknown");
  });
});
