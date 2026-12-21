import type { Hex } from "viem";
import type { Config } from "wagmi";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { docBytes, docCid } from "@/lib/chain-waves/docs";
import { isGroupMember } from "@/lib/chain-waves/entryGateway";
import { sendWalletWrite } from "@/lib/chain-waves/entryWriters";
import { chainGroupIdOf } from "@/lib/chain-waves/groupIds";
import { resolveGroup, resolveWave } from "@/lib/chain-waves/ids";
import { writeChainWaveGroup } from "@/lib/chain-waves/waveSettings";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getIdentityByWallet: jest.fn(),
    getDoc: jest.fn(),
    getReadiness: jest.fn(async () => ({ ready: true })),
  },
  chainGatewayGet: jest.fn(),
}));
jest.mock("@/lib/chain-waves/ids", () => ({
  ...jest.requireActual("@/lib/chain-waves/ids"),
  resolveWave: jest.fn(),
  resolveGroup: jest.fn(),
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
const NEW_GROUP: Hex = `0x${"9a".repeat(32)}`;
const LEGACY = "0b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8";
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
const ON_6529IO = {
  legacyId: LEGACY,
  readGroup: null,
  postGroup: null,
  adminGroup: ADMIN_6529IO,
};
const DOC_BYTES = docBytes(DOC);
const CID = docCid(DOC_BYTES);
const config = {} as Config;
const NONE = { groupId: ZERO, version: 0 };
const ADMIN = { groupId: ADMIN_GROUP, version: 0 };

const chainWave = (over: Readonly<Record<string, unknown>> = {}) => ({
  waveId: WAVE_ID,
  legacyId: LEGACY,
  version: 1,
  controller: CONTROLLER,
  status: "open",
  policyVersion: 1,
  readGroup: NONE,
  postGroup: NONE,
  adminGroup: ADMIN,
  metadataCid: CID,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(chainGateway.getIdentityByWallet)
    .mockResolvedValue({ principalId: ME } as never);
  jest.mocked(chainGateway.getDoc).mockResolvedValue(DOC_BYTES);
  jest.mocked(resolveWave).mockResolvedValue(chainWave() as never);
  jest.mocked(resolveGroup).mockResolvedValue({ groupId: NEW_GROUP } as never);
  jest.mocked(isGroupMember).mockResolvedValue(true);
  jest.mocked(chainGatewayGet).mockResolvedValue({
    groupId: ADMIN_GROUP,
    version: 1,
    definition: { predicateMode: "list_only", clauses: [] },
  });
  jest
    .mocked(sendWalletWrite)
    .mockResolvedValue({ txId: `0x${"77".repeat(32)}` } as never);
});

const write = (
  roles: readonly ("read" | "post" | "admin")[],
  groupId: string | null,
  on6529io: typeof ON_6529IO | { readGroup: string } = ON_6529IO
) =>
  writeChainWaveGroup(config, WALLET, {
    waveId: LEGACY,
    roles,
    groupId,
    on6529io: { ...ON_6529IO, ...on6529io },
  });

const bodySent = () => {
  const build = jest.mocked(sendWalletWrite).mock.calls[0]![0];
  return build({ kind: "wallet", address: WALLET }).request.body as Record<
    string,
    unknown
  >;
};

const refusalOf = async (promise: Promise<unknown>) => {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ChainOperationError);
  return error as ChainOperationError & { code?: string };
};

describe("writeChainWaveGroup", () => {
  it("sets the read and post groups to the chosen group, the document and admin group unchanged", async () => {
    const receipt = await write(["read", "post"], NEW_GROUP);
    expect(receipt).toEqual({
      changed: true,
      txId: `0x${"77".repeat(32)}`,
      metadataCid: CID,
    });
    expect(bodySent()).toMatchObject({
      waveId: WAVE_ID,
      expectedVersion: 1,
      readGroup: { groupId: NEW_GROUP, version: 0 },
      postGroup: { groupId: NEW_GROUP, version: 0 },
      adminGroup: ADMIN,
      metadataCid: CID,
    });
  });

  it("reads 6529.io's group by the chain id it derives", async () => {
    jest
      .mocked(resolveGroup)
      .mockResolvedValue({ groupId: ADMIN_GROUP } as never);
    await write(["post"], ADMIN_6529IO);
    expect(resolveGroup).toHaveBeenCalledWith(ADMIN_GROUP, undefined);
    expect(bodySent()).toMatchObject({
      waveId: WAVE_ID,
      expectedVersion: 1,
      readGroup: NONE,
      postGroup: ADMIN,
      adminGroup: ADMIN,
      metadataCid: CID,
    });
  });

  it.each([
    { predicateMode: "all_clauses", clauses: [] },
    { predicateMode: "ALL_CLAUSES", clauses: [] },
    { predicateMode: 2, clauses: [] },
    { predicateMode: 3, clauses: [] },
    { predicateMode: 1, clauses: [{ metric: "tdh" }] },
    { predicateMode: "LIST_ONLY", clauses: [{ metric: "tdh" }] },
    { predicateMode: "2", clauses: [{ metric: "tdh" }] },
    { predicateMode: "", clauses: [] },
    { predicateMode: "unknown", clauses: [] },
    { predicateMode: "list_only" },
    null,
  ])(
    "refuses an open or unverified admin group even for the controller (%j)",
    async (definition) => {
      jest
        .mocked(resolveWave)
        .mockResolvedValue(chainWave({ controller: ME }) as never);
      jest
        .mocked(resolveGroup)
        .mockResolvedValue({ groupId: ADMIN_GROUP } as never);
      jest.mocked(chainGatewayGet).mockResolvedValue({
        groupId: ADMIN_GROUP,
        version: 1,
        definition,
      });
      expect((await refusalOf(write(["post"], ADMIN_6529IO))).code).toBe(
        "adminChatScope"
      );
      expect(sendWalletWrite).not.toHaveBeenCalled();
    }
  );

  it("opens a group to everyone with the zero group", async () => {
    jest
      .mocked(resolveWave)
      .mockResolvedValue(
        chainWave({ readGroup: { groupId: NEW_GROUP, version: 0 } }) as never
      );
    // 6529.io names the same read group, by its chain id.
    await write(["read"], null, { readGroup: NEW_GROUP });
    expect(resolveGroup).not.toHaveBeenCalled();
    expect(bodySent()).toMatchObject({ readGroup: NONE });
  });

  it("sends nothing when the wave already uses the group", async () => {
    jest
      .mocked(resolveGroup)
      .mockResolvedValue({ groupId: ADMIN_GROUP } as never);
    await expect(write(["admin"], ADMIN_6529IO)).rejects.toMatchObject({
      code: "notController",
    });
    jest
      .mocked(resolveWave)
      .mockResolvedValue(chainWave({ controller: ME }) as never);
    await expect(write(["admin"], ADMIN_6529IO)).resolves.toEqual({
      changed: false,
      txId: null,
      metadataCid: CID,
    });
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("lets only the controller change the admin group", async () => {
    const refusal = await refusalOf(write(["admin"], NEW_GROUP));
    expect(refusal.code).toBe("notController");
    expect(sendWalletWrite).not.toHaveBeenCalled();

    jest
      .mocked(resolveWave)
      .mockResolvedValue(chainWave({ controller: ME }) as never);
    await write(["admin"], NEW_GROUP);
    expect(bodySent()).toMatchObject({
      adminGroup: { groupId: NEW_GROUP, version: 0 },
    });
  });

  it("refuses a group that isn't on the 6529 Network, and passes on the gateway's own failure", async () => {
    jest
      .mocked(resolveGroup)
      .mockRejectedValueOnce(
        new ChainOperationError("rejected", "not on the network")
      );
    expect((await refusalOf(write(["read"], NEW_GROUP))).code).toBe(
      "groupNotOnChain"
    );
    jest
      .mocked(resolveGroup)
      .mockRejectedValueOnce(new ChainOperationError("failed", "down"));
    expect((await refusalOf(write(["read"], NEW_GROUP))).reason).toBe("failed");
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it.each([
    { predicateMode: "list_only", clauses: [] },
    { predicateMode: "LIST_ONLY", clauses: [] },
    { predicateMode: 1, clauses: [] },
    { predicateMode: "all_clauses", clauses: [{ metric: "tdh" }] },
    { predicateMode: "ALL_CLAUSES", clauses: [{ metric: "tdh" }] },
    { predicateMode: 2, clauses: [{ metric: "tdh" }] },
  ])(
    "forwards only the reviewed admin chat target unchanged (%j)",
    async (definition) => {
      jest
        .mocked(resolveGroup)
        .mockResolvedValue({ groupId: ADMIN_GROUP } as never);
      jest.mocked(chainGatewayGet).mockResolvedValue({
        groupId: ADMIN_GROUP,
        version: 1,
        definition,
      });
      await writeChainWaveGroup(config, WALLET, {
        waveId: LEGACY,
        roles: ["post"],
        groupId: ADMIN_6529IO,
        on6529io: ON_6529IO,
        inDesktop: true,
      });
      expect(bodySent()).toMatchObject({
        waveId: WAVE_ID,
        expectedVersion: 1,
        readGroup: NONE,
        postGroup: ADMIN,
        adminGroup: ADMIN,
        metadataCid: CID,
      });
    }
  );

  it.each([
    { roles: ["post"], target: NEW_GROUP },
    { roles: ["post"], target: null },
    { roles: ["post", "read"], target: ADMIN_6529IO },
    { roles: ["admin"], target: ADMIN_6529IO },
  ] as const)(
    "holds every other Desktop change before lookup (%j)",
    async ({ roles, target }) => {
      expect(
        (
          await refusalOf(
            writeChainWaveGroup(config, WALLET, {
              waveId: LEGACY,
              roles,
              groupId: target,
              on6529io: ON_6529IO,
              inDesktop: true,
            })
          )
        ).code
      ).toBe("inDesktop");
      expect(resolveWave).not.toHaveBeenCalled();
      expect(sendWalletWrite).not.toHaveBeenCalled();
    }
  );

  it("stops in 6529 Desktop before anything is read", async () => {
    const refusal = await refusalOf(
      writeChainWaveGroup(config, WALLET, {
        waveId: LEGACY,
        roles: ["read"],
        groupId: NEW_GROUP,
        on6529io: ON_6529IO,
        inDesktop: true,
      })
    );
    expect(refusal.code).toBe("inDesktop");
    expect(chainGateway.getIdentityByWallet).not.toHaveBeenCalled();
    expect(resolveWave).not.toHaveBeenCalled();
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });

  it("refuses someone who isn't a manager before the group is read", async () => {
    jest.mocked(isGroupMember).mockResolvedValue(false);
    expect((await refusalOf(write(["read"], NEW_GROUP))).code).toBe(
      "notManager"
    );
    expect(resolveGroup).not.toHaveBeenCalled();
  });

  it("stops when the wave changed between the first read and the draft", async () => {
    jest
      .mocked(resolveWave)
      .mockResolvedValueOnce(chainWave() as never)
      .mockResolvedValueOnce(chainWave({ version: 2 }) as never);
    expect((await refusalOf(write(["read"], NEW_GROUP))).code).toBe("stale");
    expect(sendWalletWrite).not.toHaveBeenCalled();
  });
});
