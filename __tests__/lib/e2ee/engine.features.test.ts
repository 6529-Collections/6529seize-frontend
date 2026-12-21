/**
 * @jest-environment node
 *
 * Integration: real OpenMLS WASM + fake delivery service. Notify hints,
 * attachments, policy, reports, search, notices, stalls, split view,
 * maintenance timers and restarts.
 */
import {
  messageDigest,
  verifyEd25519,
} from "@/tests/support/e2ee/fakeDeliveryService.cjs";

import { base64ToBytes } from "@/lib/e2ee/bytes";
import { STALL_RETRY_MS } from "@/lib/e2ee/engine/maintenance";

import {
  addUser,
  createWorld,
  notices,
  realSleep,
  settle,
  startDevice,
  stopDevice,
  texts,
  type World,
} from "./support/harness";

jest.setTimeout(180_000);

const DAY = 86_400_000;
const SEND_PATH = /^e2ee\/groups\/0x[0-9a-f]+\/messages$/;

/** Lets virtual time run until `done()` or the clock reaches `until`. */
async function runUntil(
  world: World,
  until: number,
  done: () => boolean = () => false
): Promise<void> {
  for (let i = 0; i < 4_000 && !done() && world.clock.now() < until; i += 1) {
    await realSleep(5);
  }
}

async function trio() {
  const world = await createWorld();
  const alice = await addUser(world, "alice");
  const bob = await addUser(world, "bob");
  const carol = await addUser(world, "carol");
  const g = await alice.primary.engine.createConversation({
    profileIds: ["bob", "carol"],
    kind: "group",
    name: "Features",
  });
  await settle(world);
  return {
    world,
    alice,
    bob,
    carol,
    g,
    a: alice.primary.engine,
    b: bob.primary.engine,
    c: carol.primary.engine,
  };
}

describe("E2EE engine: features", () => {
  it("replays polls and named votes in chat order, one ballot per profile", async () => {
    const { world, a, b, c, bob, carol, g } = await trio();
    const bobPhone = await startDevice(world, "bob", bob.account);
    const oldClient = (
      await startDevice(world, "carol", carol.account, { withoutPolls: true })
    ).engine;
    await settle(world);
    await a.createPoll!(g, {
      question: "Which drinks?",
      options: ["Tea", "Coffee"],
      multi: true,
    });
    await settle(world);
    const poll = b.getMessages(g).find((message) => message.poll);
    expect(poll?.text).toBe("Which drinks?");
    const id = poll!.id;
    const opened = b.getConversation(g)!.updatedAt;
    world.clock.advance(1000);
    await b.updatePoll!(g, id, [0, 1]);
    await settle(world);
    expect(b.getConversation(g)!.updatedAt).toBeGreaterThan(opened);
    expect(a.getConversation(g)!.updatedAt).toBe(
      b.getConversation(g)!.updatedAt
    );
    expect(
      a.getMessages(g).find((message) => message.id === id)?.poll?.ballots
    ).toEqual({ bob: { seq: expect.any(Number), options: [0, 1] } });
    await bobPhone.engine.updatePoll!(g, id, [1]);
    await settle(world);
    await expect(b.updatePoll!(g, id, null)).rejects.toMatchObject({
      code: "E2EE_NOT_SENDER",
    });
    const removeCloseFault = world.ds.addFault({
      method: "POST",
      path: SEND_PATH,
      status: 400,
      code: "E2EE_INVALID_INPUT",
      times: 1,
    });
    try {
      await expect(a.updatePoll!(g, id, null)).rejects.toMatchObject({
        code: "E2EE_SEND_FAILED",
      });
      expect(
        a.getMessages(g).find((message) => message.id === id)?.poll?.closed
      ).toBe(false);
    } finally {
      removeCloseFault();
    }
    const voted = a.getConversation(g)!.updatedAt;
    world.clock.advance(1000);
    await a.updatePoll!(g, id, null);
    await settle(world);
    for (const engine of [a, b, c, bobPhone.engine]) {
      expect(engine.getConversation(g)!.updatedAt).toBeGreaterThan(voted);
      expect(
        engine.getMessages(g).find((message) => message.id === id)?.poll
      ).toMatchObject({
        closed: true,
        ballots: { bob: { seq: expect.any(Number), options: [1] } },
      });
    }
    await expect(b.updatePoll!(g, id, [0])).rejects.toMatchObject({
      code: "E2EE_INVALID_INPUT",
    });
    await b.send(g, { text: "The chat still works." });
    await settle(world);
    expect(
      oldClient.getMessages(g).filter((message) => message.undecryptable)
    ).toHaveLength(4);
    expect(texts(oldClient.getMessages(g))).toContain("The chat still works.");
    await oldClient.send(g, { text: "Even from the old client." });
    await settle(world);
    expect(texts(a.getMessages(g))).toContain("Even from the old client.");
  });

  it("counts an intervening ballot after a poll send loses its response", async () => {
    const { world, a, b, c, g } = await trio();
    const handle = world.ds.handle;
    const laggedPage = await handle("GET", `e2ee/groups/${g}/log`, {
      profileId: "alice",
      query: {
        device_key: a.getLocalDeviceKey()!,
        after_seq: "0",
        limit: "200",
      },
    });
    expect(laggedPage.status).toBe(200);

    let finishFirstSend: () => void = () => undefined;
    let firstCommitted: () => void = () => undefined;
    const waitToLoseReply = new Promise<void>((resolve) => {
      finishFirstSend = resolve;
    });
    const committed = new Promise<void>((resolve) => {
      firstCommitted = resolve;
    });
    let sends = 0;
    const spy = jest
      .spyOn(world.ds, "handle")
      .mockImplementation(async (method, path, input) => {
        if (input?.profileId !== "alice") return handle(method, path, input);
        if (method === "GET" && path.endsWith("/log") && sends === 1)
          return laggedPage;
        const response = await handle(method, path, input);
        if (method === "POST" && SEND_PATH.test(path)) {
          sends += 1;
          if (sends === 1) {
            firstCommitted();
            await waitToLoseReply;
            return { status: 503, body: { error: "reply lost", code: null } };
          }
        }
        return response;
      });

    try {
      await a.createPoll!(g, {
        question: "Drink?",
        options: ["Tea", "Coffee"],
        multi: false,
      });
      await committed;
      await b.sync();
      const original = b.getMessages(g).find((message) => message.poll);
      expect(original).toBeDefined();
      await b.updatePoll!(g, original!.id, [0]);
      await b.idle();
      await c.sync();
      expect(
        c.getMessages(g).find((message) => message.id === original!.id)?.poll
          ?.ballots["bob"]?.options
      ).toEqual([0]);
      finishFirstSend();
      await settle(world);
      expect(sends).toBe(2);
      expect(
        a.getMessages(g).find((message) => message.id === original!.id)?.poll
          ?.ballots["bob"]?.options
      ).toEqual([0]);
      expect(
        a.getMessages(g).filter((message) => message.undecryptable)
      ).toEqual([]);
      expect(a.getMessages(g).filter((message) => message.poll)).toHaveLength(
        1
      );
    } finally {
      finishFirstSend();
      spy.mockRestore();
    }
  });

  it("sends content-free notify hints with mention and reply kinds", async () => {
    const { world, a, b, g } = await trio();
    await a.send(g, { text: "plain secret words" });
    await settle(world);
    const first = b
      .getMessages(g)
      .find((m) => m.text === "plain secret words")!;
    await b.send(g, {
      text: "reply secret",
      reply: first.id,
      mentions: ["carol"],
    });
    await settle(world);
    const log = world.ds.state.notifyLog;
    expect(log).toHaveLength(2);
    expect(
      log[0]!.hints.sort((x, y) => x.profile_id.localeCompare(y.profile_id))
    ).toEqual([
      { profile_id: "bob", kind: "message" },
      { profile_id: "carol", kind: "message" },
    ]);
    expect(
      log[1]!.hints.sort((x, y) => x.profile_id.localeCompare(y.profile_id))
    ).toEqual([
      { profile_id: "alice", kind: "reply" },
      { profile_id: "carol", kind: "mention" },
    ]);
    const serialized = JSON.stringify(log);
    expect(serialized).not.toContain("secret");
    expect(
      world.ds.state.wakes.filter((w) => w.reason === "message")
    ).toHaveLength(4);
    expect(a.getConversation(g)?.mentions).toBe(0);
    expect(
      world.users.get("carol")!.primary.engine.getConversation(g)?.mentions
    ).toBe(1);
  });

  it("round-trips an attachment", async () => {
    const { world, a, b, g } = await trio();
    const bytes = new Uint8Array(1_500_000).map((_, i) => i % 256);
    const file = new File([bytes], "photo.png", { type: "image/png" });
    await a.send(g, { text: "see attached", files: [file] });
    await settle(world);
    const message = b.getMessages(g).find((m) => m.text === "see attached")!;
    expect(message.attachments).toEqual([
      {
        blob: expect.stringMatching(/^0x[0-9a-f]{32}$/),
        mime: "image/png",
        size: bytes.length,
        // Images travel under a neutral name, not the picked file's.
        name: "image.png",
      },
    ]);
    expect(JSON.stringify(message)).not.toMatch(/"k"|"n"/);
    const blob = await b.getAttachment(
      g,
      message.id,
      message.attachments[0]!.blob
    );
    expect(blob.type).toBe("image/png");
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes);
  });

  it("refuses attachments while the server switch is off", async () => {
    const { world, a, b, g } = await trio();
    expect(a.getAttachmentsEnabled()).toBe(true);
    world.ds.setAttachmentsEnabled(false);
    // The engine re-reads GET /e2ee/me on its 10-minute maintenance pass.
    world.clock.advance(11 * 60_000);
    await a.sync();
    await settle(world);
    expect(a.getAttachmentsEnabled()).toBe(false);
    const file = new File([new Uint8Array(10)], "photo.png", {
      type: "image/png",
    });
    await expect(
      a.send(g, { text: "with a file", files: [file] })
    ).rejects.toMatchObject({ code: "E2EE_ATTACHMENTS_DISABLED" });
    await a.send(g, { text: "text only" });
    await settle(world);
    expect(
      b.getMessages(g).some((message) => message.text === "text only")
    ).toBe(true);
    expect(world.ds.state["blobs"].size).toBe(0);
  });

  it("refuses DMs to profiles with policy NOBODY or blocks (eligibility and claim)", async () => {
    const world = await createWorld();
    const alice = await addUser(world, "alice");
    await addUser(world, "nobody");
    await addUser(world, "blocker");
    await addUser(world, "blocked");
    await addUser(world, "follower-only");
    world.ds.setDmPolicy("nobody", "NOBODY");
    world.ds.block("blocker", "alice");
    world.ds.block("alice", "blocked");
    world.ds.setDmPolicy("follower-only", "PEOPLE_I_FOLLOW");
    const a = alice.primary.engine;
    await expect(
      a.checkEligibility([
        "nobody",
        "blocker",
        "blocked",
        "follower-only",
        "ghost",
      ])
    ).resolves.toEqual([
      {
        profileId: "nobody",
        status: "POLICY",
        reason: "DM_RECIPIENT_NOT_ACCEPTING",
      },
      // The target's block looks exactly like a closed inbox.
      {
        profileId: "blocker",
        status: "POLICY",
        reason: "DM_RECIPIENT_NOT_ACCEPTING",
      },
      // Only the viewer's own block is reported as BLOCKED.
      {
        profileId: "blocked",
        status: "BLOCKED",
        reason: "DM_SENDER_BLOCKED_RECIPIENT",
      },
      {
        profileId: "follower-only",
        status: "POLICY",
        reason: "DM_RECIPIENT_PEOPLE_I_FOLLOW_ONLY",
      },
      { profileId: "ghost", status: "NO_DEVICES", reason: null },
    ]);
    await expect(
      a.createConversation({ profileIds: ["nobody"], kind: "dm" })
    ).rejects.toThrow("E2EE_POLICY");
    await expect(
      a.createConversation({ profileIds: ["blocker"], kind: "dm" })
    ).rejects.toThrow("E2EE_POLICY");
    await expect(
      a.createConversation({ profileIds: ["blocked"], kind: "dm" })
    ).rejects.toThrow("E2EE_BLOCKED");
    expect(a.getConversations()).toEqual([]);
    world.ds.follow("follower-only", "alice");
    await expect(
      a.createConversation({ profileIds: ["follower-only"], kind: "dm" })
    ).resolves.toMatch(/^0x/);
  });

  it("admits members of the recipient's chosen group (and people they follow)", async () => {
    const world = await createWorld();
    const alice = await addUser(world, "alice");
    await addUser(world, "member-only");
    await addUser(world, "outsider-only");
    await addUser(world, "strict");
    world.ds.setDmGroup("member-only", ["alice"]);
    world.ds.setDmGroup("outsider-only", ["someone-else"]);
    world.ds.setDmGroup("strict", ["someone-else"], false);
    world.ds.follow("strict", "alice");
    const a = alice.primary.engine;
    await expect(
      a.checkEligibility(["member-only", "outsider-only", "strict"])
    ).resolves.toEqual([
      { profileId: "member-only", status: "OK", reason: null },
      {
        profileId: "outsider-only",
        status: "POLICY",
        reason: "DM_RECIPIENT_GROUP_MEMBERS_ONLY",
      },
      {
        profileId: "strict",
        status: "POLICY",
        reason: "DM_RECIPIENT_GROUP_MEMBERS_ONLY",
      },
    ]);
    world.ds.follow("outsider-only", "alice");
    await expect(a.checkEligibility(["outsider-only"])).resolves.toEqual([
      { profileId: "outsider-only", status: "OK", reason: null },
    ]);
    await expect(
      a.createConversation({ profileIds: ["strict"], kind: "dm" })
    ).rejects.toThrow("E2EE_POLICY");
    await expect(
      a.createConversation({ profileIds: ["member-only"], kind: "dm" })
    ).resolves.toMatch(/^0x/);
  });

  it("refuses Welcomes from an inviter the user blocked", async () => {
    const world = await createWorld();
    const alice = await addUser(world, "alice");
    // Bob's client knows he blocked alice; the server-side block is not set,
    // so the server delivers the Welcome and the client must refuse it.
    const bob = await addUser(world, "bob", {
      isBlocked: (id) => id === "alice",
    });
    const g = await alice.primary.engine.createConversation({
      profileIds: ["bob"],
      kind: "dm",
    });
    await settle(world);
    expect(bob.primary.engine.getConversation(g)).toBeNull();
    const bobKey = bob.primary.engine.getThisDevice()!.deviceKey;
    expect(world.ds.state["deliveries"].get(bobKey) ?? []).toEqual([]);
  });

  it("reports a message with a payload the server can verify", async () => {
    const { world, a, b, g } = await trio();
    await a.send(g, { text: "report me" });
    await settle(world);
    const message = b.getMessages(g).find((m) => m.text === "report me")!;
    await b.report(g, message.id, "CREDIBLE_THREAT_OF_VIOLENCE", "notes");
    const [report] = world.ds.state.reports;
    expect(report).toMatchObject({
      verified: true,
      sender_profile_id: "alice",
      reason: "CREDIBLE_THREAT_OF_VIOLENCE",
    });
    const body = base64ToBytes(report!.body);
    expect(JSON.parse(new TextDecoder().decode(body))).toMatchObject({
      t: "msg",
      text: "report me",
    });
    expect(messageDigest(g, a.getConversation(g)!.epoch, body)).toMatch(/^0x/);
    expect(
      verifyEd25519(
        "0x" + "00".repeat(32),
        "0x" + "00".repeat(32),
        "0x" + "00".repeat(64)
      )
    ).toBe(false);
  });

  it("reports an edited message as its signed edit, the original only on request", async () => {
    const { world, a, b, g } = await trio();
    await a.send(g, { text: "see you at noon" });
    await settle(world);
    const sent = b.getMessages(g).find((m) => m.text === "see you at noon")!;
    await a.edit(g, sent.id, "a threat edited in");
    await settle(world);
    expect(b.getMessages(g).find((m) => m.id === sent.id)!.text).toBe(
      "a threat edited in"
    );
    expect(await b.reportPreview(g, sent.id)).toEqual({
      latest: { text: "a threat edited in", attachmentNames: [] },
      original: { text: "see you at noon", attachmentNames: [] },
    });

    const decode = (body: string) =>
      JSON.parse(new TextDecoder().decode(base64ToBytes(body)));
    await b.report(g, sent.id, "CREDIBLE_THREAT_OF_VIOLENCE");
    expect(world.ds.state.reports).toHaveLength(1);
    const [latest] = world.ds.state.reports;
    expect(latest).toMatchObject({
      verified: true,
      sender_profile_id: "alice",
    });
    expect(decode(latest!.body)).toMatchObject({
      t: "edit",
      target: sent.id,
      text: "a threat edited in",
    });

    await b.report(g, sent.id, "CREDIBLE_THREAT_OF_VIOLENCE", undefined, {
      includeOriginal: true,
    });
    const [, edited, original] = world.ds.state.reports;
    expect(decode(edited!.body)).toMatchObject({ t: "edit" });
    expect(original).toMatchObject({ verified: true });
    expect(decode(original!.body)).toMatchObject({
      t: "msg",
      text: "see you at noon",
    });
  });

  it("searches locally", async () => {
    const { world, a, b, g } = await trio();
    await a.send(g, { text: "The quick brown fox" });
    await b.send(g, { text: "lazy dog" });
    await settle(world);
    expect((await b.search("QUICK")).map((m) => m.text)).toEqual([
      "The quick brown fox",
    ]);
    expect((await b.search("dog", g)).map((m) => m.text)).toEqual(["lazy dog"]);
    expect(await b.search("nothing")).toEqual([]);
    const searchRequests = world.ds.state.requests.filter((r) =>
      r.path.includes("search")
    );
    expect(searchRequests).toEqual([]);
  });

  it("shows joined, left, removed and device notices", async () => {
    const { world, alice, a, b, g } = await trio();
    await addUser(world, "dave");
    await a.addMembers(g, ["dave"]);
    await settle(world);
    await world.users.get("dave")!.primary.engine.leave(g);
    await settle(world);
    await a.removeMember(g, "carol");
    await settle(world);
    const laptop = await startDevice(world, "alice", alice.account);
    alice.devices.push(laptop);
    await settle(world);
    expect(notices(b.getMessages(g))).toEqual([
      "created",
      "joined",
      "left",
      "removed",
      "device_added",
    ]);
  });

  it("raises the delayed banner after 20 s of failing commits, then recovers", async () => {
    const { world, alice, a, b, c, g } = await trio();
    const laptop = await startDevice(world, "alice", alice.account);
    alice.devices.push(laptop);
    await settle(world);
    // Revoke alice's laptop directly at the server: every member now owes a
    // STRICT removal before sending (8.3).
    await laptop.engine.revokeDevice(laptop.engine.getThisDevice()!.deviceKey);
    const removeFault = world.ds.addFault({
      method: "POST",
      path: /\/entries$/,
      status: 500,
      times: -1,
    });
    const start = world.clock.now();
    await b.send(g, { text: "blocked until the change goes through" });
    expect(world.clock.now() - start).toBeGreaterThanOrEqual(20_000);
    expect(b.getConversation(g)).toMatchObject({
      delayed: true,
      delayedReason: "commit",
    });
    expect(b.getMessages(g).at(-1)).toMatchObject({ pending: true });
    removeFault();
    await settle(world);
    expect(b.getConversation(g)).toMatchObject({
      delayed: false,
      delayedReason: null,
    });
    expect(texts(c.getMessages(g))).toEqual([
      "blocked until the change goes through",
    ]);
    expect(texts(a.getMessages(g))).toEqual([
      "blocked until the change goes through",
    ]);
  });

  it("raises the delayed banner after 20 s of failing sends with nothing to commit, then recovers", async () => {
    const { world, a, b, c, g } = await trio();
    const bobCalls = (method: string, tail: RegExp) =>
      world.ds.state.requests.filter(
        (r) => r.profileId === "bob" && r.method === method && tail.test(r.path)
      ).length;
    const sends = () => bobCalls("POST", /\/messages$/);
    const commits = () => bobCalls("POST", /\/entries$/);
    // Only the send fails; catch-up and commits keep working.
    const removeFault = world.ds.addFault({
      method: "POST",
      path: SEND_PATH,
      status: 503,
      times: -1,
    });
    const commitsBefore = commits();
    const start = world.clock.now();
    const stop = { done: false, at: 0, sends: 0 };
    const sending = b.send(g, { text: "held by a failing send" }).then(() => {
      Object.assign(stop, {
        done: true,
        at: world.clock.now(),
        sends: sends(),
      });
    });
    // Every retry runs an empty commit pass before the send. That pass used
    // to reset the stall clock, so this flush retried forever.
    await runUntil(world, start + 60_000, () => stop.done);
    const stoppedInTime = stop.done;
    if (!stoppedInTime) {
      // Release the endless loop so the failure below does not leak it.
      removeFault();
      await sending;
    }
    expect(stoppedInTime).toBe(true);
    expect(stop.at - start).toBeGreaterThanOrEqual(20_000);
    expect(stop.at - start).toBeLessThan(20_000 + 2 * STALL_RETRY_MS);
    expect(stop.sends).toBeGreaterThan(1);
    expect(commits()).toBe(commitsBefore);
    expect(b.getConversation(g)).toMatchObject({
      delayed: true,
      delayedReason: "send",
    });
    expect(b.getMessages(g).at(-1)).toMatchObject({ pending: true });

    // The armed retry takes over: each one runs maintenance (an empty commit)
    // and then a single send, without restarting the 20 s clock.
    await runUntil(world, stop.at + 3 * STALL_RETRY_MS);
    const retries = Math.floor((world.clock.now() - stop.at) / STALL_RETRY_MS);
    const retrySends = sends() - stop.sends;
    expect(retries).toBeGreaterThanOrEqual(3);
    expect(retrySends).toBeGreaterThanOrEqual(retries - 1);
    expect(retrySends).toBeLessThanOrEqual(retries);
    expect(commits()).toBe(commitsBefore);
    expect(b.getConversation(g)?.delayed).toBe(true);

    removeFault();
    await settle(world);
    expect(b.getConversation(g)).toMatchObject({
      delayed: false,
      delayedReason: null,
    });
    expect(b.getMessages(g).at(-1)).toMatchObject({ pending: false });
    expect(texts(c.getMessages(g))).toEqual(["held by a failing send"]);
    expect(texts(a.getMessages(g))).toEqual(["held by a failing send"]);
  });

  it("reports a stuck commit over a failing send, then the send once the commit goes through", async () => {
    const { world, alice, b, c, g } = await trio();
    const laptop = await startDevice(world, "alice", alice.account);
    alice.devices.push(laptop);
    await settle(world);
    const removeSendFault = world.ds.addFault({
      method: "POST",
      path: SEND_PATH,
      status: 503,
      times: -1,
    });
    await b.send(g, { text: "held by both" });
    expect(b.getConversation(g)).toMatchObject({
      delayed: true,
      delayedReason: "send",
    });

    // A required change (removing a revoked device) now cannot commit either.
    const removeCommitFault = world.ds.addFault({
      method: "POST",
      path: /\/entries$/,
      status: 500,
      times: -1,
    });
    await laptop.engine.revokeDevice(laptop.engine.getThisDevice()!.deviceKey);
    const reason = () => b.getConversation(g)?.delayedReason;
    await runUntil(
      world,
      world.clock.now() + 60_000,
      () => reason() === "commit"
    );
    expect(b.getConversation(g)).toMatchObject({
      delayed: true,
      delayedReason: "commit",
    });

    // The change goes through; only the send still fails.
    removeCommitFault();
    await runUntil(
      world,
      world.clock.now() + 60_000,
      () => reason() === "send"
    );
    expect(b.getConversation(g)).toMatchObject({
      delayed: true,
      delayedReason: "send",
    });

    removeSendFault();
    await settle(world);
    expect(b.getConversation(g)).toMatchObject({
      delayed: false,
      delayedReason: null,
    });
    expect(texts(c.getMessages(g))).toEqual(["held by both"]);
  });

  it("clears the delayed banner when a failing send turns out to have landed", async () => {
    const { world, a, b, c, g } = await trio();
    const removeFault = world.ds.addFault({
      method: "POST",
      path: SEND_PATH,
      status: 503,
      times: -1,
    });
    await b.send(g, { text: "landed despite the error" });
    expect(b.getConversation(g)?.delayed).toBe(true);
    removeFault();
    // The next send is stored but its reply is lost, so bob only finds it
    // in the log: the outbox empties outside the send loop.
    let lostReplies = 1;
    const handle = world.ds.handle;
    const spy = jest
      .spyOn(world.ds, "handle")
      .mockImplementation(async (method, path, input) => {
        const response = await handle(method, path, input);
        if (
          lostReplies > 0 &&
          input?.profileId === "bob" &&
          method === "POST" &&
          /\/messages$/.test(path) &&
          response.status < 400
        ) {
          lostReplies -= 1;
          return { status: 503, body: { error: "fault", code: null } };
        }
        return response;
      });
    try {
      await settle(world);
    } finally {
      spy.mockRestore();
    }
    expect(lostReplies).toBe(0);
    expect(b.getConversation(g)?.delayed).toBe(false);
    expect(b.getMessages(g).at(-1)).toMatchObject({ pending: false });
    expect(texts(c.getMessages(g))).toEqual(["landed despite the error"]);
    expect(texts(a.getMessages(g))).toEqual(["landed despite the error"]);
  });

  it("raises the split-view alarm for a forged epoch_fp", async () => {
    const { world, a, b, g } = await trio();
    world.ds.setTamper((item, context) =>
      item.type === "message" && context.profileId === "bob"
        ? { ...item, epoch_fp: "0123456789abcdef" }
        : item
    );
    await a.send(g, { text: "forged fp" });
    await settle(world);
    expect(b.getConversation(g)?.splitView).toBe(true);
    expect(a.getConversation(g)?.splitView).toBe(false);
  });

  it("pauses an INVALID group and restarts with the same people", async () => {
    const { world, a, b, c, g } = await trio();
    // Corrupt the next entry for bob only: the declared values no longer
    // match what MLS derives, so bob must refuse it.
    world.ds.setTamper((item, context) =>
      item.type === "entry" && context.profileId === "bob"
        ? { ...item, epoch_commitment: `0x${"11".repeat(32)}` }
        : item
    );
    await a.rename(g, "tampered");
    await settle(world);
    expect(b.getConversation(g)?.status).toBe("invalid");
    await expect(b.send(g, { text: "x" })).rejects.toThrow(
      "E2EE_CONVERSATION_INACTIVE"
    );
    world.ds.setTamper(null);
    const fresh = await b.restart(g);
    await settle(world);
    expect(fresh).not.toBe(g);
    expect(
      a
        .getConversation(fresh)
        ?.members.map((m) => m.profileId)
        .sort()
    ).toEqual(["alice", "bob", "carol"]);
    expect(c.getConversation(fresh)?.status).toBe("active");
  });

  it("keeps the inbox order and dates through local and remote key refreshes", async () => {
    const { world, a, b, g, bob } = await trio();
    await a.send(g, { text: "older exchange" });
    await settle(world);
    const before = b.getConversation(g)!;
    world.clock.advance(13 * DAY);
    const recent = await b.createConversation({
      profileIds: ["alice"],
      kind: "dm",
    });
    await b.send(recent, { text: "recent exchange" });
    await settle(world);
    world.clock.advance(2 * DAY);
    await settle(world);
    for (const engine of [a, b]) {
      expect(engine.getConversations().map((row) => row.g)).toEqual([
        recent,
        g,
      ]);
      expect(engine.getConversation(g)?.updatedAt).toBe(before.updatedAt);
      expect(engine.getConversation(g)?.lastMessage?.text).toBe(
        "older exchange"
      );
      expect(engine.getMessages(g).at(-1)?.notice?.type).toBe(
        "safety_code_changed"
      );
    }
    expect(b.getConversation(g)?.unread).toBe(before.unread);
    expect(b.getConversation(g)?.safetyCode).not.toBe(before.safetyCode);

    // Simulate a device upgrading after an old client saved the notice's date.
    stopDevice(world, bob.primary);
    const { storage } = bob.primary;
    const saved = (await storage.listGroups("bob")).find((row) => row.g === g)!;
    expect(saved.updatedAt).toBeGreaterThan(before.updatedAt);
    expect(saved.lastActivityAt).toBe(before.updatedAt);
    delete saved.lastActivityAt;
    await storage.writeBatch("bob", { groups: [saved] });
    const { engine } = await startDevice(world, "bob", bob.account, {
      storage,
    });
    expect(engine.getConversations().map((row) => row.g)).toEqual([recent, g]);
    expect(engine.getConversation(g)?.updatedAt).toBe(before.updatedAt);
    await a.send(g, { text: "back again" });
    await settle(world);
    expect(engine.getConversations()[0]).toMatchObject({
      g,
      lastMessage: { text: "back again" },
    });
    const refreshed = (await storage.listGroups("bob")).find(
      (row) => row.g === g
    )!;
    expect(refreshed.lastActivityAt).toBe(engine.getConversation(g)?.updatedAt);
    expect(refreshed.lastActivityAt).toBeGreaterThan(before.updatedAt);
  });

  it("self-updates every 14 days and evicts devices idle for 60 days", async () => {
    const { world, a, b, c, g } = await trio();
    const epoch = a.getConversation(g)!.epoch;
    const activity = a.getConversation(g)!.updatedAt;
    world.clock.advance(15 * DAY);
    await settle(world);
    // Every member self-updated once.
    expect(a.getConversation(g)!.epoch).toBeGreaterThanOrEqual(epoch + 3);
    expect(
      notices(b.getMessages(g)).filter((n) => n === "safety_code_changed")
        .length
    ).toBeGreaterThanOrEqual(1);

    // Carol's device goes quiet; after 60 days the others remove it.
    const carolDevice = world.devices.find((d) => d.engine === c)!;
    stopDevice(world, carolDevice);
    // Online devices keep self-updating every 14 days, so only carol idles.
    for (let step = 0; step < 5; step += 1) {
      world.clock.advance(13 * DAY);
      await settle(world);
    }
    for (const engine of [a, b]) {
      expect(engine.getConversation(g)?.updatedAt).toBe(activity);
      expect(
        engine
          .getConversation(g)!
          .members.map((m) => m.profileId)
          .sort()
      ).toEqual(["alice", "bob"]);
    }
  });

  it("restores from storage after a reload and keeps working", async () => {
    const { world, bob, a, g } = await trio();
    await a.send(g, { text: "before reload" });
    await settle(world);
    stopDevice(world, bob.primary);
    const reloaded = await startDevice(world, "bob", bob.account, {
      storage: bob.primary.storage,
    });
    expect(reloaded.engine.getStatus()).toBe("ready");
    expect(reloaded.signCalls).toBe(0);
    // Startup restores summaries; opening reads only the newest local page.
    await reloaded.engine.loadHistory?.(g);
    expect(texts(reloaded.engine.getMessages(g))).toEqual(["before reload"]);
    await a.send(g, { text: "after reload" });
    await settle(world);
    expect(texts(reloaded.engine.getMessages(g))).toEqual([
      "before reload",
      "after reload",
    ]);
    await reloaded.engine.send(g, { text: "bob is back" });
    await settle(world);
    expect(texts(a.getMessages(g))).toContain("bob is back");
  });
});
