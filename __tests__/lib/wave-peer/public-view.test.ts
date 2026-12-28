/** @jest-environment node */
import { bytesToHex } from "viem";
import { isDesktopApp, isDesktopShell } from "@/helpers/desktop-shell";
import {
  deviceAudience,
  type PeerAccount,
} from "@/lib/wave-peer/public-account";
import { publicEnv } from "@/config/env";
import { PUBLIC_PRODUCTION_API_BASE } from "@/services/api/api-endpoints";
import { bindPeerView, createPeerVerifier } from "@/lib/wave-peer/public-head";
import { peerLogin } from "@/lib/wave-peer/public-identity";
import {
  installedPeerWave,
  peerDigest,
} from "@/lib/wave-peer/public-installation";
import { designatedWave } from "@/lib/wave-peer/public-assignment";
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

jest.mock("@/lib/wave-peer/public-identity", () => ({ peerLogin: jest.fn() }));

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
  rewrite: (head: SiteReceiptHead) => SiteReceiptHead = (head) => head,
  profileId = postingProfile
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
    profileId,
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
    host,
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

async function checkRead(request: PeerAccount["request"]) {
  const { account, verifier, pins, session, host } = await setup();
  verifier.close();
  const installation = {
    pins,
    route: account.route,
    ownLinkPrincipal: peerDigest,
  };
  jest.mocked(peerLogin).mockReturnValueOnce({
    engine: host.engine,
    port: {
      clock: host.clock,
      watch: host.watch,
      arm: host.arm,
      close: jest.fn(),
    },
    start: host.sessionStart,
    session,
    until: account.until,
    installation,
    tag: "test",
    close: jest.fn(),
  });
  const peer = createPeerVerifier({ ...account, request }, installation);
  if (!peer) throw new Error("Missing viewer");
  const lost = jest.fn();
  peer.watch(lost);
  expect(await peer.observe(signal())).toBeNull();
  expect(lost).toHaveBeenCalledTimes(1);
  return peer.failure;
}

it.each([401, 403, 409, 503])(
  "only suggests signing in for access denied by the account checkpoint (%i)",
  async (status) => {
    const request = jest.fn().mockRejectedValue({ status });
    expect(await checkRead(request)).toBe(
      status === 401 || status === 403 ? "accessDenied" : null
    );
    expect(request).toHaveBeenCalledTimes(1);
  }
);

it("keeps the sign-in hint off a relay denial", async () => {
  const request = jest
    .fn()
    .mockResolvedValue({ ticket: peerDigest("one read") });
  const relay = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(null, { status: 403 }));
  try {
    expect(await checkRead(request)).toBeNull();
    expect(relay).toHaveBeenCalledTimes(1);
  } finally {
    relay.mockRestore();
  }
});

it.each([-250, 250])(
  "rejects a verified response %i ms outside the observation and reports the clock mismatch",
  async (offset) => {
    const { verifier, openCount } = await setup((head) => ({
      ...head,
      issuedAtMs: head.issuedAtMs + offset,
    }));
    expect(verifier.clockMismatch).toBe(false);
    expect(await verifier.observe(signal())).toBeNull();
    expect(verifier.clockMismatch).toBe(true);
    expect(verifier.current()).toBeNull();
    expect(openCount()).toBe(0);
  }
);

it("does not report clock errors for another viewer's response", async () => {
  const { verifier } = await setup((head) => ({
    ...head,
    issuedAtMs: head.issuedAtMs - 250,
    viewerCommitment: peerDigest("another viewer"),
  }));
  expect(await verifier.observe(signal())).toBeNull();
  expect(verifier.clockMismatch).toBe(false);
  expect(verifier.current()).toBeNull();
});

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

// The RFC 4122 DNS namespace id is version 1, as the oldest profile ids are.
const versionOneId = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

it.each([
  ["version 1", versionOneId],
  ["version 7", "017f22e2-79b0-7cc3-98c4-dc0c0c07398f"],
])(
  "verifies a signed view for a %s profile id",
  async (_version, profileId) => {
    const { account, verifier } = await setup(undefined, profileId);
    const observation = await verifier.observe(signal());
    if (!observation) throw new Error("Missing signed view");
    expect(bindPeerView(account, observation)?.size).toBe(1);
    verifier.close();
  }
);

it.each([
  versionOneId.toUpperCase(),
  "00000000-0000-0000-0000-000000000000",
  versionOneId.replaceAll("-", ""),
  versionOneId.slice(0, -1),
  versionOneId + " ",
  "",
])("denies the malformed profile id %p", async (profileId) => {
  await expect(setup(undefined, profileId)).rejects.toThrow("No public viewer");
});

it("still requires a version-4 Wave id", () => {
  const viewer = { address, profileId: postingProfile };
  expect(() => siteViewerPayload(epochId, versionOneId, viewer)).toThrow(
    "Public Wave observation unavailable"
  );
});

it("denies an unrelated origin even with the same pinned viewer", async () => {
  setOrigin("https://other.example.test");
  await expect(setup()).rejects.toThrow("No public viewer");
});

jest.mock("@/helpers/desktop-shell", () => ({
  isDesktopApp: jest.fn(),
  isDesktopShell: jest.fn(),
}));

jest.mock("@/config/devAuth", () => ({ isDevAuthEnabled: () => false }));

it.each<[string, boolean, string | null]>([
  ["https://6529.io", false, "6529.io"],
  ["https://staging.6529.io", false, null],
  ["https://wave-ui-qa.staging.6529.io", false, null],
  ["http://localhost:6529", false, null],
  ["http://localhost:6529", true, "6529 Desktop"],
  ["https://6529.io", true, null],
])(
  "binds %s to its own production audience with Desktop set to %s",
  (origin, desktop, expected) => {
    const api = publicEnv.API_ENDPOINT;
    const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window");
    const secure = Object.getOwnPropertyDescriptor(
      globalThis,
      "isSecureContext"
    );
    setOrigin(origin);
    try {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: globalThis,
      });
      Object.defineProperty(globalThis, "isSecureContext", {
        configurable: true,
        value: true,
      });
      jest.mocked(isDesktopApp).mockReturnValue(desktop);
      jest.mocked(isDesktopShell).mockReturnValue(desktop);
      publicEnv.API_ENDPOINT = PUBLIC_PRODUCTION_API_BASE;
      expect(deviceAudience("6529.io")).toBe(expected);
      expect(deviceAudience("staging.6529.io")).toBeNull();
      publicEnv.API_ENDPOINT = "https://api.staging.6529.io";
      expect(deviceAudience("6529.io")).toBeNull();
      publicEnv.API_ENDPOINT = "https://wave-peer-qa.staging.6529.io";
      expect(deviceAudience("6529.io")).toBeNull();
    } finally {
      publicEnv.API_ENDPOINT = api;
      if (secure) Object.defineProperty(globalThis, "isSecureContext", secure);
      else Reflect.deleteProperty(globalThis, "isSecureContext");
      if (windowBefore)
        Object.defineProperty(globalThis, "window", windowBefore);
      else Reflect.deleteProperty(globalThis, "window");
      jest.mocked(isDesktopApp).mockReset();
      jest.mocked(isDesktopShell).mockReset();
    }
  }
);

it("binds the installed Wave and public key to the two allowed clients for one release window", async () => {
  const site = designatedWave();
  if (!site) throw new Error("Expected the public Wave assignment");
  const {
    waveUuid: selected,
    epochId: network,
    notBeforeMs,
    expiresAtMs,
  } = site;
  const date = jest.spyOn(Date, "now").mockReturnValue(notBeforeMs - 1);
  try {
    expect(installedPeerWave(selected, "6529.io")).toBeNull();
    date.mockReturnValue(notBeforeMs);
    expect(installedPeerWave(selected, "staging.6529.io")).toBeNull();
    expect(
      installedPeerWave(selected, "wave-ui-qa.staging.6529.io")
    ).toBeNull();
    expect(installedPeerWave("bad-id", "6529 Desktop")).toBeNull();
    const web = installedPeerWave(selected, "6529.io");
    const desktop = installedPeerWave(selected, "6529 Desktop");
    if (!web || !desktop) throw new Error("Missing public client");
    expect(web.pins.origin).toBe("https://6529.io");
    expect(desktop.pins.origin).toBe("6529 Desktop");
    expect(web.route).toEqual(desktop.route);
    expect(web.route.waveId).toBe(
      peerDigest(siteWavePayload(network, selected))
    );
    const session = Object.freeze({
      address,
      profileId: postingProfile,
      networkId: network,
      delegated: false as const,
    });
    for (const { pins, ownLinkPrincipal } of [web, desktop]) {
      expect(validSiteSelection(Object.freeze({ session, pins }))).toBe(true);
      expect(ownLinkPrincipal(address)).toBe(
        peerDigest(sitePublisherPayload(network, selected, address))
      );
    }
    const key = await crypto.subtle.importKey(
      "spki",
      Uint8Array.from(Buffer.from(site.signingSpki.slice(2), "hex")).buffer,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    expect(key.type).toBe("public");
    date.mockReturnValue(expiresAtMs - 1);
    expect(installedPeerWave(selected, "6529.io")).not.toBeNull();
    date.mockReturnValue(expiresAtMs);
    expect(installedPeerWave(selected, "6529.io")).toBeNull();
    expect(installedPeerWave(selected, "6529 Desktop")).toBeNull();
  } finally {
    date.mockRestore();
  }
});
