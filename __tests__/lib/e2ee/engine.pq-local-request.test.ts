/**
 * @jest-environment node
 */
import type {
  ApiE2eeMe,
  ApiE2eePqFirstAction,
  ApiE2eePqFirstNotice,
  ApiE2eePqFirstState,
} from "@/lib/e2ee/api-types";
import { checkpoint, type EngineContext } from "@/lib/e2ee/engine/context";
import {
  decideFirst,
  readFirstState,
  sendFirstRequest,
} from "@/lib/e2ee/engine/pq-first";
import { pqStateOf } from "@/lib/e2ee/engine/pq-snapshot";
import { enrolmentId, PQ_KEY_TYPE } from "@/lib/e2ee/pq/records";
import type { StoredDevice } from "@/lib/e2ee/records";
import {
  createIndexedDbE2eeStorage,
  createMemoryE2eeStorage,
  type E2eeStorage,
} from "@/lib/e2ee/storage";
import { createFakeIndexedDb } from "./support/fakeIndexedDb";

jest.mock("@/services/desktop/pqFirstCapability", () => ({
  supportsPqFirstEnrolment: async () => true,
}));

const hex = (pair: string, size = 32) => "0x" + pair.repeat(size);
const profileId = "alice";
const deviceKey = hex("11");
const sibling = hex("22");
const wallet = hex("33", 20);
const previousId = hex("44");
const fields = {
  wallet,
  profile: profileId,
  key_type: PQ_KEY_TYPE,
  root_key_hash: hex("55"),
  control_key_hash: hex("66"),
  previous_root_key_hash: hex("00"),
  device_set: hex("77"),
  nonce: hex("88"),
  issued_at: 1_800_000_000,
};
const requestId = enrolmentId(fields);
const proposal = {
  enrolment: fields,
  wallet_signature: "mock",
  expected_backup_id: hex("99", 16),
  device_keys: [deviceKey],
};
const notice: ApiE2eePqFirstNotice = {
  request_id: requestId,
  device_key: deviceKey,
  primary_wallet: wallet,
  root_key_hash: fields.root_key_hash,
  expected_backup_id: proposal.expected_backup_id,
  status: "pending",
  created_at: 1,
  expires_at: 604_800_001,
  confirm_after: null,
  acknowledged_by: null,
  challenge: hex("ab"),
  confirm_challenge: null,
  eligible_actors: [sibling],
  cancel_actors: [deviceKey, sibling, wallet],
};
function state(request: ApiE2eePqFirstNotice | null): ApiE2eePqFirstState {
  return {
    version: 1,
    profile_id: profileId,
    primary_wallet: wallet,
    enabled: true,
    has_independent_proof: true,
    request,
  };
}
const record = (key: string) =>
  ({
    profileId,
    deviceKey: key,
    grant: { wallet },
    registered: true,
  }) as StoredDevice;

async function load(storage: E2eeStorage, connected = wallet) {
  const ctx = {
    profileId,
    storage,
    device: await storage.getDevice(profileId),
    stateVersion: await storage.getStateVersion(profileId),
    persistChain: Promise.resolve(),
    disposed: false,
    options: { wallet: connected, signTypedData: jest.fn(async () => "0xab") },
    now: () => 100,
    store: { touch: jest.fn() },
    api: {
      requestPqFirstEnrolment: jest.fn(async () => state(notice)),
      actOnPqFirstEnrolment: jest.fn(async () =>
        state({ ...notice, status: "cancelled" })
      ),
    },
    pq: {
      enrolmentRead: 0,
      server: { enrolmentId: null, cutoffAt: null },
      snapshot: () => null,
      isFresh: () => false,
      cachedProfiles: () => [],
      ownKey: null,
    },
  } as unknown as EngineContext;
  return ctx;
}

async function refresh(
  ctx: EngineContext,
  request: ApiE2eePqFirstNotice | null
) {
  ctx.api.getPqFirstEnrolment = async () => state(request);
  const me = {
    profile_id: profileId,
    devices: [],
    pq_first_enrolment_version: 1,
    pq_first_enrolment_enabled: true,
    pq_first_enrolment_pending:
      request !== null &&
      ["pending", "waiting", "ready"].includes(request.status),
    pq_enrolment_enabled: false,
    pq_enrolment_id: null,
  } as unknown as ApiE2eeMe;
  await readFirstState(ctx, me, ++ctx.pq.enrolmentRead);
}

async function setup(
  device = record(deviceKey),
  storage = createMemoryE2eeStorage()
) {
  await storage.writeBatch(profileId, { device, expectedVersion: 0 });
  const ctx = await load(storage);
  await refresh(ctx, null);
  return ctx;
}

const submit = (ctx: EngineContext) =>
  sendFirstRequest(ctx, proposal, deviceKey);
const local = (ctx: EngineContext) => pqStateOf(ctx).firstLocalRequestId;
const saved = { profileId, deviceKey, requestId: previousId };

it("persists only the matched request id and scope through a new IndexedDB adapter", async () => {
  const fake = createFakeIndexedDb();
  const uninstall = fake.install();
  try {
    const storage = createIndexedDbE2eeStorage(fake.factory);
    const ctx = await setup(record(deviceKey), storage);
    expect(local(ctx)).toBeNull();
    await expect(submit(ctx)).resolves.toEqual({ pending: true, requestId });
    expect(local(ctx)).toBe(requestId);
    await checkpoint(ctx, { device: ctx.device!, skipWasm: true });
    const reopened = createIndexedDbE2eeStorage(fake.factory);
    const restored = await load(reopened);
    await refresh(restored, notice);
    expect(local(restored)).toBe(requestId);
    expect(restored.device?.firstPqRequest).toEqual({
      profileId,
      deviceKey,
      requestId,
    });
    expect(await reopened.getDevice("bob")).toBeNull();
    await reopened.clearProfile(profileId);
    expect(await reopened.getDevice(profileId)).toBeNull();
  } finally {
    uninstall();
  }
});

it("does not derive a local receipt from a matching key or mark another device as the starter", async () => {
  for (const key of [deviceKey, sibling]) {
    const ctx = await setup(record(key));
    await refresh(ctx, notice);
    expect(local(ctx)).toBeNull();
    expect(
      (await ctx.storage.getDevice(profileId))?.firstPqRequest
    ).toBeUndefined();
  }
});

it("keeps a previous local id when a different notice is read and only replaces it after a matching new submission", async () => {
  const ctx = await setup({ ...record(deviceKey), firstPqRequest: saved });
  await refresh(ctx, notice);
  expect(local(ctx)).toBe(previousId);
  await refresh(ctx, {
    ...notice,
    request_id: previousId,
    status: "cancelled",
  });
  await submit(ctx);
  expect(local(ctx)).toBe(requestId);
  expect(
    (await ctx.storage.getDevice(profileId))?.firstPqRequest?.requestId
  ).toBe(requestId);
});

it.each(["refused", "ambiguous", "wrong id", "wrong key", "wrong root"])(
  "does not update the original record on a %s response",
  async (kind) => {
    const ctx = await setup({ ...record(deviceKey), firstPqRequest: saved });
    ctx.api.requestPqFirstEnrolment = async () => {
      if (kind === "refused") throw new Error("refused");
      if (kind === "ambiguous") throw new Error("lost response");
      const changed = { ...notice };
      if (kind === "wrong id") changed.request_id = previousId;
      if (kind === "wrong key") changed.device_key = sibling;
      if (kind === "wrong root") changed.root_key_hash = previousId;
      return state(changed);
    };
    await expect(submit(ctx)).rejects.toBeDefined();
    expect(local(ctx)).toBe(previousId);
    expect(await ctx.storage.getStateVersion(profileId)).toBe(1);
    expect((await ctx.storage.getDevice(profileId))?.firstPqRequest).toEqual(
      saved
    );
  }
);

it.each(["profile", "device", "invalid id", "null record", "unreadable"])(
  "withholds local provenance for %s and keeps cancellation available",
  async (kind) => {
    const ctx = await setup(record(sibling));
    if (kind === "unreadable") {
      jest
        .spyOn(ctx.storage, "getDevice")
        .mockRejectedValue(new Error("offline"));
    } else {
      const changed = { ...saved, deviceKey: sibling };
      if (kind === "profile") changed.profileId = "bob";
      if (kind === "device") changed.deviceKey = deviceKey;
      if (kind === "invalid id") changed.requestId = "not an id";
      ctx.device!.firstPqRequest = kind === "null record" ? null : changed;
      await checkpoint(ctx, { device: ctx.device!, skipWasm: true });
    }
    const reload = () => refresh(ctx, notice);
    await reload();
    expect(local(ctx)).toBeUndefined();
    expect(pqStateOf(ctx).enrolmentEnabled).toBe(false);
    await expect(
      decideFirst(
        ctx,
        { action: "acknowledge", actor: sibling, requestId },
        reload
      )
    ).rejects.toMatchObject({ code: "E2EE_PQ_UNAVAILABLE" });
    await decideFirst(
      ctx,
      { action: "cancel", actor: wallet, requestId },
      reload
    );
    expect(ctx.pq.firstEnrolment?.request?.status).toBe("cancelled");
  }
);

it.each(["device", "disposed", "different notice", "other tab"])(
  "discards a response made stale by %s during submission",
  async (change) => {
    const ctx = await setup();
    ctx.api.requestPqFirstEnrolment = async () => {
      if (change === "device") ctx.device = record(sibling);
      if (change === "disposed") ctx.disposed = true;
      if (change === "different notice")
        await refresh(ctx, { ...notice, request_id: previousId });
      if (change === "other tab")
        await ctx.storage.writeBatch(profileId, {
          device: record(sibling),
          expectedVersion: 1,
        });
      return state(notice);
    };
    await expect(submit(ctx)).rejects.toBeDefined();
    expect(
      (await ctx.storage.getDevice(profileId))?.firstPqRequest
    ).toBeUndefined();
    expect(local(ctx)).not.toBe(requestId);
  }
);

const second = hex("cc", 20);
const independent: ApiE2eePqFirstNotice = {
  ...notice,
  eligible_actors: [second],
  cancel_actors: [deviceKey, wallet, second],
};

it("accepts the eligible second wallet on the proven starter for receipt and confirmation", async () => {
  const starter = await setup();
  await submit(starter);
  const ctx = await load(starter.storage, second);
  const confirmAfter = 172_800_100;
  let current = independent;
  let now = 100;
  Object.assign(ctx, { now: () => now });
  Object.assign(ctx.pq, {
    closeEnrolment: () => {
      ctx.pq.firstEnrolment = null;
    },
    invalidate: jest.fn(),
    evaluate: async () => ({
      enrolment: { id: requestId, root_key_hash: fields.root_key_hash },
    }),
  });
  const reload = async () => {
    if (current.status === "activated") {
      ctx.pq.server = { enrolmentId: requestId, cutoffAt: null };
      return;
    }
    await refresh(ctx, current);
  };
  const post = jest.fn(async (action: ApiE2eePqFirstAction) => {
    current = {
      ...current,
      status: action.action === "acknowledge" ? "waiting" : "activated",
      acknowledged_by: action.actor,
      confirm_after: confirmAfter,
      confirm_challenge: null,
    };
    return state(current);
  });
  ctx.api.actOnPqFirstEnrolment = post;
  await reload();
  expect(local(ctx)).toBe(requestId);
  const actor = { actor: second, requestId };
  await decideFirst(ctx, { action: "acknowledge", ...actor }, reload);
  expect(post).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({
      action: "acknowledge",
      actor: second,
      challenge: notice.challenge,
    })
  );
  now = confirmAfter;
  current = { ...current, status: "ready", confirm_challenge: hex("dd") };
  await reload();
  await decideFirst(ctx, { action: "confirm", ...actor }, reload);
  expect(post).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({
      action: "confirm",
      actor: second,
      challenge: hex("dd"),
    })
  );
  expect(ctx.options.signTypedData).toHaveBeenCalledTimes(2);
  expect(ctx.pq.server?.enrolmentId).toBe(requestId);
});

it.each([
  "primary",
  "no receipt",
  "wrong receipt",
  "wrong key",
  "not eligible",
])(
  "denies a same-device witness before signing for %s but permits cancellation",
  async (reason) => {
    const starter = await setup();
    if (reason !== "no receipt") await submit(starter);
    const actor = reason === "primary" ? wallet : second;
    const ctx = await load(starter.storage, actor);
    const current = {
      ...independent,
      eligible_actors: reason === "not eligible" ? [sibling] : [actor],
      device_key: reason === "wrong key" ? sibling : deviceKey,
      request_id: reason === "wrong receipt" ? previousId : requestId,
    };
    const reload = () => refresh(ctx, current);
    const input = { requestId: current.request_id, actor };
    ctx.api.actOnPqFirstEnrolment = jest.fn(async () =>
      state({ ...current, status: "cancelled" })
    );
    await reload();
    await expect(
      decideFirst(ctx, { action: "acknowledge", ...input }, reload)
    ).rejects.toMatchObject({ code: "E2EE_PQ_UNAVAILABLE" });
    expect(ctx.options.signTypedData).not.toHaveBeenCalled();
    expect(ctx.api.actOnPqFirstEnrolment).not.toHaveBeenCalled();
    await decideFirst(ctx, { action: "cancel", ...input }, reload);
    expect(ctx.pq.firstEnrolment?.request?.status).toBe("cancelled");
  }
);

it("still accepts an independent witness on a different device with no receipt", async () => {
  const observer = await setup(record(sibling));
  const ctx = await load(observer.storage, second);
  const reload = () => refresh(ctx, independent);
  await reload();
  expect(local(ctx)).toBeNull();
  ctx.api.actOnPqFirstEnrolment = jest.fn(async () =>
    state({
      ...independent,
      status: "waiting",
      acknowledged_by: second,
      confirm_after: 172_800_100,
    })
  );
  await decideFirst(
    ctx,
    { action: "acknowledge", actor: second, requestId },
    reload
  );
  expect(ctx.pq.firstEnrolment?.request?.status).toBe("waiting");
});

it("does not post when local proof disappears during a wallet prompt", async () => {
  const starter = await setup();
  await submit(starter);
  const ctx = await load(starter.storage, second);
  const reload = () => refresh(ctx, independent);
  await reload();
  jest.mocked(ctx.options.signTypedData).mockImplementationOnce(async () => {
    await ctx.storage.clearProfile(profileId);
    return "0xab";
  });
  await expect(
    decideFirst(
      ctx,
      { action: "acknowledge", actor: second, requestId },
      reload
    )
  ).rejects.toMatchObject({ code: "E2EE_PQ_UNAVAILABLE" });
  expect(ctx.api.actOnPqFirstEnrolment).not.toHaveBeenCalled();
});

it("does not reopen a request cancelled while its successful POST was in flight", async () => {
  const ctx = await setup();
  ctx.api.requestPqFirstEnrolment = async () => {
    await refresh(ctx, { ...notice, status: "cancelled" });
    return state(notice);
  };
  await submit(ctx);
  expect(ctx.pq.firstEnrolment?.request?.status).toBe("cancelled");
  expect(local(ctx)).toBe(requestId);
});
