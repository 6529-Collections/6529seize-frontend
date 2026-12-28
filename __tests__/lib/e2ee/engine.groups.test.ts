/**
 * @jest-environment node
 *
 * Integration: real OpenMLS WASM + fake delivery service. Groups.
 */
import { E2eeApiError } from "@/lib/e2ee/api-errors";
import {
  addDevice,
  addUser,
  createWorld,
  notices,
  settle,
  stopDevice,
  texts,
  type TestUser,
  type World,
} from "./support/harness";

jest.setTimeout(300_000);

async function users(
  world: World,
  count: number,
  prefix = "u"
): Promise<TestUser[]> {
  const out: TestUser[] = [];
  for (let index = 0; index < count; index += 1) {
    out.push(await addUser(world, `${prefix}${index}`));
  }
  return out;
}

const profileIds = (list: TestUser[]) => list.map((user) => user.profileId);

async function groupRoundTrip(size: number): Promise<void> {
  const world = await createWorld();
  const members = await users(world, size);
  const [owner, ...rest] = members;
  const g = await owner!.primary.engine.createConversation({
    profileIds: profileIds(rest),
    kind: "group",
    name: `Group of ${size}`,
  });
  await settle(world);
  for (const member of members) {
    expect(member.primary.engine.getConversation(g)).toMatchObject({
      kind: "group",
      name: `Group of ${size}`,
      status: "active",
      epoch: owner!.primary.engine.getConversation(g)!.epoch,
    });
    expect(member.primary.engine.getConversation(g)!.members).toHaveLength(
      size
    );
  }
  await rest
    .at(-1)!
    .primary.engine.send(g, { text: `hello from the last of ${size}` });
  await settle(world);
  for (const member of members) {
    expect(texts(member.primary.engine.getMessages(g))).toEqual([
      `hello from the last of ${size}`,
    ]);
  }
}

describe("E2EE engine: groups", () => {
  it("does not create a strict group when a selected recipient cannot join", async () => {
    const world = await createWorld();
    const [alice, bob] = await users(world, 2, "strict");
    const engine = alice!.primary.engine;
    await expect(
      engine.createConversation({
        profileIds: [bob!.profileId, "no-device"],
        kind: "group",
        requireAllRecipients: true,
      })
    ).rejects.toThrow("E2EE_NO_DEVICES");
    expect(engine.getConversations()).toEqual([]);
    await settle(world);
    expect(bob!.primary.engine.getConversations()).toEqual([]);
  });

  it("publishes the actor's own change notices to a subscribed timeline", async () => {
    const world = await createWorld();
    const [alice, bob, carol] = await users(world, 3, "n");
    const a = alice!.primary.engine;
    const g = await a.createConversation({
      profileIds: ["n1"],
      kind: "group",
      name: "Before",
    });
    await settle(world);
    // Like the UI: every store notification re-reads the timeline snapshot.
    const unsubscribe = a.subscribe(() => {
      a.getMessages(g);
    });
    await a.rename(g, "After");
    await Promise.resolve();
    expect(notices(a.getMessages(g))).toEqual(["created", "renamed"]);
    await a.addMembers(g, [carol!.profileId]);
    await Promise.resolve();
    expect(notices(a.getMessages(g))).toEqual(["created", "renamed", "joined"]);
    unsubscribe();
    await settle(world);
    expect(notices(bob!.primary.engine.getMessages(g))).toEqual([
      "created",
      "renamed",
      "joined",
    ]);
  });

  it("3 members: rename, add, remove, leave, with notices", async () => {
    const world = await createWorld();
    const [alice, bob, carol, dave] = await users(world, 4, "p");
    const a = alice!.primary.engine;
    const g = await a.createConversation({
      profileIds: ["p1", "p2"],
      kind: "group",
      name: "Trio",
    });
    await settle(world);
    const b = bob!.primary.engine;
    const c = carol!.primary.engine;
    expect(notices(b.getMessages(g))).toEqual(["created"]);

    const created = b.getConversation(g)!.updatedAt;
    world.clock.advance(1000);
    await a.rename(g, "Renamed");
    await settle(world);
    const renamed = b.getConversation(g)!.updatedAt;
    expect(renamed).toBeGreaterThan(created);
    expect(b.getConversation(g)?.name).toBe("Renamed");
    expect(b.getMessages(g).at(-1)?.notice).toMatchObject({
      type: "renamed",
      detail: "Renamed",
    });
    await expect(b.rename(g, "not admin")).rejects.toThrow("E2EE_NOT_ADMIN");

    world.clock.advance(1000);
    await a.setAdmin(g, "p1", true);
    await settle(world);
    expect(c.getConversation(g)?.admins).toEqual(["p0", "p1"]);
    const promoted = c.getConversation(g)!.updatedAt;
    expect(promoted).toBeGreaterThan(renamed);

    world.clock.advance(1000);
    const eligibility = await b.addMembers(g, ["p3"]);
    expect(eligibility).toEqual([{ profileId: "p3", status: "OK" }]);
    await settle(world);
    const d = dave!.primary.engine;
    expect(d.getConversation(g)).toMatchObject({
      status: "active",
      name: "Renamed",
    });
    expect(notices(c.getMessages(g))).toContain("joined");

    const invited = d.getConversation(g)!.updatedAt;
    expect(invited).toBeGreaterThan(promoted);
    expect(b.getConversation(g)!.updatedAt).toBe(invited);
    world.clock.advance(1000);
    await a.removeMember(g, "p2");
    await settle(world);
    expect(a.getConversation(g)!.updatedAt).toBeGreaterThan(invited);
    expect(b.getConversation(g)!.updatedAt).toBe(
      a.getConversation(g)!.updatedAt
    );
    expect(c.getConversation(g)?.status).toBe("removed");
    expect(
      b
        .getConversation(g)
        ?.members.map((m) => m.profileId)
        .sort()
    ).toEqual(["p0", "p1", "p3"]);
    expect(b.getMessages(g).at(-1)?.notice).toMatchObject({
      type: "removed",
      actorProfileId: "p0",
      targetProfileIds: ["p2"],
    });

    await d.leave(g);
    expect(d.getConversation(g)?.status).toBe("left");
    await settle(world);
    expect(
      b
        .getConversation(g)
        ?.members.map((m) => m.profileId)
        .sort()
    ).toEqual(["p0", "p1"]);
    expect(notices(b.getMessages(g))).toContain("left");

    await b.send(g, { text: "after the changes" });
    await settle(world);
    expect(texts(a.getMessages(g))).toEqual(["after the changes"]);
    expect(texts(c.getMessages(g))).toEqual([]);
    expect(texts(d.getMessages(g))).toEqual([]);
  });

  it("discards a pending invitation if membership ends before the roster arrives", async () => {
    const world = await createWorld();
    const [alice, bob, carol] = await users(world, 3);
    const admin = alice!.primary.engine;
    const guest = carol!.primary;
    const g = await admin.createConversation({
      profileIds: [bob!.profileId],
      kind: "group",
      name: null,
    });
    await settle(world);
    const saved = async () =>
      (await guest.storage.listGroups(carol!.profileId)).find((r) => r.g === g);
    jest
      .spyOn(guest.options.api, "getGroup")
      .mockRejectedValueOnce(new Error("offline"));
    let pendingAt: number | undefined;
    const log = jest
      .spyOn(guest.options.api, "getLog")
      .mockImplementationOnce(async () => {
        pendingAt = (await saved())?.pendingInvitation?.at;
        throw new E2eeApiError({
          status: 404,
          code: "E2EE_NOT_MEMBER",
          message: "Membership ended",
        });
      });
    await admin.addMembers(g, [carol!.profileId]);
    await settle(world);
    expect(pendingAt).toBe(admin.getConversation(g)!.updatedAt);
    expect(guest.engine.getConversation(g)).toMatchObject({
      status: "removed",
      updatedAt: 0,
    });
    const removed = await saved();
    expect(removed?.status).toBe("removed");
    expect(removed?.pendingInvitation).toBeUndefined();
    await guest.engine.sync();
    expect(log).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    "dates an invitation when the roster identifies an unknown device as another member's (delayed roster %s)",
    async (delayed) => {
      const world = await createWorld();
      const [alice, bob, carol] = await users(world, 3);
      const admin = alice!.primary.engine;
      const guest = carol!.primary;
      const g = await admin.createConversation({
        profileIds: [bob!.profileId],
        kind: "group",
        name: null,
      });
      await settle(world);
      const unavailable = bob!.primary.engine.getThisDevice()!.deviceKey;
      if (delayed) {
        jest
          .spyOn(guest.options.api, "getGroup")
          .mockRejectedValueOnce(new Error("offline"));
      }
      const getDevice = guest.options.api.getDevice.bind(guest.options.api);
      let failedLookups = 0;
      const lookup = jest
        .spyOn(guest.options.api, "getDevice")
        .mockImplementation(async (key, signal) => {
          if (key === unavailable) {
            failedLookups += 1;
            throw new E2eeApiError({ status: 404, message: "Unknown device" });
          }
          return getDevice(key, signal);
        });
      world.clock.advance(1000);
      await admin.addMembers(g, [guest.profileId]);
      const invited = admin.getConversation(g)!.updatedAt;
      await guest.engine.sync();
      lookup.mockRestore();
      expect(failedLookups).toBeGreaterThan(0);
      expect(guest.engine.getConversation(g)?.updatedAt).toBe(invited);
    }
  );

  it("dates a two-device invitation after a roster outage and a new invitation after removal", async () => {
    const world = await createWorld();
    const [alice, bob, carol] = await users(world, 3);
    const admin = alice!.primary.engine;
    const invitee = carol!.primary.engine;
    const sibling = await addDevice(world, carol!);
    const g = await admin.createConversation({
      profileIds: [bob!.profileId],
      kind: "group",
      name: null,
    });
    await settle(world);
    const roster = jest
      .spyOn(carol!.primary.options.api, "getGroup")
      .mockRejectedValueOnce(new Error("offline"));
    world.clock.advance(1000);
    await admin.addMembers(g, [carol!.profileId]);
    await settle(world);
    expect(roster).toHaveBeenCalledWith(g, expect.any(String));
    roster.mockRestore();
    const invited = admin.getConversation(g)!.updatedAt;
    expect(invitee.getConversation(g)?.updatedAt).toBe(invited);
    expect(sibling.engine.getConversation(g)?.updatedAt).toBe(invited);

    await admin.removeMember(g, carol!.profileId);
    await settle(world);
    expect(invitee.getConversation(g)?.status).toBe("removed");
    world.clock.advance(1000);
    await admin.addMembers(g, [carol!.profileId]);
    await settle(world);
    const reinvited = admin.getConversation(g)!.updatedAt;
    expect(reinvited).toBeGreaterThan(invited);
    expect(invitee.getConversation(g)).toMatchObject({
      status: "active",
      updatedAt: reinvited,
    });
  });

  it.each([true, false])(
    "dates a renewed invitation after a restore only with evidence for every invited device (sibling present %s)",
    async (siblingPresent) => {
      const world = await createWorld();
      const [alice, bob, carol] = await users(world, 3);
      const admin = alice!.primary.engine;
      const guest = carol!;
      const g = await admin.createConversation({
        profileIds: [bob!.profileId, guest.profileId],
        kind: "group",
        name: null,
      });
      await settle(world);
      const history = await guest.primary.engine.backupHistory();
      const original = guest.primary.engine.getConversation(g)!.updatedAt;
      await admin.removeMember(g, guest.profileId);
      await settle(world);
      stopDevice(world, guest.primary);
      const fresh = await addDevice(world, guest);
      await fresh.engine.importBackupHistory(history);
      expect(fresh.engine.getConversation(g)).toMatchObject({
        status: "restored",
        updatedAt: original,
      });

      // A later device doesn't change the invitation. If an original device
      // is missing, its join epoch is unknown and this could be a device add.
      const api = fresh.options.api;
      const lookup = api.getGroup.bind(api);
      let invitedDevices = 0;
      const roster = jest
        .spyOn(api, "getGroup")
        .mockImplementationOnce(async (...args) => {
          const current = await lookup(...args);
          invitedDevices = current.roster.filter(
            (device) => device.profile_id === guest.profileId
          ).length;
          return {
            ...current,
            epoch: current.epoch + 2,
            roster: [
              ...current.roster.filter(
                (device) =>
                  siblingPresent ||
                  device.profile_id !== guest.profileId ||
                  device.device_key === args[1]
              ),
              {
                device_key: "later",
                profile_id: guest.profileId,
                joined_epoch: current.epoch + 2,
              },
            ],
          };
        });
      world.clock.advance(1000);
      await admin.addMembers(g, [guest.profileId]);
      await settle(world);
      expect(roster).toHaveBeenCalledWith(g, expect.any(String));
      roster.mockRestore();
      expect(invitedDevices).toBe(2);
      const invited = admin.getConversation(g)!.updatedAt;
      expect(invited).toBeGreaterThan(original);
      expect(fresh.engine.getConversation(g)).toMatchObject({
        status: "active",
        updatedAt: siblingPresent ? invited : original,
      });
    }
  );

  it("removed members cannot read later messages; new members cannot read earlier ones", async () => {
    const world = await createWorld();
    const [alice, bob, carol] = await users(world, 3, "q");
    const a = alice!.primary.engine;
    const g = await a.createConversation({
      profileIds: ["q1"],
      kind: "group",
      name: null,
    });
    await settle(world);
    await a.send(g, { text: "before carol" });
    await settle(world);
    await a.addMembers(g, ["q2"]);
    await settle(world);
    const c = carol!.primary.engine;
    expect(texts(c.getMessages(g))).toEqual([]);
    await a.send(g, { text: "with carol" });
    await settle(world);
    expect(texts(c.getMessages(g))).toEqual(["with carol"]);

    await a.removeMember(g, "q1");
    await settle(world);
    await a.send(g, { text: "after bob" });
    await settle(world);
    expect(texts(bob!.primary.engine.getMessages(g))).toEqual([
      "before carol",
      "with carol",
    ]);
    expect(texts(c.getMessages(g))).toEqual(["with carol", "after bob"]);
    // The delivery service no longer serves bob anything new.
    const bobLog = world.ds.state.requests.filter(
      (r) => r.profileId === "q1"
    ).length;
    expect(bobLog).toBeGreaterThan(0);
  });

  it("15 members", async () => {
    await groupRoundTrip(15);
  });

  it("30 members", async () => {
    await groupRoundTrip(30);
  });

  const slow = process.env["E2EE_SLOW"] === "1" ? it : it.skip;
  slow("87 members (slow; E2EE_SLOW=1)", async () => {
    await groupRoundTrip(87);
  });

  it("concurrent commits from two members converge", async () => {
    const world = await createWorld();
    const [alice, bob, carol, dave] = await users(world, 4, "r");
    const a = alice!.primary.engine;
    const g = await a.createConversation({
      profileIds: ["r1", "r2"],
      kind: "group",
      name: "Race",
    });
    await a.setAdmin(g, "r1", true);
    await settle(world);
    const b = bob!.primary.engine;
    // Both admins change the group at the same epoch without syncing first.
    const gate = world.ds.hold(/\/entries$/);
    const racing = Promise.all([
      a.rename(g, "Alice's name"),
      b.addMembers(g, ["r3"]),
    ]);
    while (gate.waiting() < 2) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    gate.release();
    await racing;
    await settle(world);
    const conflicts = world.ds.state.requests.filter(
      (r) => r.path.endsWith("/entries") && r.code === "E2EE_EPOCH_CONFLICT"
    );
    expect(conflicts.length).toBeGreaterThan(0);
    const views = [alice, bob, carol, dave].map((user) =>
      user!.primary.engine.getConversation(g)
    );
    for (const view of views) {
      expect(view).toMatchObject({
        status: "active",
        name: "Alice's name",
        epoch: views[0]!.epoch,
      });
      expect(view!.members).toHaveLength(4);
      expect(view!.safetyCode).toBe(views[0]!.safetyCode);
    }
  });
});
