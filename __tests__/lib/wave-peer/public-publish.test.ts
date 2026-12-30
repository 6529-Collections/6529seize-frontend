import { sha256, stringToBytes } from "viem";
import { installNodeWebCrypto } from "../device-signing/device-signing-test-utils";
import {
  publicFixture,
  clock,
  route,
  disclosure,
  postingProfile,
} from "./public-fixture";
import {
  publishPeerPost,
  type PeerSender,
} from "@/lib/wave-peer/public-publish";
import type { PeerSession } from "@/lib/wave-peer/public-scope";
import {
  readPeerDevice,
  allocatePeerSequence,
  type PeerDevice,
} from "@/lib/wave-peer/public-device";

jest.mock("@/lib/wave-peer/public-device", () => ({
  ...jest.requireActual<typeof import("@/lib/wave-peer/public-device")>(
    "@/lib/wave-peer/public-device"
  ),
  readPeerDevice: jest.fn(),
  allocatePeerSequence: jest.fn(),
}));

beforeAll(installNodeWebCrypto);
beforeEach(() => {
  jest.spyOn(Date, "now").mockReturnValue(clock);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

async function setup() {
  const { view, ref, proof, keyPair, wallet } = await publicFixture();
  const { message, wallet_signature, chain_id: _chain, ...grant } = proof;
  const device: PeerDevice = {
    address: wallet,
    ownProfileId: postingProfile,
    publicKeyHex: grant.device_key,
    keyPair,
    grant,
    lastSeq: clock,
    message,
    signature: wallet_signature,
    consent: {
      grantId: grant.id,
      disclosure: "scoped_post_v1",
      state: "linked",
      opening: disclosure.opening,
      accepted: {
        ref,
        createdAtMs: disclosure.createdAtMs,
        notBeforeMs: disclosure.notBeforeMs,
      },
    },
  };
  jest.mocked(readPeerDevice).mockResolvedValue(device);
  jest
    .mocked(allocatePeerSequence)
    .mockResolvedValue({ record: device, grant, seq: clock });
  const ctrl = new AbortController();
  const ticket = "0x" + "57".repeat(32);
  const request = jest.fn(async (op: string, body: unknown) => {
    if (op === "checkpoint") return { ticket };
    return {
      ...(body as object),
      active: true,
      grant,
      ref,
      disclosure_version: "scoped_post_v1",
      created_at_ms: disclosure.createdAtMs,
      not_before_ms: disclosure.notBeforeMs,
    };
  });
  const owner: PeerSession = {
    viewer: { address: wallet, profileId: postingProfile },
    origin: grant.domain,
    route,
    current: () => true,
    request,
  };
  const submit = jest
    .fn<ReturnType<PeerSender["submit"]>, Parameters<PeerSender["submit"]>>()
    .mockResolvedValue(true);
  const sender = { ready: () => true, submit };
  const send = () =>
    publishPeerPost(
      { owner, view, signal: ctrl.signal },
      sender,
      device,
      "A local test Post"
    );
  return { ctrl, send, request, ticket, submit, device, owner };
}

it("binds the one-use publication ticket to exactly the signed public bytes", async () => {
  const { send, submit, ticket, request } = await setup();
  await expect(send()).resolves.toBe("accepted");
  expect(submit).toHaveBeenCalledTimes(1);
  const call = submit.mock.calls[0];
  if (!call) throw new Error("No public submission");
  const [used, bytes, id] = call;
  expect(used).toBe(ticket);
  expect(request).toHaveBeenLastCalledWith(
    "checkpoint",
    { challenge: sha256(stringToBytes(bytes)), purpose: "publish" },
    expect.anything()
  );
  expect(JSON.parse(bytes)).toMatchObject({ t: "PUB", rid: 1, event: { id } });
  const selected = JSON.parse(bytes) as { event: object; grant: object };
  expect(Object.keys(selected)).toEqual(["t", "rid", "event", "grant"]);
  expect(Object.keys(selected.event)).toEqual([
    "id",
    "kind",
    "kind_version",
    "wave",
    "author",
    "key_type",
    "device_key",
    "auth_ref",
    "seq",
    "anchor",
    "claimed_time",
    "refs",
    "body",
    "body_hash",
    "body_size",
    "signature",
  ]);
  expect(Object.keys(selected.grant)).toEqual([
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
  expect(bytes).not.toContain("device_label");
  expect(bytes).not.toContain("last_used_at");
  expect(bytes).not.toContain(postingProfile);
});

it("cancels a prepared Post when the local device changes after ticket issuance", async () => {
  const { send, submit, request } = await setup();
  jest.mocked(readPeerDevice).mockResolvedValueOnce(undefined);
  await expect(send()).resolves.toBe("held");
  expect(request).toHaveBeenCalledTimes(2);
  expect(submit).not.toHaveBeenCalled();
});

it("never replays a submission on an uncertain acknowledgement", async () => {
  const { send, submit } = await setup();
  submit.mockRejectedValueOnce(new Error("Disconnected"));
  await expect(send()).resolves.toBe("uncertain");
  expect(submit).toHaveBeenCalledTimes(1);
});

it("does not ask for a publication ticket after this account leaves", async () => {
  const { send, submit, request, ctrl } = await setup();
  ctrl.abort();
  await expect(send()).resolves.toBe("held");
  expect(request).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
});
