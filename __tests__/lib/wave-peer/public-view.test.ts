/** @jest-environment node */
import { bytesToHex } from "viem";
import type { PeerAccount } from "@/lib/wave-peer/public-account";
import { bindPeerView } from "@/lib/wave-peer/public-head";
import { peerDigest } from "@/lib/wave-peer/public-installation";
import {
  createSiteVerifier,
  type SiteObserverHost,
} from "@/lib/wave-peer/site-observer";
import {
  canonicalSiteHead,
  sitePublisherPayload,
  siteViewerPayload,
  siteWavePayload,
  type SiteReceiptHead,
} from "@/lib/wave-peer/site-receipt";
import {
  validSiteSelection,
  type SitePins,
} from "@/lib/wave-peer/site-verifier";
import { clock, postingProfile, route } from "./public-fixture";

const epochId = route.networkId;
const waveUuid = route.legacyId;
const address = "0x" + "42".repeat(20);
const ref = peerDigest("one public opt-in");
const signal = () => new AbortController().signal;
const locationDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "location"
);
function setOrigin(origin: string) {
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: new URL(origin),
  });
}
beforeEach(() => setOrigin("https://6529.io"));
afterEach(() => {
  if (locationDescriptor)
    Object.defineProperty(globalThis, "location", locationDescriptor);
  else Reflect.deleteProperty(globalThis, "location");
});

async function setup(
  rewrite: (head: SiteReceiptHead) => SiteReceiptHead = (head) => head
) {
  const keys = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"]
  );
  const spki = await crypto.subtle.exportKey("spki", keys.publicKey);
  const pins: SitePins = Object.freeze({
    origin: "https://6529.io",
    epochId,
    waveUuid,
    policyHash: route.policyHash,
    networkId: epochId,
    waveId: peerDigest(siteWavePayload(epochId, waveUuid)),
    signingSpki: bytesToHex(new Uint8Array(spki)),
    notBeforeMs: clock - 10000,
    expiresAtMs: clock + 180000,
  });
  const session = Object.freeze({
    address,
    profileId: postingProfile,
    networkId: epochId,
    delegated: false as const,
  });
  const origin = Object.freeze({});
  let wallMs = clock;
  let tickMs = 500;
  let revision = 1;
  const sample = () => Object.freeze({ origin, wallMs, tickMs });
  const watches = new Set<() => void>();
  const timers = new Set<() => void>();
  const request = async (challenge: string) => {
    const payload = canonicalSiteHead(
      rewrite({
        epochId,
        waveUuid,
        policyHash: route.policyHash,
        generation: 1,
        revision,
        viewerCommitment: peerDigest(
          siteViewerPayload(epochId, waveUuid, session)
        ),
        challenge,
        issuedAtMs: wallMs,
        expiresAtMs: wallMs + 30000,
        refs: [ref],
      })
    );
    const signature = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      keys.privateKey,
      new TextEncoder().encode(payload)
    );
    return Object.freeze({
      payload,
      signature: bytesToHex(new Uint8Array(signature)),
    });
  };
  const life = new AbortController();
  const account: PeerAccount = {
    viewer: session,
    route: { ...route, waveId: pins.waveId },
    origin: "6529.io",
    signal: life.signal,
    until: clock + 90000,
    current: () => !life.signal.aborted,
    request: jest.fn(),
    close: () => life.abort(),
  };
  const host: SiteObserverHost = Object.freeze({
    engine: Object.freeze({}),
    sessionStart: sample(),
    sessionUntilMs: account.until,
    direct: () => session,
    current: account.current,
    sha256: peerDigest,
    clock: sample,
    request,
    watch(stop: () => void) {
      watches.add(stop);
      return () => {
        watches.delete(stop);
      };
    },
    arm(_wall: number, _tick: number, stop: () => void) {
      timers.add(stop);
      return () => {
        timers.delete(stop);
      };
    },
  });
  const verifier = createSiteVerifier(pins, host);
  if (!verifier) throw new Error("No public viewer");
  return {
    account,
    verifier,
    pins,
    session,
    lose() {
      for (const stop of watches) stop();
    },
    advance(wall: number, tick: number) {
      wallMs += wall;
      tickMs += tick;
    },
    next() {
      revision++;
    },
    openCount: () => watches.size + timers.size,
  };
}

it("keeps the 30-day site assignment separate from a shorter device grant", async () => {
  const { pins, session, verifier } = await setup();
  const valid = (duration: number) =>
    validSiteSelection(
      Object.freeze({
        session,
        pins: Object.freeze({
          ...pins,
          expiresAtMs: pins.notBeforeMs + duration,
        }),
      })
    );
  expect(valid(30 * 86_400_000)).toBe(true);
  expect(valid(30 * 86_400_000 + 1)).toBe(false);
  expect(valid(0)).toBe(false);
  verifier.close();
});

it("accepts one verified public reference on its own and revokes it on session loss", async () => {
  const { account, verifier, lose, openCount } = await setup();
  const observation = await verifier.observe(signal());
  if (!observation) throw new Error("Missing signed view");
  const view = bindPeerView(account, observation);
  expect(view?.size).toBe(1);
  expect(view?.resolvePrincipal(address)).toBe(
    peerDigest(sitePublisherPayload(epochId, waveUuid, address))
  );
  expect(view?.includes(ref)).toBe(true);
  expect(view?.includes(peerDigest("not in this Wave"))).toBe(false);
  const close = jest.fn();
  view?.watch(close);
  lose();
  expect(close).toHaveBeenCalledTimes(1);
  expect(view?.current()).toBe(false);
  expect(view?.includes(ref)).toBe(false);
  expect(verifier.current()).toBeNull();
  expect(openCount()).toBe(0);
});

it.each(["wall", "monotonic"])(
  "stops on the exclusive %s deadline",
  async (which) => {
    const { advance, verifier } = await setup();
    const observation = await verifier.observe(signal());
    expect(observation?.current()).toBe(true);
    advance(which === "wall" ? 30000 : 0, which === "monotonic" ? 30000 : 0);
    expect(observation?.current()).toBe(false);
    expect(verifier.current()).toBeNull();
    verifier.close();
  }
);

it.each(["viewerCommitment", "challenge", "policyHash"] as const)(
  "rejects a valid signature over the wrong %s",
  async (field) => {
    const { verifier } = await setup((head) => ({
      ...head,
      [field]: peerDigest("unrelated"),
    }));
    expect(await verifier.observe(signal())).toBeNull();
    verifier.close();
  }
);

it("retires the old observation on renewal and refuses a repeated revision", async () => {
  const { advance, verifier, next } = await setup();
  const first = await verifier.observe(signal());
  advance(1000, 1000);
  next();
  const second = await verifier.observe(signal());
  expect(first?.current()).toBe(false);
  expect(second?.current()).toBe(true);
  expect(await verifier.observe(signal())).toBeNull();
  expect(second?.current()).toBe(false);
  verifier.close();
});

it("denies an unrelated origin even with the same pinned viewer", async () => {
  setOrigin("https://other.example.test");
  await expect(setup()).rejects.toThrow("No public viewer");
});
