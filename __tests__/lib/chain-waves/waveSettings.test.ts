import type { Hex } from "viem";
import type { Config } from "wagmi";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { docBytes, docCid } from "@/lib/chain-waves/docs";
import { isGroupMember } from "@/lib/chain-waves/entryGateway";
import { chainGroupIdOf } from "@/lib/chain-waves/groupIds";
import { sendWalletWrite } from "@/lib/chain-waves/entryWriters";
import { resolveWave } from "@/lib/chain-waves/ids";
import {
  chainWaveManager,
  writeChainWaveSettings,
} from "@/lib/chain-waves/waveSettings";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getReadiness: jest.fn(async () => ({ ready: true })),
    getIdentityByWallet: jest.fn(),
    getDoc: jest.fn(),
    uploadDoc: jest.fn().mockResolvedValue({}),
  },
  chainGatewayGet: jest.fn(),
}));
jest.mock("@/lib/chain-waves/ids", () => ({
  ...jest.requireActual("@/lib/chain-waves/ids"),
  resolveWave: jest.fn(),
}));
jest.mock("@/lib/chain-waves/entryGateway", () => ({
  isGroupMember: jest.fn(),
}));
jest.mock("@/lib/chain-waves/entryWriters", () => ({
  ...jest.requireActual("@/lib/chain-waves/entryWriters"),
  sendWalletWrite: jest.fn(),
}));

const ZERO: Hex = `0x${"00".repeat(32)}`;
const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const ME: Hex = `0x${"11".repeat(32)}`;
const CONTROLLER: Hex = `0x${"cc".repeat(32)}`;
const WAVE_ID: Hex = `0x${"05".repeat(32)}`;
const LEGACY = "0b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8";
/** An imported admin group: its 6529.io id and the chain id it derives. */
const ADMIN_6529IO = "garden-admins-4sQ1h7vXyB3mN8pK2rT5wZ";
const ADMIN_GROUP: Hex = chainGroupIdOf(ADMIN_6529IO);
const DOC = {
  admin_drop_deletion_enabled: false,
  chat: { enabled: true, links_disabled: false },
  kind: "wave",
  legacy_id: LEGACY,
  name: "Garden Wave",
  v: 1,
};
/** 6529.io's own wave: public, chat open to all, with an admin group. */
const ON_6529IO = {
  legacyId: LEGACY,
  readGroup: null,
  postGroup: null,
  adminGroup: ADMIN_6529IO,
};
const DOC_BYTES = docBytes(DOC);
const CID = docCid(DOC_BYTES);
const config = {} as Config;

const chainWave = (over: Readonly<Record<string, unknown>> = {}) => ({
  waveId: WAVE_ID,
  legacyId: LEGACY,
  version: 1,
  controller: CONTROLLER,
  status: "open",
  policyVersion: 1,
  readGroup: { groupId: ZERO, version: 0 },
  postGroup: { groupId: ZERO, version: 0 },
  adminGroup: { groupId: ADMIN_GROUP, version: 0 },
  metadataCid: CID,
  ...over,
});

const listGroup = {
  groupId: ADMIN_GROUP,
  version: 1,
  definition: { predicateMode: "list_only", clauses: [] },
};

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(chainGateway.getIdentityByWallet)
    .mockResolvedValue({ principalId: ME } as never);
  jest.mocked(chainGateway.getDoc).mockResolvedValue(DOC_BYTES);
  jest.mocked(resolveWave).mockResolvedValue(chainWave() as never);
  jest.mocked(isGroupMember).mockResolvedValue(true);
  jest.mocked(chainGatewayGet).mockResolvedValue(listGroup);
  jest
    .mocked(sendWalletWrite)
    .mockResolvedValue({ txId: `0x${"77".repeat(32)}` } as never);
});

const write = () =>
  writeChainWaveSettings(config, WALLET, {
    waveId: LEGACY,
    edit: { adminDropDeletionEnabled: true },
    on6529io: ON_6529IO,
  });

const refusalOf = async (promise: Promise<unknown>) => {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ChainOperationError);
  return error as ChainOperationError;
};

describe("writeChainWaveSettings", () => {
  it("sends the new document with the wave's groups unchanged, for an admin-group member", async () => {
    const receipt = await write();
    const newCid = docCid(
      docBytes({ ...DOC, admin_drop_deletion_enabled: true })
    );
    expect(receipt).toEqual({
      changed: true,
      txId: `0x${"77".repeat(32)}`,
      metadataCid: newCid,
    });
    expect(chainGateway.uploadDoc).toHaveBeenCalledWith(
      docBytes({ ...DOC, admin_drop_deletion_enabled: true }),
      newCid,
      undefined
    );
    const build = jest.mocked(sendWalletWrite).mock.calls[0]![0];
    const { request } = build({ kind: "wallet", address: WALLET });
    expect(request.principal).toBe(ME);
    expect(request.body).toEqual(
      expect.objectContaining({
        waveId: WAVE_ID,
        expectedVersion: 1,
        readGroup: { groupId: ZERO, version: 0 },
        postGroup: { groupId: ZERO, version: 0 },
        adminGroup: { groupId: ADMIN_GROUP, version: 0 },
        metadataCid: newCid,
        decision: null,
        newController: null,
      })
    );
  });

  it("lets the controller sign without reading the admin group", async () => {
    jest
      .mocked(chainGateway.getIdentityByWallet)
      .mockResolvedValue({ principalId: CONTROLLER } as never);
    await write();
    expect(isGroupMember).not.toHaveBeenCalled();
    expect(sendWalletWrite).toHaveBeenCalled();
  });

  it("refuses someone outside the admin group before storing or signing", async () => {
    jest.mocked(isGroupMember).mockResolvedValue(false);
    const error = await refusalOf(write());
    expect(error.message).toMatch(
      /controller and the members of its admin group/
    );
    expect(chainGateway.uploadDoc).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("gives no one manager rights through an admin group of everyone", async () => {
    jest.mocked(chainGatewayGet).mockResolvedValue({
      ...listGroup,
      definition: { predicateMode: "all_clauses", clauses: [] },
    });
    await refusalOf(write());
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("stops when the gateway can't say who manages the wave", async () => {
    jest.mocked(isGroupMember).mockResolvedValue(null);
    const error = await refusalOf(write());
    expect(error.message).toMatch(/couldn't confirm/);
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("sends nothing for an edit that changes nothing", async () => {
    const receipt = await writeChainWaveSettings(config, WALLET, {
      waveId: LEGACY,
      edit: { adminDropDeletionEnabled: false },
      on6529io: ON_6529IO,
    });
    expect(receipt.changed).toBe(false);
    expect(chainGateway.uploadDoc).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("stops when another change landed between the reads", async () => {
    jest
      .mocked(resolveWave)
      .mockResolvedValueOnce(chainWave() as never)
      .mockResolvedValueOnce(chainWave({ version: 2 }) as never);
    const error = await refusalOf(write());
    expect(error.resultName).toBe("STALE_VERSION");
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("refuses a document the gateway changed", async () => {
    jest
      .mocked(chainGateway.getDoc)
      .mockResolvedValue(docBytes({ ...DOC, name: "Other" }));
    const error = await refusalOf(write());
    expect(error.reason).toBe("draft_mismatch");
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it.each([
    [
      "another wave's document",
      {
        on6529io: {
          ...ON_6529IO,
          legacyId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
        },
      },
    ],
    [
      "a view group 6529.io has set",
      { on6529io: { ...ON_6529IO, readGroup: "viewers-x" } },
    ],
    [
      "a chat group 6529.io has set",
      { on6529io: { ...ON_6529IO, postGroup: "chatters-x" } },
    ],
    [
      "another admin group than 6529.io's",
      { on6529io: { ...ON_6529IO, adminGroup: "other-admins-x" } },
    ],
    [
      "an admin group where 6529.io has none",
      { on6529io: { ...ON_6529IO, adminGroup: null } },
    ],
    [
      "no admin group where 6529.io has one",
      { wave: { adminGroup: { groupId: ZERO, version: 0 } } },
    ],
    [
      "6529.io's admin group pinned to a version",
      { wave: { adminGroup: { groupId: ADMIN_GROUP, version: 3 } } },
    ],
    [
      "an open view group pinned to a version",
      { wave: { readGroup: { groupId: ZERO, version: 1 } } },
    ],
  ] as const)("refuses %s before storing or signing", async (_name, change) => {
    if ("wave" in change) {
      jest
        .mocked(resolveWave)
        .mockResolvedValue(chainWave(change.wave) as never);
      jest
        .mocked(chainGateway.getIdentityByWallet)
        .mockResolvedValue({ principalId: CONTROLLER } as never);
    }
    const error = await refusalOf(
      writeChainWaveSettings(config, WALLET, {
        waveId: LEGACY,
        edit: { adminDropDeletionEnabled: true },
        on6529io: "on6529io" in change ? change.on6529io : ON_6529IO,
      })
    );
    expect(error.message).toMatch(/doesn't match 6529\.io's/);
    expect(chainGateway.uploadDoc).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("doesn't check the chat group while chat is off", async () => {
    jest
      .mocked(resolveWave)
      .mockResolvedValue(
        chainWave({ postGroup: { groupId: ADMIN_GROUP, version: 0 } }) as never
      );
    await writeChainWaveSettings(config, WALLET, {
      waveId: LEGACY,
      edit: { adminDropDeletionEnabled: true },
      on6529io: { ...ON_6529IO, postGroup: undefined },
    });
    expect(sendWalletWrite).toHaveBeenCalled();
  });

  it("takes a group made on the chain, which 6529.io lists under its chain id", async () => {
    jest.mocked(resolveWave).mockResolvedValue(
      chainWave({
        readGroup: { groupId: `0x${"7e".repeat(32)}`, version: 0 },
      }) as never
    );
    await writeChainWaveSettings(config, WALLET, {
      waveId: LEGACY,
      edit: { adminDropDeletionEnabled: true },
      on6529io: { ...ON_6529IO, readGroup: `0x${"7E".repeat(32)}` },
    });
    expect(sendWalletWrite).toHaveBeenCalled();
  });

  it("refuses a closed wave", async () => {
    jest
      .mocked(resolveWave)
      .mockResolvedValue(chainWave({ status: "closed" }) as never);
    await refusalOf(write());
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });
});

describe("chainWaveManager", () => {
  it("names the controller", async () => {
    jest
      .mocked(chainGateway.getIdentityByWallet)
      .mockResolvedValue({ principalId: CONTROLLER } as never);
    await expect(chainWaveManager(LEGACY, WALLET)).resolves.toEqual({
      principalId: CONTROLLER,
      controller: true,
      manager: true,
    });
  });

  it("says an admin-group member may sign but doesn't control the wave", async () => {
    await expect(chainWaveManager(LEGACY, WALLET)).resolves.toEqual({
      principalId: ME,
      controller: false,
      manager: true,
    });
  });

  it("is null for a wallet with no identity on the 6529 Network", async () => {
    jest.mocked(chainGateway.getIdentityByWallet).mockResolvedValue(null);
    await expect(chainWaveManager(LEGACY, WALLET)).resolves.toBeNull();
  });
});
