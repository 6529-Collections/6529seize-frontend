/** @jest-environment node */
import "fake-indexeddb/auto";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { SignAppGrant } from "@/components/auth/authAppSignedMessagesGrant";
import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";
import type { ApiRegisterDeviceGrantRequest } from "@/generated/models/ApiRegisterDeviceGrantRequest";
import { computeAppGrantId } from "@/lib/device-signing/app-grant";
import { readPeerDevice, consentState } from "@/lib/wave-peer/public-device";
import {
  joinPeer,
  leavePeer,
  verifyMembership,
} from "@/lib/wave-peer/public-enrollment";
import type { PeerView } from "@/lib/wave-peer/public-head";
import { peerDigest } from "@/lib/wave-peer/public-installation";
import {
  parsePublicPacket,
  type PublicPacket,
} from "@/lib/wave-peer/public-packet";
import {
  publishPeerPost,
  type PeerSender,
} from "@/lib/wave-peer/public-publish";
import { publicReference } from "@/lib/wave-peer/public-reference";
import type { PeerSession } from "@/lib/wave-peer/public-scope";
import { peerTimeline } from "@/lib/wave-peer/public-timeline";
import {
  sitePublisherPayload,
  siteWavePayload,
} from "@/lib/wave-peer/site-receipt";
import {
  clock,
  postingGrant,
  postingProfile,
  route as source,
} from "./public-fixture";

const route = {
  ...source,
  waveId: peerDigest(siteWavePayload(source.networkId, source.legacyId)),
};
const desktopProfile = "eacdb1aa-a300-4fbf-a151-8aa83c8eb29a";
const principal = (wallet: string) =>
  peerDigest(sitePublisherPayload(route.networkId, route.legacyId, wallet));

type Seat = Readonly<{ address: string; ref: string }>;
function snapshot(seats: Seat[], generation: number): PeerView {
  const revision = 10 * generation;
  return Object.freeze({
    ...route,
    generation,
    revision,
    observedAtMs: clock,
    validUntilMs: clock + 50_000,
    size: seats.length,
    current: () => true,
    watch: () => () => undefined,
    resolvePrincipal: (wallet: string) =>
      seats.some((s) => s.address === wallet) ? principal(wallet) : null,
    includes: (reference: string) => seats.some((s) => s.ref === reference),
  });
}

function mockRegistration(
  request: ApiRegisterDeviceGrantRequest,
  grantId: string
): ApiDeviceGrant {
  const { grant, device_label } = request;
  if (device_label !== "6529 public peer Posts")
    throw new Error("Missing public posting device label");
  expect(grant).toMatchObject({
    version: 2,
    scopes: ["post"],
    mls_device_key: null,
    ciphersuite: null,
    ciphersuites: [],
    issued_at: clock / 1000,
    expires_at: clock / 1000 + 86400,
  });
  return {
    id: grantId,
    wallet: grant.wallet,
    device_key: grant.device_key,
    key_type: "ed25519",
    scopes: ["post"],
    domain: grant.origin,
    device_label,
    issued_at: clock,
    expires_at: clock + 86400000,
    created_at: clock,
    revoked_at: null,
    last_used_at: null,
  };
}

function makeClient(
  profileId: string,
  origin: string,
  occupy?: (profileId: string, origin: string) => void
) {
  const account = privateKeyToAccount(generatePrivateKey());
  const address = account.address.toLowerCase();
  const viewer = { address, profileId };
  const controller = new AbortController();
  const { signal } = controller;
  let signature = "";
  let grantId = "";
  let grant: ApiDeviceGrant | null = null;
  let ref = "";
  let linked = false;
  let challenge = "";
  let attempts = 0;
  let signatureRequests = 0;
  let session = true;
  const ingress: PublicPacket[] = [];
  const sign: SignAppGrant = async (data) => {
    signatureRequests++;
    grantId = computeAppGrantId(data.message);
    signature = await account.signTypedData(postingGrant(data));
    return { signature };
  };
  async function link(input: Record<string, string>) {
    if (!grant) throw new Error("No registered device");
    occupy?.(profileId, origin);
    const { opening, ...key } = input;
    if (!opening) throw new Error("No commitment opening");
    ref = await publicReference(
      route,
      principal(address),
      { ...grant, wallet_signature: signature },
      { opening, createdAtMs: clock, notBeforeMs: clock }
    );
    linked = true;
    return { ...key, ref, created_at_ms: clock, not_before_ms: clock };
  }
  const request: PeerSession["request"] = async (op, body, abort) => {
    if (!session || abort.aborted) throw new Error("Closed account");
    const input = body as Record<string, string>;
    switch (op) {
      case "device-grants":
        grant = mockRegistration(
          body as ApiRegisterDeviceGrantRequest,
          grantId
        );
        return { ...grant, notice_acknowledged: false };
      case "link":
        return link(input);
      case "lookup":
        return {
          ...input,
          active: linked,
          grant,
          ref: linked ? ref : null,
          disclosure_version: linked ? "scoped_post_v1" : null,
          created_at_ms: linked ? clock : null,
          not_before_ms: linked ? clock : null,
        };
      case "checkpoint":
        if (!linked || input["purpose"] !== "publish" || !input["challenge"])
          throw new Error("Inactive");
        challenge = input["challenge"];
        return { ticket: peerDigest(challenge) };
      case "withdraw":
        linked = false;
        return body;
    }
  };
  const owner: PeerSession = {
    viewer,
    origin,
    route,
    current: () => session,
    request,
  };
  const sender: PeerSender = {
    ready: () => session,
    async submit(ticket, bytes, id, task, permitted) {
      attempts++;
      const proof = challenge;
      challenge = "";
      const { event, grant: attached } = JSON.parse(bytes) as PublicPacket;
      expect(Object.keys(attached)).toEqual([
        "id",
        "message",
        "wallet_signature",
        "chain_id",
        "wallet",
        "device_key",
        "scopes",
        "domain",
        "expires_at",
        "revoked_at",
      ]);
      const canonical = parsePublicPacket({ event, grant: attached });
      expect(bytes).toBe(JSON.stringify({ t: "PUB", rid: 1, ...canonical }));
      if (
        !linked ||
        !session ||
        task.aborted ||
        !permitted() ||
        proof !== peerDigest(bytes) ||
        peerDigest(proof) !== ticket ||
        id !== event.id
      )
        return false;
      ingress.push(parsePublicPacket({ event, grant: attached }));
      return true;
    },
  };
  const action = (view: PeerView) => ({ owner, view, signal });
  async function device() {
    const saved = await readPeerDevice(route, viewer);
    if (!saved) throw new Error("Device missing");
    return saved;
  }
  return {
    address,
    ingress,
    attempts: () => attempts,
    signatures: () => signatureRequests,
    endMembership() {
      linked = false;
    },
    revoke() {
      if (!grant) throw new Error("Missing grant");
      grant = { ...grant, revoked_at: clock };
      linked = false;
    },
    seat: () => ({ address, ref }),
    join: (view: PeerView) =>
      joinPeer({ ...action(view), ownLinkPrincipal: principal(address) }, sign),
    verify: async (view: PeerView, onInactive?: () => void) =>
      verifyMembership(action(view), await device(), onInactive),
    send: async (view: PeerView, text: string) =>
      publishPeerPost(action(view), sender, await device(), text),
    leave: () => leavePeer(owner, grantId, signal),
    state: async () => consentState(await device()),
    disconnect: () => {
      session = false;
      controller.abort();
    },
  };
}

let enrollmentBusy = false;
const originalLocks = Object.getOwnPropertyDescriptor(navigator, "locks");
beforeAll(() => {
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: {
      request: (
        name: string,
        options: LockOptions,
        take: (lock: Pick<Lock, "name"> | null) => unknown
      ) => {
        expect(options.ifAvailable).toBe(true);
        return take(enrollmentBusy ? null : { name });
      },
    },
  });
});
afterAll(() => {
  if (originalLocks) Object.defineProperty(navigator, "locks", originalLocks);
  else Reflect.deleteProperty(navigator, "locks");
});
beforeEach(() => {
  enrollmentBusy = false;
  jest.spyOn(Date, "now").mockReturnValue(clock);
});
afterEach(() => jest.restoreAllMocks());

it("does not request a signature if enrollment is busy or the account has closed", async () => {
  const web = makeClient(postingProfile, "6529.io");
  const blank = snapshot([], 1);
  enrollmentBusy = true;
  expect(await web.join(blank)).toBe(false);
  expect(web.signatures()).toBe(0);
  enrollmentBusy = false;
  web.disconnect();
  expect(await web.join(blank)).toBe(false);
  expect(web.signatures()).toBe(0);
  expect(web.seat().ref).toBe("");
});

it("confirms an inactive association without withdrawing, signing or renewing it", async () => {
  const web = makeClient(postingProfile, "6529.io");
  const empty = snapshot([], 1);
  const inactive = jest.fn();
  expect(await web.join(empty)).toBe(true);
  const active = snapshot([web.seat()], 2);
  expect(await web.verify(active, inactive)).toBe(true);
  expect(await web.verify(empty, inactive)).toBe(false);
  web.endMembership();
  expect(await web.verify(active, inactive)).toBe(false);
  expect(inactive).not.toHaveBeenCalled();
  expect(await web.verify(snapshot([], 3), inactive)).toBe(false);
  expect(inactive).toHaveBeenCalledTimes(1);
  expect(await web.state()).toBe("linked");
  expect(web.signatures()).toBe(1);
  expect(await web.leave()).toBe(true);
  expect(await web.state()).toBe("withdrawn");
  expect(web.signatures()).toBe(1);
  expect(await web.join(snapshot([], 4))).toBe(true);
  expect(web.signatures()).toBe(2);
  expect(await web.verify(snapshot([web.seat()], 5))).toBe(true);
});

async function establish() {
  const web = makeClient(postingProfile, "6529.io");
  const desktop = makeClient(desktopProfile, "6529 Desktop");
  const blank = snapshot([], 1);
  expect(await web.join(blank)).toBe(true);
  expect(await desktop.join(blank)).toBe(true);
  expect(web.seat().ref).not.toBe(desktop.seat().ref);
  const current = snapshot([web.seat(), desktop.seat()], 2);
  expect(await web.verify(current)).toBe(true);
  expect(await desktop.verify(current)).toBe(true);
  return { web, desktop, current };
}

it("verifies three alternating device-signed messages and stops on withdrawal", async () => {
  const { web, desktop, current } = await establish();
  const readers = [peerTimeline(), peerTimeline()];
  let count = 0;
  for (const actor of [web, desktop, web]) {
    count++;
    jest.spyOn(Date, "now").mockReturnValue(clock + count);
    const text = "Local exchange " + count;
    expect(await actor.send(current, text)).toBe("accepted");
    const packet = actor.ingress.at(-1);
    if (!packet) throw new Error("Missing signed message");
    for (const reader of readers) {
      expect(await reader.receive(current, packet)).toBe(true);
      expect(await reader.receive(current, packet)).toBe(true);
      expect(reader.list()).toHaveLength(count);
      expect(reader.list().at(-1)).toMatchObject({
        author: actor.address,
        text,
      });
    }
  }
  expect(await web.leave()).toBe(true);
  expect(await web.state()).toBe("withdrawn");
  expect(await web.send(current, "must stay local")).toBe("held");
  expect(web.attempts()).toBe(2);
  const remaining = snapshot([desktop.seat()], 3);
  const old = web.ingress[0];
  if (!old) throw new Error("Missing original event");
  for (const reader of readers) {
    reader.clear();
    expect(await reader.receive(remaining, old)).toBe(false);
    expect(reader.list()).toEqual([]);
  }
  expect(await desktop.leave()).toBe(true);
  expect(await desktop.state()).toBe("withdrawn");
  expect(await desktop.send(remaining, "no delivery")).toBe("held");
  expect(desktop.attempts()).toBe(1);
});

it("keeps a Web device and a Desktop device on the same profile and fails closed on a duplicate slot response", async () => {
  const slots = new Set<string>();
  const occupy = (id: string, surface: string) => {
    const key = id + "/" + surface;
    if (slots.has(key)) throw new Error("Slot already used");
    slots.add(key);
  };
  const web = makeClient(postingProfile, "6529.io", occupy);
  const desktop = makeClient(postingProfile, "6529 Desktop", occupy);
  const blank = snapshot([], 1);
  expect(await web.join(blank)).toBe(true);
  expect(await desktop.join(blank)).toBe(true);
  const current = snapshot([web.seat(), desktop.seat()], 2);
  for (const surface of ["6529.io", "6529 Desktop"]) {
    const other = makeClient(postingProfile, surface, occupy);
    await expect(other.join(current)).rejects.toThrow("Slot already used");
    expect(await other.verify(current)).toBe(false);
    expect(await other.send(current, "refused")).toBe("held");
    expect(other.attempts()).toBe(0);
  }
  expect(await desktop.verify(current)).toBe(true);
  expect(await web.verify(current)).toBe(true);
  expect(await web.leave()).toBe(true);
  expect(await desktop.leave()).toBe(true);
});

it("remembers an authenticated revocation without granting access to a replacement", async () => {
  const { web, desktop, current } = await establish();
  web.revoke();
  expect(await web.verify(current)).toBe(false);
  expect(await web.send(current, "stopped")).toBe("held");
  expect(web.attempts()).toBe(0);
  expect(await web.join(current)).toBe(true);
  expect(await web.verify(current)).toBe(false);
  expect(await web.verify(snapshot([web.seat(), desktop.seat()], 3))).toBe(
    true
  );
  expect(await desktop.leave()).toBe(true);
  expect(await web.leave()).toBe(true);
});

it("requires a fresh authenticated association in addition to a local saved device", async () => {
  const { web, desktop } = await establish();
  const missing = snapshot([desktop.seat()], 4);
  expect(await web.verify(missing)).toBe(false);
  expect(await web.send(missing, "missing association")).toBe("held");
  expect(web.attempts()).toBe(0);
  web.disconnect();
  expect(await web.leave()).toBe(false);
  expect(await desktop.leave()).toBe(true);
});

async function inTransit() {
  const { web, desktop, current } = await establish();
  expect(await web.send(current, "In transit")).toBe("accepted");
  const packet = web.ingress[0];
  if (!packet) throw new Error("No signed message");
  return { packet, current, web, desktop };
}

it("rechecks an in-flight delivery under a replacement view of the same roster", async () => {
  const { packet, current } = await inTransit();
  const reader = peerTimeline();
  const pending = reader.receive(current, packet);
  const next = { ...current, revision: current.revision + 1 };
  expect(await reader.renew(next)).toBe(true);
  expect(await pending).toBe(false);
  expect(reader.list()).toMatchObject([{ text: "In transit" }]);
  expect(await reader.receive(next, packet)).toBe(true);
  expect(reader.list()).toHaveLength(1);
});

it("drops an in-flight delivery on a roster change or a missing association", async () => {
  const { packet, current } = await inTransit();
  for (const next of [
    { ...current, generation: current.generation + 1 },
    { ...current, includes: () => false },
  ]) {
    const reader = peerTimeline();
    const pending = reader.receive(current, packet);
    expect(await reader.renew(next)).toBe(true);
    expect(await pending).toBe(false);
    expect(reader.list()).toEqual([]);
  }
});

it("waits for a slightly faster sender without accepting a future event or a stale view", async () => {
  const { packet, current } = await inTransit();
  const reader = peerTimeline();
  jest.useFakeTimers({ now: clock - 2001 });
  try {
    expect(await reader.receive(current, packet)).toBe(false);
    jest.advanceTimersByTime(1);
    const abandoned = reader.receive(current, packet);
    reader.clear();
    expect(await abandoned).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
    let active = true;
    const stale = reader.receive({ ...current, current: () => active }, packet);
    const delayed = reader.receive(current, packet);
    active = false;
    jest.advanceTimersByTime(1999);
    expect(reader.list()).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(await stale).toBe(false);
    expect(await delayed).toBe(true);
    expect(reader.list()).toMatchObject([{ text: "In transit" }]);
  } finally {
    jest.useRealTimers();
  }
});
