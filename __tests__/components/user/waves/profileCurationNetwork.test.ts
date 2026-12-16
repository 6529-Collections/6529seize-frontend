import type { Config } from "wagmi";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  createProfileCuration,
  loadCurationProgress,
} from "@/components/user/waves/profileCurationNetwork";
import { objectId, ObjectKind } from "@/lib/chain/codec/ids";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { writeChainGroupCreate } from "@/lib/chain-waves/groupWriters";
import {
  createChainWave,
  waveListed,
} from "@/lib/chain-waves/waveCreateWriters";
import { createdWaveId } from "@/lib/chain-waves/waveCreateOps";
import { identityOfWallet } from "@/lib/chain-waves/signing";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import { nativeProfileCurationAvailable } from "@/lib/identity-move/editGuard";
import { getProfileWave } from "@/services/api/profile-wave-api";

jest.mock("@/lib/identity-move/editGuard", () => ({
  nativeProfileCurationAvailable: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
  getStructuredApiErrorStatus: (error: { status?: number }) => error.status,
  commonApiPost: jest.fn(),
}));
jest.mock("@/services/api/profile-wave-api", () => ({
  getProfileWave: jest.fn(),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGateway: { readTx: jest.fn() },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: { getGroupRecord: jest.fn() },
}));
jest.mock("@/lib/chain-waves/signing", () => ({ identityOfWallet: jest.fn() }));
jest.mock("@/lib/chain-waves/groupWriters", () => ({
  writeChainGroupCreate: jest.fn(),
}));
jest.mock("@/lib/chain-waves/waveCreateWriters", () => ({
  createChainWave: jest.fn(),
  waveListed: jest.fn(),
}));

const word = (byte: string): `0x${string}` => `0x${byte.repeat(32)}`;
const principal = word("19");
const wallet = "0x0000000000000000000000000000000000000529";
const profile = {
  id: "owner",
  handle: "Alice",
  primary_wallet: wallet,
  chain_id: principal,
} as ApiIdentity;
const groupTx = word("21");
const waveTx = word("22");
const id = objectId(groupTx, 0, ObjectKind.GROUP);
const waveId = createdWaveId(waveTx);
const wave = {
  id: waveId,
  author: { id: "owner" },
  wave: { admin_group: { group: { id } } },
  visibility: { scope: { group: null } },
};
const curation = { id: "list", name: "Picks", wave_id: waveId, group_id: id };
const empty = { profile_wave_id: null, profile_curation_id: null };
const groupRecord = {
  groupId: id,
  controller: principal,
  legacyId: null,
  version: 1,
  definition: {
    predicateMode: "LIST_ONLY",
    includes: [{ kind: "address", value: wallet }],
    excludes: [],
    clauses: [],
    storedIncludes: 0,
    storedExcludes: 0,
  },
};
const setup = {
  profile,
  wallet,
  config: {} as Config,
  selection: empty,
  name: "Picks",
  inDesktop: false,
  step: jest.fn(),
  assertCurrent: jest.fn(),
  finish: jest.fn(),
} as const;
const run = () => createProfileCuration(setup);
const createGroup = jest.mocked(writeChainGroupCreate);
const createWave = jest.mocked(createChainWave);
const record = wavesGateway.getGroupRecord as jest.Mock;
const status = chainGateway.readTx as jest.Mock;
const read = commonApiFetch as jest.Mock;
const post = commonApiPost as jest.Mock;

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(nativeProfileCurationAvailable).mockReturnValue(true);
  localStorage.clear();
  (identityOfWallet as jest.Mock).mockResolvedValue({ principalId: principal });
  jest.mocked(getProfileWave).mockResolvedValue(empty);
  createGroup.mockImplementation(async (_, __, input) => {
    input.beforeSubmit?.(groupTx, 1000);
    return { txId: groupTx, groupId: id, docCid: word("77") };
  });
  record.mockResolvedValue(groupRecord);
  createWave.mockImplementation(async (_, __, input) => {
    input.beforeSubmit?.(waveTx, 1000);
    return { txId: waveTx, waveId, metadataCid: word("33") };
  });
  read.mockImplementation(async ({ endpoint }) =>
    endpoint === `waves/${waveId}` ? wave : []
  );
  post.mockResolvedValue(curation);
  status.mockResolvedValue({ tx: null, heights: { finalizedTime: 999 } });
});

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

it("makes an Only Me group and a public chat wave before using the site's curation and profile APIs", async () => {
  await run();
  expect(
    createGroup.mock.calls[0]?.[2].payload.group.identity_addresses
  ).toEqual([wallet]);
  expect(createWave.mock.calls[0]?.[2]).toMatchObject({
    name: "Alice Curation",
    groups: { admin: id, post: null, read: null },
    parentWaveId: null,
    chatEnabled: true,
  });
  expect(waveListed).toHaveBeenCalledWith(waveId);
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith(
    expect.objectContaining({
      endpoint: `waves/${waveId}/curations`,
      body: { name: "Picks", group_id: id },
    })
  );
  expect(setup.finish).toHaveBeenCalledWith(wave, curation);
  expect(loadCurationProgress(profile)).toBeNull();
});

it("recovers an interrupted group signature after reload without paying twice", async () => {
  createGroup.mockImplementationOnce(async (_, __, input) => {
    input.beforeSubmit?.(groupTx, 1000);
    throw new Error("interrupted");
  });
  await expect(run()).rejects.toThrow("interrupted");
  record.mockResolvedValueOnce(null);
  await expect(run()).rejects.toMatchObject({ issue: "pending" });
  expect(createWave).not.toHaveBeenCalled();
  await run();
  expect(createGroup).toHaveBeenCalledTimes(1);
  expect(createWave).toHaveBeenCalledTimes(1);
});

it("waits for a signed wave to be mirrored, even if a refusal could still reverse", async () => {
  createWave.mockImplementationOnce(async (_, __, input) => {
    input.beforeSubmit?.(waveTx, 1000);
    throw new Error("interrupted");
  });
  await expect(run()).rejects.toThrow("interrupted");
  jest.useFakeTimers();
  for (let i = 0; i < 4; i++) read.mockRejectedValueOnce({ status: 404 });
  status.mockResolvedValueOnce({
    tx: { status: "failed", final: false },
    heights: { finalizedTime: 2000 },
  });
  const outcome = expect(run()).rejects.toMatchObject({ issue: "pending" });
  await jest.advanceTimersByTimeAsync(7000);
  await outcome;
  jest.useRealTimers();
  expect(post).not.toHaveBeenCalled();
  await run();
  expect(createWave).toHaveBeenCalledTimes(1);
  expect(createGroup).toHaveBeenCalledTimes(1);
});

it("only releases an expired signature after the node's finalized time and waits for a new click", async () => {
  jest.useFakeTimers();
  for (let i = 0; i < 4; i++) read.mockRejectedValueOnce({ status: 404 });
  status.mockResolvedValueOnce({ tx: null, heights: { finalizedTime: 1000 } });
  const outcome = expect(run()).rejects.toMatchObject({ issue: "retry" });
  await jest.advanceTimersByTimeAsync(7000);
  await outcome;
  jest.useRealTimers();
  expect(createWave).toHaveBeenCalledTimes(1);
  expect(loadCurationProgress(profile)?.wave).toBeUndefined();
  await run();
  expect(createGroup).toHaveBeenCalledTimes(1);
  expect(createWave).toHaveBeenCalledTimes(2);
});

it("recovers a lost curation response and profile update without a second POST or signature", async () => {
  post.mockRejectedValueOnce(new Error("lost response"));
  await expect(run()).rejects.toThrow("lost response");
  read.mockResolvedValueOnce(wave).mockResolvedValueOnce([curation]);
  setup.finish.mockRejectedValueOnce(new Error("lost update"));
  await expect(run()).rejects.toThrow("lost update");
  read.mockResolvedValueOnce(wave).mockResolvedValueOnce([curation]);
  jest.mocked(getProfileWave).mockResolvedValue({
    profile_wave_id: waveId,
    profile_curation_id: "list",
  });
  await run();
  expect(setup.finish).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledTimes(1);
  expect(createGroup).toHaveBeenCalledTimes(1);
  expect(createWave).toHaveBeenCalledTimes(1);
  expect(loadCurationProgress(profile)).toBeNull();
});

it("does not overwrite another curation selected on the same new Wave", async () => {
  jest
    .mocked(getProfileWave)
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce({
      profile_wave_id: waveId,
      profile_curation_id: "other",
    });
  await expect(run()).rejects.toMatchObject({ issue: "changed" });
  expect(setup.finish).not.toHaveBeenCalled();
  expect(loadCurationProgress(profile)?.wave?.txId).toBe(waveTx);
});

it("preserves a different tab's Wave receipt when signing overlaps", async () => {
  const concurrent = word("61");
  createWave.mockImplementationOnce(async (_, __, input) => {
    const key = localStorage.key(0)!;
    localStorage.setItem(
      key,
      JSON.stringify({
        ...loadCurationProgress(profile),
        wave: { txId: concurrent, expiresAt: 1200 },
      })
    );
    input.beforeSubmit?.(waveTx, 1000);
    throw new Error("must not submit");
  });
  await expect(run()).rejects.toMatchObject({ issue: "busy" });
  expect(loadCurationProgress(profile)?.wave?.txId).toBe(concurrent);
  expect(setup.finish).not.toHaveBeenCalled();
});

it("charges nothing when the Network profile preference is not open", async () => {
  jest.mocked(nativeProfileCurationAvailable).mockReturnValueOnce(false);
  await expect(run()).rejects.toMatchObject({ issue: "paused" });
  expect(createGroup).not.toHaveBeenCalled();
  expect(createWave).not.toHaveBeenCalled();
});

it("stops before any fees if the profile selection changed", async () => {
  jest
    .mocked(getProfileWave)
    .mockResolvedValue({ ...empty, profile_wave_id: "different" });
  await expect(run()).rejects.toMatchObject({ issue: "changed" });
  expect(createGroup).not.toHaveBeenCalled();
});

it("never grants admin rights to an edited group", async () => {
  record.mockResolvedValueOnce({
    ...groupRecord,
    definition: { ...groupRecord.definition, includes: [] },
  });
  await expect(run()).rejects.toMatchObject({ issue: "changed" });
  expect(createWave).not.toHaveBeenCalled();
});

it("stops on a wallet change between the two requests", async () => {
  record.mockImplementationOnce(async () => {
    setup.assertCurrent.mockImplementation(() => {
      throw new Error("changed wallet");
    });
    return groupRecord;
  });
  await expect(run()).rejects.toThrow("changed wallet");
  expect(createWave).not.toHaveBeenCalled();
  expect(loadCurationProgress(profile)?.group.txId).toBe(groupTx);
});

it("fails closed if local storage cannot keep the signed receipt", async () => {
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  await expect(run()).rejects.toMatchObject({ issue: "storage" });
  expect(createWave).not.toHaveBeenCalled();
});

it("does not assign a curation whose permission group changed", async () => {
  read
    .mockResolvedValueOnce(wave)
    .mockResolvedValueOnce([{ ...curation, group_id: "other" }]);
  await expect(run()).rejects.toMatchObject({ issue: "changed" });
  expect(setup.finish).not.toHaveBeenCalled();
});
