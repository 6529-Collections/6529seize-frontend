/**
 * @jest-environment node
 *
 * Integration: real OpenMLS WASM + fake delivery service, fake SLH-DSA
 * signer. Post-quantum device approval, contract v1.6 section 14: a key
 * change that waits for a contact's accept with every device of its owner
 * already in their chat, and a first sighting that can't be judged yet
 * (no post-quantum answer in this run so far, or a record read that
 * failed) in a group's maintenance and in a new chat.
 */
import { seedLegacyRecord } from "./support/legacyPqRecord";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import type { ClaimedPackage } from "@/lib/e2ee/engine/claims";
import type { EngineContext } from "@/lib/e2ee/engine/context";
import { RetryableError } from "@/lib/e2ee/engine/errors";
import { groupChanges } from "@/lib/e2ee/engine/maintenance";
import { trustedPackages } from "@/lib/e2ee/engine/trust";
import { addUser, createWorld, settle, startDevice } from "./support/harness";
import {
  aliceAndBob,
  ctxOf,
  deviceRecord,
  keyOf,
  leafKeys,
  OTHER_SECRET,
} from "./support/pqWorld";

jest.setTimeout(240_000);

/** Forget every pin of `profileId`, as on a device that never saw them. */
function forget(ctx: EngineContext, profileId: string): void {
  const trust = ctx.device?.trust;
  if (!ctx.device || !trust) {
    throw new Error("no trust record");
  }
  const without = <T>(record: Record<string, T>): Record<string, T> =>
    Object.fromEntries(
      Object.entries(record).filter(([key]) => key !== profileId)
    );
  ctx.device.trust = {
    ...trust,
    wallets: without(trust.wallets),
    pqPins: without(trust.pqPins ?? {}),
  };
}

/** The devices `profileId` has listed for "Add device" or an accept. */
const listed = (ctx: EngineContext, profileId: string): string[] =>
  ctx.store
    .getConversations()
    .flatMap((conversation) => conversation.untrustedDevices)
    .filter((device) => device.profileId === profileId)
    .map((device) => device.deviceKey);

describe("E2EE engine: post-quantum device approval, contract v1.6", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("offers the accept of a key signed with a wallet Bob never pinned for Alice while all her devices are in their chat", async () => {
    const world = await createWorld();
    const { alice, a1, a2, bob, g } = await aliceAndBob(world);
    // Alice sets up a laptop with a second wallet of her profile and adds
    // it from her phone: it joins her chats, Bob's DM too.
    const other = privateKeyToAccount(generatePrivateKey());
    world.ds.setWallets("alice", [alice.account.address, other.address]);
    const laptop = await startDevice(world, "alice", other);
    await settle(world);
    const laptopKey = keyOf(laptop);
    await a1.engine.trustDevice(laptopKey);
    await settle(world);
    expect(leafKeys(bob.primary.engine, g)).toContain(laptopKey);

    // She turns protection on from the laptop, with its own wallet.
    const { enrolmentId: id } = await seedLegacyRecord(world, laptop, {
      recoverySecret: OTHER_SECRET,
      keepDeviceKeys: [keyOf(a1), keyOf(a2)],
    });
    await settle(world);
    world.clock.advance(31 * 60_000);
    // Bob's chat list reads her record again in the background.
    leafKeys(bob.primary.engine, g);
    await settle(world);

    // Bob pinned only her first wallet: the key waits for his accept,
    // though no device of hers waits in the chat for a decision.
    const bobCtx = ctxOf(bob.primary);
    expect(bobCtx.device?.trust?.pqPins?.["alice"]).toBeUndefined();
    expect(listed(bobCtx, "alice")).toEqual([]);
    expect(bob.primary.engine.getPqState().needsAccept).toEqual([
      { profileId: "alice", reason: "wallet", enrolmentId: id },
    ]);

    // Accepting it, from the banner keyed on her, pins it.
    await bob.primary.engine.acceptPqKey("alice", id);
    await settle(world);
    expect(bobCtx.device?.trust?.pqPins?.["alice"]?.enrolmentId).toBe(id);
    expect(bob.primary.engine.getPqState().needsAccept).toEqual([]);
  });

  it("lists nothing in a group's maintenance for a first sighting that waits for this run's answer", async () => {
    const world = await createWorld();
    const { alice, bob, g } = await aliceAndBob(world);
    const aliceWallet = alice.account.address.toLowerCase();
    // A device of Alice's that is not in the chat.
    const other = privateKeyToAccount(generatePrivateKey());
    world.ds.setWallets("alice", [alice.account.address, other.address]);
    const x = await startDevice(world, "alice", other);
    await settle(world);
    const xKey = keyOf(x);

    // As right after a reload of a device that never saw Alice, before
    // GET /e2ee/me answered.
    const bobCtx = ctxOf(bob.primary);
    const runtime = bobCtx.store.groups.get(g);
    if (!runtime) {
      throw new Error("no group");
    }
    forget(bobCtx, "alice");
    bobCtx.store.setUntrusted("alice", []);
    const server = bobCtx.pq.server;
    bobCtx.pq.server = undefined;
    const changes = await groupChanges(bobCtx, runtime, {
      onlyOwnAdds: false,
    });
    expect(changes.otherAdds).toEqual([]);
    expect(listed(bobCtx, "alice")).toEqual([]);
    expect(bobCtx.device?.trust?.wallets["alice"]).toBeUndefined();

    // Once it has answered, her first sighting pins her wallet; only then
    // is her device of another wallet listed for "Add device".
    bobCtx.pq.server = server;
    await groupChanges(bobCtx, runtime, { onlyOwnAdds: false });
    expect(bobCtx.device?.trust?.wallets["alice"]).toEqual([aliceWallet]);
    expect(listed(bobCtx, "alice")).toEqual([xKey]);
  });

  it("fails a new chat as retryable when a first-seen person's record read fails, then adds them", async () => {
    const world = await createWorld();
    const { alice, a1 } = await aliceAndBob(world);
    const aliceWallet = alice.account.address.toLowerCase();
    const carol = await addUser(world, "carol");
    await settle(world);
    const carolCtx = ctxOf(carol.primary);
    const packages = [
      { device: deviceRecord(world, keyOf(a1)) },
    ] as unknown as ClaimedPackage[];

    // The read that judges Alice's first sighting fails; the next succeeds.
    const api = carol.primary.options.api;
    const read = api.getProfilePq.bind(api);
    let failures = 1;
    api.getProfilePq = (...args: Parameters<typeof read>) =>
      failures-- > 0 ? Promise.reject(new Error("unavailable")) : read(...args);
    await expect(trustedPackages(carolCtx, packages)).rejects.toBeInstanceOf(
      RetryableError
    );
    expect(carolCtx.device?.trust?.wallets["alice"]).toBeUndefined();

    // Tried again, Alice (not enrolled) is judged and added.
    await expect(trustedPackages(carolCtx, packages)).resolves.toHaveLength(1);
    expect(carolCtx.device?.trust?.wallets["alice"]).toEqual([aliceWallet]);
  });
});
