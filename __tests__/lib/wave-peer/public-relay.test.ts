/** @jest-environment node */
import type { PeerAccount } from "@/lib/wave-peer/public-account";
import type { PeerView } from "@/lib/wave-peer/public-head";
import { openPeerRelay } from "@/lib/wave-peer/public-relay";
import { peerDigest } from "@/lib/wave-peer/public-installation";
import { clock, postingProfile, publicFixture, route } from "./public-fixture";

const original = Object.getOwnPropertyDescriptor(globalThis, "WebSocket");
afterEach(() => {
  if (original) Object.defineProperty(globalThis, "WebSocket", original);
  else Reflect.deleteProperty(globalThis, "WebSocket");
});

const ticket = peerDigest("synthetic read");
const publication = peerDigest("synthetic publication");

function setup() {
  let active = true;
  let eligible = true;
  const sent: string[] = [];
  let next = Promise.withResolvers<void>();
  const sockets: Connection[] = [];
  class Connection {
    static readonly OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    readonly close = jest.fn(() => {
      this.readyState = 3;
    });
    onopen: (() => void) | null = null;
    onclose: (() => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    constructor(readonly url: string) {
      sockets.push(this);
    }
    send(payload: string) {
      sent.push(payload);
      next.resolve();
    }
    deliver(data: unknown) {
      this.onmessage?.({ data: JSON.stringify(data) });
    }
  }
  Object.defineProperty(globalThis, "WebSocket", {
    configurable: true,
    value: Connection,
  });
  const life = new AbortController();
  const account: PeerAccount = {
    route,
    viewer: { profileId: postingProfile, address: "0x" + "3c".repeat(20) },
    origin: "6529.io",
    signal: life.signal,
    until: clock + 60_000,
    current: () => active && !life.signal.aborted,
    close: () => life.abort(),
    request: jest.fn().mockResolvedValue({ ticket }),
  };
  const view: PeerView = {
    ...route,
    generation: 1,
    revision: 3,
    observedAtMs: clock,
    validUntilMs: clock + 60_000,
    size: 1,
    current: account.current,
    watch: () => () => undefined,
    includes: () => false,
    resolvePrincipal: () => null,
  };
  const lost = jest.fn();
  const receive = jest.fn();
  const relay = openPeerRelay(
    account,
    life.signal,
    receive,
    lost,
    () => eligible
  );
  const channel = sockets[0];
  if (!channel) throw new Error("No relay");
  channel.onopen?.();
  const admit = async (
    revision = 4,
    generation = 1,
    permission: PeerView = view
  ) => {
    next = Promise.withResolvers<void>();
    const ok = relay.authorize(permission);
    await Promise.race([next.promise, ok]);
    channel.deliver({ t: "READY", generation, revision });
    return ok;
  };
  return {
    lost,
    receive,
    sent,
    relay,
    channel,
    account,
    admit,
    view,
    revoke: () => {
      eligible = false;
    },
    waitForSend: () => next.promise,
    expire: () => {
      active = false;
    },
  };
}

it("renews the authenticated connection with a new challenge and requires the publication acknowledgement", async () => {
  const { admit, channel, account, sent, relay, view, lost } = setup();
  expect(channel.url).toBe("wss://wave-peer.6529.io/v1/relay");
  expect(await admit()).toBe(true);
  expect(await admit(6, 1, { ...view, revision: 5 })).toBe(true);
  expect(sent).toHaveLength(2);
  expect(sent[0]).not.toBe(sent[1]);
  for (const bytes of sent) {
    const hello = JSON.parse(bytes) as { ticket: string; challenge: string };
    expect(hello).toEqual({
      ticket,
      challenge: expect.stringMatching(/^0x[0-9a-f]{64}$/),
    });
    expect(account.request).toHaveBeenCalledWith(
      "checkpoint",
      { purpose: "read", challenge: hello.challenge },
      account.signal
    );
  }
  const id = peerDigest("first signed event");
  const delivery = relay.submit(
    publication,
    "exact body",
    id,
    account.signal,
    () => true
  );
  expect(sent[2]).toBe(
    JSON.stringify({ t: "SUBMIT", ticket: publication, body: "exact body" })
  );
  expect(relay.ready()).toBe(false);
  channel.deliver({ t: "ACK", event_id: id, status: "accepted" });
  expect(await delivery).toBe(true);
  expect(relay.ready()).toBe(true);
  expect(lost).not.toHaveBeenCalled();
  relay.close();
  relay.close();
  expect(channel.close).toHaveBeenCalledTimes(1);
});

it.each([
  [3, 1],
  [4, 2],
  [Number.MAX_SAFE_INTEGER + 1, 1],
  [4, Number.MAX_SAFE_INTEGER + 1],
])(
  "refuses stale or unrelated readiness %i/%i",
  async (revision, generation) => {
    const { admit, lost, relay, channel } = setup();
    expect(await admit(revision, generation)).toBe(false);
    expect(lost).toHaveBeenCalledTimes(1);
    expect(channel.close).toHaveBeenCalledTimes(1);
    expect(relay.ready()).toBe(false);
  }
);

it("checks live authority synchronously at dispatch", async () => {
  const { admit, relay, account, sent, expire } = setup();
  expect(await admit()).toBe(true);
  const submit = () =>
    relay.submit(
      publication,
      "not sent",
      peerDigest("hidden"),
      account.signal,
      () => {
        expire();
        return true;
      }
    );
  expect(await submit()).toBe(false);
  expect(sent).toHaveLength(1);
  relay.close();
});

it("refuses a mismatched acknowledgement and never retries the event", async () => {
  const { admit, relay, channel, account, lost, sent } = setup();
  expect(await admit()).toBe(true);
  const delivery = relay.submit(
    publication,
    "exact body",
    peerDigest("one"),
    account.signal,
    () => true
  );
  channel.deliver({
    t: "ACK",
    event_id: peerDigest("another"),
    status: "accepted",
  });
  expect(await delivery).toBe(false);
  expect(lost).toHaveBeenCalledTimes(1);
  expect(sent).toHaveLength(2);
  expect(relay.ready()).toBe(false);
});

it("does not send a late ticket after the owner closes", async () => {
  const { relay, account, sent, view } = setup();
  const response = Promise.withResolvers<{ ticket: string }>();
  jest.mocked(account.request).mockImplementationOnce(() => response.promise);
  const opening = relay.authorize(view);
  await Promise.resolve();
  account.close();
  response.resolve({ ticket });
  expect(await opening).toBe(false);
  expect(sent).toHaveLength(0);
});

it("rechecks the device when an outstanding ticket arrives", async () => {
  const { relay, account, sent, view, revoke, lost } = setup();
  const response = Promise.withResolvers<{ ticket: string }>();
  jest.mocked(account.request).mockImplementationOnce(() => response.promise);
  const opening = relay.authorize(view);
  await Promise.resolve();
  expect(account.request).toHaveBeenCalledTimes(1);
  revoke();
  response.resolve({ ticket });
  expect(await opening).toBe(false);
  expect(sent).toHaveLength(0);
  expect(lost).toHaveBeenCalledTimes(1);
});

it("rejects READY after loss of the local device grant", async () => {
  const { relay, channel, view, revoke, waitForSend, lost } = setup();
  const opening = relay.authorize(view);
  await waitForSend();
  revoke();
  channel.deliver({ t: "READY", generation: 1, revision: 4 });
  expect(await opening).toBe(false);
  expect(lost).toHaveBeenCalledTimes(1);
  expect(relay.ready()).toBe(false);
});

it("cannot confirm a subscription while the read ticket is still pending", async () => {
  const { relay, account, view, channel, lost, sent } = setup();
  const response = Promise.withResolvers<{ ticket: string }>();
  jest.mocked(account.request).mockImplementationOnce(() => response.promise);
  const opening = relay.authorize(view);
  await Promise.resolve();
  expect(account.request).toHaveBeenCalledTimes(1);
  channel.deliver({ t: "READY", generation: 1, revision: 4 });
  response.resolve({ ticket });
  expect(await opening).toBe(false);
  expect(lost).toHaveBeenCalledTimes(1);
  expect(sent).toHaveLength(0);
  expect(relay.ready()).toBe(false);
});
it("closes on a frame between retirement and the next relay authorization", async () => {
  const { sign } = await publicFixture();
  const frame = { t: "EV", ...(await sign()) };
  const { admit, view, receive, channel, relay, lost, sent } = setup();
  let current = true;
  expect(await admit(4, 1, { ...view, current: () => current })).toBe(true);
  channel.deliver(frame);
  expect(receive).toHaveBeenCalledTimes(1);
  current = false;
  channel.deliver(frame);
  expect(receive).toHaveBeenCalledTimes(1);
  expect(channel.close).toHaveBeenCalledTimes(1);
  expect(lost).toHaveBeenCalledTimes(1);
  expect(relay.ready()).toBe(false);
  expect(sent).toHaveLength(1);
});
