import type { Hex } from "viem";
import type { Config } from "wagmi";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import { ApiGroupFilterDirection } from "@/generated/models/ApiGroupFilterDirection";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { findChainIdentity } from "@/lib/chain-identity/ratings";
import { objectId, ObjectKind, repCategoryId } from "@/lib/chain/codec/ids";
import { storeDoc } from "@/lib/chain-waves/docs";
import {
  ChainEntryPendingError,
  sendWalletWrite,
} from "@/lib/chain-waves/entryWriters";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { chainGroupIdOf } from "@/lib/chain-waves/groupIds";
import { NO_BOUND } from "@/lib/chain-waves/groupOps";
import {
  groupDocument,
  isGroupUnchanged,
  writeChainGroupCreate,
  writeChainGroupReplace,
} from "@/lib/chain-waves/groupWriters";
import { resolveGroup } from "@/lib/chain-waves/ids";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getIdentityByWallet: jest.fn(),
    getReadiness: jest.fn(async () => ({ ready: true })),
  },
}));
jest.mock("@/lib/chain-identity/ratings", () => ({
  findChainIdentity: jest.fn(),
}));
jest.mock("@/lib/chain-waves/docs", () => ({
  ...jest.requireActual("@/lib/chain-waves/docs"),
  storeDoc: jest.fn(),
}));
jest.mock("@/lib/chain-waves/entryWriters", () => ({
  ...jest.requireActual("@/lib/chain-waves/entryWriters"),
  sendWalletWrite: jest.fn(),
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  ...jest.requireActual("@/lib/chain-waves/gateway"),
  wavesGateway: { getGroupRecord: jest.fn() },
}));
jest.mock("@/lib/chain-waves/ids", () => ({
  ...jest.requireActual("@/lib/chain-waves/ids"),
  resolveGroup: jest.fn(),
}));

const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const ME: Hex = `0x${"11".repeat(32)}`;
const OTHER: Hex = `0x${"22".repeat(32)}`;
const RATER: Hex = `0x${"aa".repeat(32)}`;
const TX: Hex = `0x${"77".repeat(32)}`;
const GROUP_6529IO = "garden-admins-4sQ1h7vXyB3mN8pK2rT5wZ";
const GROUP: Hex = chainGroupIdOf(GROUP_6529IO);
const config = {} as Config;

const payload = (
  over: Partial<ApiCreateGroup["group"]> = {},
  extra: Partial<ApiCreateGroup> = {}
): ApiCreateGroup => ({
  name: "Garden people",
  group: {
    tdh: {
      min: 1000,
      max: null,
      inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
    },
    rep: {
      min: null,
      max: null,
      category: null,
      user_identity: null,
      direction: ApiGroupFilterDirection.Received,
    },
    cic: {
      min: null,
      max: null,
      user_identity: null,
      direction: ApiGroupFilterDirection.Received,
    },
    level: { min: null, max: null },
    owns_nfts: [],
    identity_addresses: null,
    excluded_identity_addresses: null,
    ...over,
  },
  ...extra,
});

/** payload()'s form as the gateway spells a group's current definition. */
const CURRENT_FORM = {
  storedIncludes: 0,
  storedExcludes: 0,
  predicateMode: "ALL_CLAUSES",
  clauses: [
    {
      metric: "tdh",
      category: null,
      rater: null,
      min: "1000",
      max: NO_BOUND.toString(),
    },
  ],
  includes: [],
  excludes: [],
};

const record = (over: Readonly<Record<string, unknown>> = {}) => ({
  groupId: GROUP,
  legacyId: null,
  version: 2,
  controller: ME,
  definition: { storedIncludes: 0, storedExcludes: 0 },
  ...over,
});

/** The operation the writer signs, built through sendWalletWrite's build. */
const signedOperation = () => {
  const build = jest.mocked(sendWalletWrite).mock.calls[0]![0];
  return build({ kind: "wallet", address: WALLET });
};

const refusalOf = async (promise: Promise<unknown>) => {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ChainOperationError);
  return (error as Error).message;
};

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(chainGateway.getIdentityByWallet)
    .mockResolvedValue({ principalId: ME } as never);
  jest.mocked(storeDoc).mockResolvedValue(`0x${"01".repeat(36)}` as Hex);
  jest.mocked(sendWalletWrite).mockResolvedValue({ txId: TX } as never);
  jest.mocked(resolveGroup).mockResolvedValue({ groupId: GROUP } as never);
  jest.mocked(wavesGateway.getGroupRecord).mockResolvedValue(record() as never);
  jest
    .mocked(findChainIdentity)
    .mockResolvedValue({ principalId: RATER } as never);
});

describe("writeChainGroupCreate", () => {
  it("keeps the group's document, then signs GROUP_CREATE, and names the group by its transaction", async () => {
    const receipt = await writeChainGroupCreate(config, WALLET, {
      payload: payload(),
    });
    expect(receipt.groupId).toBe(objectId(TX, 0, ObjectKind.GROUP));
    expect(receipt.txId).toBe(TX);
    expect(jest.mocked(storeDoc).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(sendWalletWrite).mock.invocationCallOrder[0]!
    );
    const { request } = signedOperation();
    expect(request.opType).toBe("GROUP_CREATE");
    expect(request.principal).toBe(ME);
    expect(request.body).toMatchObject({
      controller: null,
      visibility: 1,
      predicateMode: 2,
      clauses: [{ metric: 1, min: "1000" }],
    });
    expect((request.body as { defHash: Hex }).defHash).toMatch(
      /^0x[0-9a-f]{64}$/
    );
    expect(jest.mocked(sendWalletWrite).mock.calls[0]![2].about).toEqual({
      scope: null,
      write: "group",
    });
  });

  it("names the person whose REP counts by their identity on the 6529 Network", async () => {
    await writeChainGroupCreate(config, WALLET, {
      payload: payload({
        tdh: {
          min: null,
          max: null,
          inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
        },
        rep: {
          min: 5,
          max: null,
          category: "Art",
          user_identity: "punk",
          direction: ApiGroupFilterDirection.Received,
        },
      }),
    });
    expect(findChainIdentity).toHaveBeenCalledWith(
      { handle: "punk", wallets: [] },
      undefined
    );
    expect(signedOperation().request.body).toMatchObject({
      clauses: [{ metric: 2, category: repCategoryId("Art"), rater: RATER }],
    });
  });

  it("refuses a rater with no identity before anything is signed", async () => {
    jest.mocked(findChainIdentity).mockResolvedValue(null);
    await expect(
      refusalOf(
        writeChainGroupCreate(config, WALLET, {
          payload: payload({
            rep: {
              min: 5,
              max: null,
              category: "Art",
              user_identity: "punk",
              direction: ApiGroupFilterDirection.Received,
            },
          }),
        })
      )
    ).resolves.toBe(
      "The person whose REP the group counts has no identity on the 6529 Network yet."
    );
    expect(storeDoc).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it.each<[string, { payload: ApiCreateGroup; inDesktop?: boolean }]>([
    ["in 6529 Desktop", { payload: payload(), inDesktop: true }],
    ["without a name", { payload: payload({}, { name: "  " }) }],
    ["with a level", { payload: payload({ level: { min: 5, max: null } }) }],
    ["private", { payload: payload({}, { is_private: true }) }],
  ])("refuses a group %s before anything is read", async (_name, input) => {
    await refusalOf(writeChainGroupCreate(config, WALLET, input));
    expect(chainGateway.getIdentityByWallet).not.toHaveBeenCalled();
    expect(storeDoc).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });
});

describe("writeChainGroupReplace", () => {
  const replace = () =>
    writeChainGroupReplace(config, WALLET, {
      payload: payload(),
      groupId: GROUP_6529IO,
    });

  it("replaces the version it read, by the group's chain id", async () => {
    const receipt = await replace();
    expect(resolveGroup).toHaveBeenCalledWith(GROUP, undefined);
    expect(receipt).toMatchObject({ groupId: GROUP, txId: TX });
    expect(signedOperation().request).toMatchObject({
      opType: "GROUP_REPLACE",
      body: { groupId: GROUP, expectedVersion: 2, newController: null },
    });
  });

  it("refuses a signer who isn't the group's controller before anything is signed", async () => {
    jest
      .mocked(wavesGateway.getGroupRecord)
      .mockResolvedValue(record({ controller: OTHER }) as never);
    await expect(refusalOf(replace())).resolves.toBe(
      "Only the identity that controls this group on the 6529 Network can change it."
    );
    expect(storeDoc).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("refuses a group whose list the chain stores, not inline", async () => {
    jest.mocked(wavesGateway.getGroupRecord).mockResolvedValue(
      record({
        definition: { storedIncludes: 85, storedExcludes: 0 },
      }) as never
    );
    await refusalOf(replace());
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("stops when the group changed between the first read and the draft", async () => {
    jest
      .mocked(wavesGateway.getGroupRecord)
      .mockResolvedValueOnce(record() as never)
      .mockResolvedValueOnce(record({ version: 3 }) as never);
    await expect(refusalOf(replace())).resolves.toBe(
      "This group changed on the 6529 Network just now. Reload the page and try again."
    );
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("refuses a change that changes nothing before anything is stored", async () => {
    jest
      .mocked(wavesGateway.getGroupRecord)
      .mockResolvedValue(record({ definition: CURRENT_FORM }) as never);
    const error = await replace().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ChainOperationError);
    expect((error as Error).message).toBe(
      "This group already is what you set, so nothing changed."
    );
    // The page tells this refusal apart, to say it as news.
    expect(isGroupUnchanged(error)).toBe(true);
    expect(storeDoc).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("tells no other refusal for an unchanged group", () => {
    expect(
      isGroupUnchanged(
        new ChainOperationError(
          "rejected",
          "Only the identity that controls this group on the 6529 Network can change it."
        )
      )
    ).toBe(false);
    expect(
      isGroupUnchanged(
        new Error("This group already is what you set, so nothing changed.")
      )
    ).toBe(false);
  });

  it("changes a group whose current form differs", async () => {
    jest.mocked(wavesGateway.getGroupRecord).mockResolvedValue(
      record({
        definition: {
          ...CURRENT_FORM,
          clauses: [{ ...CURRENT_FORM.clauses[0]!, min: "999" }],
        },
      }) as never
    );
    await replace();
    expect(storeDoc).toHaveBeenCalledTimes(1);
    expect(sendWalletWrite).toHaveBeenCalledTimes(1);
  });

  it("refuses a group the 6529 Network doesn't have before anything is stored", async () => {
    jest.mocked(wavesGateway.getGroupRecord).mockResolvedValue(null);
    await expect(refusalOf(replace())).resolves.toBe(
      "This group isn't on the 6529 Network."
    );
    expect(storeDoc).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it.each<[string, { payload: ApiCreateGroup; inDesktop?: boolean }]>([
    ["in 6529 Desktop", { payload: payload(), inDesktop: true }],
    ["without a name", { payload: payload({}, { name: "  " }) }],
  ])("refuses a change %s before anything is read", async (_name, input) => {
    await refusalOf(
      writeChainGroupReplace(config, WALLET, {
        ...input,
        groupId: GROUP_6529IO,
      })
    );
    expect(chainGateway.getIdentityByWallet).not.toHaveBeenCalled();
    expect(resolveGroup).not.toHaveBeenCalled();
    expect(wavesGateway.getGroupRecord).not.toHaveBeenCalled();
    expect(storeDoc).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });
});

describe("a group write that no block holds yet", () => {
  it.each([
    [
      "a new group",
      () => writeChainGroupCreate(config, WALLET, { payload: payload() }),
    ],
    [
      "a change in place",
      () =>
        writeChainGroupReplace(config, WALLET, {
          payload: payload(),
          groupId: GROUP_6529IO,
        }),
    ],
  ])("says %s is on its way, not that it failed", async (_name, write) => {
    await write();
    const { pending } = jest.mocked(sendWalletWrite).mock.calls[0]![2];
    const error = pending(TX, null);
    expect(error).toBeInstanceOf(ChainEntryPendingError);
    expect(error.message).toBe(
      "Your group was sent to the 6529 Network but isn't in a block yet. It can take a few minutes. Don't send it again until it shows."
    );
  });
});

describe("groupDocument", () => {
  it("commits to the name and form under document class 6", () => {
    const one = groupDocument({
      nonceWord: `0x${"ab".repeat(16)}${"00".repeat(16)}`,
      payload: payload(),
      author: ME,
      createdAt: 1,
    });
    const other = groupDocument({
      nonceWord: `0x${"ab".repeat(16)}${"00".repeat(16)}`,
      payload: payload({}, { name: "Other" }),
      author: ME,
      createdAt: 1,
    });
    expect(one.defHash).not.toBe(other.defHash);
    expect(JSON.parse(new TextDecoder().decode(one.bytes))).toMatchObject({
      v: 1,
      kind: "group",
      name: "Garden people",
      author: ME,
    });
  });
});
