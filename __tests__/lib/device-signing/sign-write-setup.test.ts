import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";
import type { ApiDeviceSignature } from "@/generated/models/ApiDeviceSignature";
import type { StoredDeviceKey } from "@/lib/device-signing/device-key-storage";
import { installNodeWebCrypto, VECTORS } from "./device-signing-test-utils";

const mockRecords = new Map<string, StoredDeviceKey>();
jest.mock("@/lib/device-signing/device-key-storage", () => ({
  deviceKeyStorage: {
    read: async (address: string) => mockRecords.get(address),
    write: async (record: StoredDeviceKey) => {
      mockRecords.set(record.address, record);
    },
    readAll: async () => [...mockRecords.values()],
  },
}));

jest.mock("@/utils/monitoring/deviceSigningMonitoring", () => ({
  reportSignedWriteFallback: jest.fn(),
  recordDeviceSigningEvent: jest.fn(),
}));

jest.mock("@/lib/device-signing/feature", () => ({
  isSignedMessagesEnabled: () => true,
}));

let mockEd25519 = true;
jest.mock("@/lib/device-signing/ed25519", () => ({
  ...jest.requireActual("@/lib/device-signing/ed25519"),
  isEd25519Supported: async () => mockEd25519,
}));

// The waves move: "moved" from the switch-on.
let mockPhase = "moved";
jest.mock("@/lib/waves-move/schedule", () => ({
  ...jest.requireActual("@/lib/waves-move/schedule"),
  getWavesMoveSchedule: () => ({ freezeAtMs: 0, switchOnMs: 1 }),
  getWavesMovePhase: () => mockPhase,
}));

const OWN_PROFILE_ID = "own-profile";
let mockWalletRole: string | null = OWN_PROFILE_ID;
jest.mock("@/services/auth/auth.utils", () => ({
  getWalletAddress: () => "0x1111111111111111111111111111111111111111",
  getConnectedWalletAccounts: () => [
    {
      address: "0x1111111111111111111111111111111111111111",
      role: mockWalletRole,
      profileId: OWN_PROFILE_ID,
    },
  ],
}));

jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiPost: jest.fn(),
  commonApiDelete: jest.fn(),
}));

import {
  ensureDeviceKey,
  saveDeviceGrant,
} from "@/lib/device-signing/device-key-store";
import { DeviceEventKind } from "@/lib/device-signing/interim-event";
import { prepareDeviceSignedWrite } from "@/lib/device-signing/prepare-signed-write";
import { isDeviceSetupRefusal } from "@/lib/device-signing/setup-path";
import * as signingDecision from "@/lib/device-signing/signing-decision";
import {
  DEVICE_SIGNATURE_REQUIREMENT_TTL_MS,
  forgetDeviceSignatureRequirement,
  isDeviceSignatureRequiredNow,
  noteDeviceSignatureRequired,
} from "@/lib/device-signing/signature-requirement";
import {
  getCurrentSigningDecision,
  isSignedWriteCancelled,
  registerSigningDecisionHost,
  resolveSetupRequests,
  resolveSigningDecision,
  subscribeToSigningDecisions,
  type PendingSigningDecision,
  type SigningDecision,
} from "@/lib/device-signing/signing-decision";
import { forgetWaveMoves, rememberWaveMove } from "@/lib/waves-move/scope";
import { commonApiDelete, commonApiPost } from "@/services/api/common-api";
import {
  postDrop,
  postDropUpdate,
  sendDropReaction,
} from "@/services/api/signed-drop-writes";

const ADDRESS = "0x1111111111111111111111111111111111111111";
const DROP_ID = "b0c5d6e7-1111-4222-8333-944455556666";
const WAVE_ID = VECTORS.body.wave_id;
const DAY = 86_400_000;
const postMock = commonApiPost as jest.Mock;
const deleteMock = commonApiDelete as jest.Mock;

const SETUP_WORDS =
  "Posts in waves are now signed by your device. Sign in again on this device to set it up, then post again.";
const PROXY_WORDS =
  "Posts in waves are now signed by the author's own device, so a proxy can't post, edit or react for them.";
// The same refusals as 6529.io words them now.
const SETUP_WORDS_NOW =
  "Writes in waves that moved to the 6529 Network are signed by your device. On 6529.io, sign in again on this device to set it up, then try again. Apps and scripts need a device grant for the profile to sign posts, edits, deletes and reactions in these waves.";
const PROXY_WORDS_NOW =
  "In waves that moved to the 6529 Network, posts are signed by the author's own device, so a proxy can't post, edit, delete or react for them.";
const RATING_WORDS =
  "Ratings of chat posts in waves that moved to the 6529 Network can't be sent here. Send a +1 or -1 reaction, signed by your device, instead.";

const createBody = () =>
  ({ ...VECTORS.body }) as unknown as Parameters<typeof postDrop>[0];

/** The structured error common-api raises for the backend's 403. */
const signatureRequiredError = (words = SETUP_WORDS) =>
  Object.assign(new Error(words), {
    name: "ApiError",
    status: 403,
    response: {
      status: 403,
      body: JSON.stringify({ error: words, code: "DEVICE_SIGNATURE_REQUIRED" }),
    },
  });

/** What "Sign in again" leaves behind: a grant for this browser's key. */
async function setUpGrant() {
  const record = await ensureDeviceKey(ADDRESS);
  const now = Date.now();
  await saveDeviceGrant(
    ADDRESS,
    {
      id: VECTORS.authRef,
      wallet: ADDRESS,
      key_type: "ed25519",
      device_key: record.publicKeyHex,
      scopes: ["post", "edit", "delete", "react"],
      device_label: "Chrome on macOS",
      domain: "6529.io",
      issued_at: now,
      expires_at: now + 180 * DAY,
      created_at: now,
      revoked_at: null,
      last_used_at: null,
    } as ApiDeviceGrant,
    OWN_PROFILE_ID
  );
}

/** A stand-in for SignedWriteDecisionHost; "set up" signs in, then retries. */
type Answer = SigningDecision | "set up";
const prompts: PendingSigningDecision[] = [];
let answers: Answer[] = [];
let cleanup: (() => void)[] = [];

function mountDecisionHost() {
  cleanup.push(registerSigningDecisionHost("test-host"));
  cleanup.push(
    subscribeToSigningDecisions(() => {
      const current = getCurrentSigningDecision();
      if (!current || prompts.some((prompt) => prompt.id === current.id)) {
        return;
      }
      prompts.push(current);
      const answer = answers.shift();
      if (answer === "set up") {
        void setUpGrant().then(() =>
          resolveSigningDecision(current.id, "retry")
        );
      } else if (answer) {
        queueMicrotask(() => resolveSigningDecision(current.id, answer));
      }
    })
  );
}

const sentSignature = (
  mock: jest.Mock,
  call: number
): ApiDeviceSignature | undefined =>
  (
    mock.mock.calls[call]?.[0] as {
      body?: { device_signature?: ApiDeviceSignature };
    }
  ).body?.device_signature;

/** The structured error for a signature 6529.io rejected, keeping the grant. */
const rejectedSignatureError = (reason = "sequence was already used") =>
  Object.assign(new Error(`Invalid device signature: ${reason}`), {
    status: 400,
  });

/** Waits (with real timers) until the condition holds; WebCrypto is truly async. */
const waitUntil = async (condition: () => boolean) => {
  for (let attempt = 0; attempt < 200 && !condition(); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  expect(condition()).toBe(true);
};

const rejectionOf = async (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => {
      throw new Error("expected the write to be refused");
    },
    (error: unknown) => error
  );

describe("device-signed writes in a wave that needs this device's signature", () => {
  beforeAll(installNodeWebCrypto);
  beforeEach(() => {
    mockRecords.clear();
    globalThis.localStorage.clear();
    forgetWaveMoves();
    rememberWaveMove(WAVE_ID, true);
    // 6529.io has refused an unsigned write lately: the pre-check is on.
    forgetDeviceSignatureRequirement();
    noteDeviceSignatureRequired();
    mockPhase = "moved";
    mockEd25519 = true;
    mockWalletRole = OWN_PROFILE_ID;
    postMock.mockReset().mockResolvedValue({ id: "drop" });
    deleteMock.mockReset().mockResolvedValue(undefined);
    prompts.length = 0;
    answers = [];
    mountDecisionHost();
  });
  afterEach(() => {
    for (
      let current = getCurrentSigningDecision();
      current;
      current = getCurrentSigningDecision()
    ) {
      resolveSigningDecision(current.id, "cancel");
    }
    cleanup.forEach((undo) => undo());
    cleanup = [];
  });

  it("sends nothing without a grant, asks to sign in again, then signs and sends", async () => {
    answers = ["set up"];

    await expect(postDrop(createBody())).resolves.toEqual({ id: "drop" });

    expect(prompts).toEqual([
      expect.objectContaining({
        action: "post",
        reason: "setup-required",
        signatureRequired: true,
      }),
    ]);
    expect(postMock).toHaveBeenCalledTimes(1);
    expect(sentSignature(postMock, 0)).toEqual(
      expect.objectContaining({ grant_id: VECTORS.authRef })
    );
  });

  it("sends nothing when the user chooses not now", async () => {
    answers = ["cancel"];

    const error = await rejectionOf(postDrop(createBody()));

    expect(isSignedWriteCancelled(error)).toBe(true);
    expect(postMock).not.toHaveBeenCalled();
  });

  it("asks the same before an edit or a reaction", async () => {
    answers = ["cancel", "cancel"];

    await rejectionOf(
      postDropUpdate({ dropId: DROP_ID, waveId: WAVE_ID }, createBody())
    );
    await rejectionOf(
      sendDropReaction({ dropId: DROP_ID, waveId: WAVE_ID, reaction: ":+1:" })
    );

    expect(prompts.map(({ action, reason }) => ({ action, reason }))).toEqual([
      { action: "edit", reason: "setup-required" },
      { action: "react", reason: "setup-required" },
    ]);
    expect(postMock).not.toHaveBeenCalled();
  });

  it("says the browser can't sign when it has no Ed25519, and sends nothing", async () => {
    mockEd25519 = false;
    answers = ["cancel"];

    const error = await rejectionOf(postDrop(createBody()));

    expect(isSignedWriteCancelled(error)).toBe(true);
    expect(prompts).toEqual([
      expect.objectContaining({ reason: "browser-unsupported" }),
    ]);
    expect(postMock).not.toHaveBeenCalled();
  });

  it("asks to sign in again after 6529.io's refusal in a wave the page hadn't read, then retries signed", async () => {
    forgetWaveMoves();
    answers = ["set up"];
    postMock
      .mockRejectedValueOnce(signatureRequiredError())
      .mockResolvedValueOnce({ id: "drop" });

    await expect(postDrop(createBody())).resolves.toEqual({ id: "drop" });

    expect(prompts).toEqual([
      expect.objectContaining({ reason: "setup-required" }),
    ]);
    expect(postMock).toHaveBeenCalledTimes(2);
    expect(sentSignature(postMock, 0)).toBeUndefined();
    expect(sentSignature(postMock, 1)).toBeDefined();
  });

  it.each([
    ["earlier", SETUP_WORDS],
    ["current", SETUP_WORDS_NOW],
  ])(
    "reads the refusal from a legacy-string error in the %s words too",
    async (_label, words) => {
      forgetWaveMoves();
      answers = ["set up"];
      deleteMock.mockRejectedValueOnce(words).mockResolvedValueOnce(undefined);

      await sendDropReaction({
        dropId: DROP_ID,
        waveId: WAVE_ID,
        reaction: null,
      });

      expect(deleteMock).toHaveBeenCalledTimes(2);
      expect(deleteMock.mock.calls[0]![0]).toEqual({
        endpoint: `drops/${DROP_ID}/reaction`,
      });
      expect(deleteMock.mock.calls[1]![0]).toEqual(
        expect.objectContaining({
          body: { device_signature: expect.any(Object) },
        })
      );
    }
  );

  it("never offers an unsigned send where the wave needs the signature", async () => {
    // The grant 6529.io no longer accepts: signing in again, not unsigned.
    await setUpGrant();
    answers = ["cancel"];
    postMock.mockRejectedValueOnce(
      Object.assign(new Error("Invalid device signature: grant expired"), {
        status: 400,
      })
    );

    await rejectionOf(postDrop(createBody()));

    expect(prompts).toEqual([
      expect.objectContaining({
        reason: "setup-required",
        signatureRequired: true,
      }),
    ]);
    expect(postMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["earlier proxy words", PROXY_WORDS],
    ["current proxy words", PROXY_WORDS_NOW],
    // The session decides, whatever the words say.
    ["the own-device words", SETUP_WORDS_NOW],
  ])(
    "leaves a proxy's refusal as 6529.io words it, with no prompt (%s)",
    async (_label, words) => {
      mockWalletRole = "proxy-profile";
      const refusal = signatureRequiredError(words);
      postMock.mockRejectedValueOnce(refusal);

      await expect(postDrop(createBody())).rejects.toBe(refusal);

      expect(prompts).toEqual([]);
      expect(sentSignature(postMock, 0)).toBeUndefined();
    }
  );

  it("leaves a proxy's legacy-string refusal as it is too", async () => {
    forgetWaveMoves();
    mockWalletRole = "proxy-profile";
    deleteMock.mockRejectedValueOnce(PROXY_WORDS_NOW);

    await expect(
      sendDropReaction({ dropId: DROP_ID, waveId: WAVE_ID, reaction: null })
    ).rejects.toBe(PROXY_WORDS_NOW);

    expect(prompts).toEqual([]);
    expect(deleteMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a wave that stays on 6529.io or a direct message", false, "moved"],
    ["a moving wave before the switch-on", true, "frozen"],
  ])("sends unsigned as before in %s", async (_label, moves, phase) => {
    forgetWaveMoves();
    rememberWaveMove(WAVE_ID, moves);
    mockPhase = phase;

    await expect(postDrop(createBody())).resolves.toEqual({ id: "drop" });

    expect(prompts).toEqual([]);
    expect(sentSignature(postMock, 0)).toBeUndefined();
  });

  it("sends first, and asks only after 6529.io refuses, while no refusal has been seen", async () => {
    forgetDeviceSignatureRequirement();
    answers = ["set up"];
    postMock
      .mockRejectedValueOnce(signatureRequiredError())
      .mockResolvedValueOnce({ id: "drop" });

    await expect(postDrop(createBody())).resolves.toEqual({ id: "drop" });

    expect(sentSignature(postMock, 0)).toBeUndefined();
    expect(sentSignature(postMock, 1)).toBeDefined();
    // The refusal turns the pre-check on for the writes that follow.
    expect(isDeviceSignatureRequiredNow()).toBe(true);
  });

  it("sends as before once the last refusal is old", async () => {
    forgetDeviceSignatureRequirement();
    noteDeviceSignatureRequired(
      Date.now() - DEVICE_SIGNATURE_REQUIREMENT_TTL_MS - 1
    );

    await expect(postDrop(createBody())).resolves.toEqual({ id: "drop" });

    expect(prompts).toEqual([]);
    expect(sentSignature(postMock, 0)).toBeUndefined();
  });

  it("asks to sign in again, never to send unsigned, after a Try again that left no grant", async () => {
    answers = ["retry", "cancel"];

    await rejectionOf(postDrop(createBody()));

    expect(prompts.map(({ reason }) => reason)).toEqual([
      "setup-required",
      "setup-required",
    ]);
    expect(postMock).not.toHaveBeenCalled();
  });

  it("stops a write aborted while it waits for the user", async () => {
    const controller = new AbortController();
    const pending = postDrop(createBody(), { signal: controller.signal });
    await waitUntil(() => prompts.length === 1);

    controller.abort();

    expect(isSignedWriteCancelled(await rejectionOf(pending))).toBe(true);
    expect(postMock).not.toHaveBeenCalled();
  });

  it("offers no unsigned send when signing fails there", async () => {
    await setUpGrant();
    answers = ["cancel"];
    postMock.mockRejectedValueOnce(rejectedSignatureError());

    await rejectionOf(postDrop(createBody()));

    expect(prompts).toEqual([
      expect.objectContaining({ reason: "rejected", signatureRequired: true }),
    ]);
    expect(postMock).toHaveBeenCalledTimes(1);
  });

  it("asks to sign in again when 6529.io refuses a write the user chose to send unsigned", async () => {
    forgetWaveMoves();
    await setUpGrant();
    answers = ["unsigned", "set up"];
    postMock
      .mockRejectedValueOnce(rejectedSignatureError())
      .mockRejectedValueOnce(signatureRequiredError())
      .mockResolvedValueOnce({ id: "drop" });

    await expect(postDrop(createBody())).resolves.toEqual({ id: "drop" });

    expect(prompts.map(({ reason }) => reason)).toEqual([
      "rejected",
      "setup-required",
    ]);
    expect(sentSignature(postMock, 1)).toBeUndefined();
    expect(sentSignature(postMock, 2)).toBeDefined();
  });

  it("lets a 6529.io that takes no device signatures have the write unsigned", async () => {
    await setUpGrant();
    answers = ["unsigned"];
    postMock
      .mockRejectedValueOnce(
        Object.assign(new Error('"device_signature" is not allowed'), {
          status: 400,
        })
      )
      .mockResolvedValueOnce({ id: "drop" });

    await expect(postDrop(createBody())).resolves.toEqual({ id: "drop" });

    expect(prompts).toEqual([
      expect.objectContaining({
        reason: "unsupported",
        signatureRequired: false,
      }),
    ]);
    expect(sentSignature(postMock, 1)).toBeUndefined();
  });

  it("signs every waiting write after one sign-in", async () => {
    const asked = jest.spyOn(signingDecision, "requestSigningDecision");
    const post = postDrop(createBody());
    const reaction = sendDropReaction({
      dropId: DROP_ID,
      waveId: WAVE_ID,
      reaction: ":+1:",
    });
    await waitUntil(() => asked.mock.calls.length === 2);

    await setUpGrant();
    resolveSetupRequests("retry");

    await expect(post).resolves.toEqual({ id: "drop" });
    await reaction;
    expect(prompts).toHaveLength(1);
    expect(postMock).toHaveBeenCalledTimes(2);
    expect(sentSignature(postMock, 0)).toBeDefined();
    expect(sentSignature(postMock, 1)).toBeDefined();
    asked.mockRestore();
  });

  describe("before a composer clears a post", () => {
    const prepare = () =>
      prepareDeviceSignedWrite({ kind: DeviceEventKind.POST, wave: WAVE_ID });

    it("asks to sign in again and goes on once signed in", async () => {
      answers = ["set up"];

      await expect(prepare()).resolves.toBe(true);

      expect(prompts).toEqual([
        expect.objectContaining({ action: "post", reason: "setup-required" }),
      ]);
      expect(postMock).not.toHaveBeenCalled();
    });

    it("tells the composer to keep the post on Not now", async () => {
      answers = ["cancel"];

      await expect(prepare()).resolves.toBe(false);
    });

    it("goes on without asking when a grant can sign, or the wave takes unsigned posts", async () => {
      await setUpGrant();
      await expect(prepare()).resolves.toBe(true);

      mockRecords.clear();
      forgetWaveMoves();
      await expect(prepare()).resolves.toBe(true);

      expect(prompts).toEqual([]);
    });
  });

  it.each([
    ["the code with earlier words", signatureRequiredError(SETUP_WORDS), true],
    [
      "the code with current words",
      signatureRequiredError(SETUP_WORDS_NOW),
      true,
    ],
    ["earlier legacy words", SETUP_WORDS, true],
    ["current legacy words", SETUP_WORDS_NOW, true],
    [
      "the code with earlier proxy words",
      signatureRequiredError(PROXY_WORDS),
      false,
    ],
    [
      "the code with current proxy words",
      signatureRequiredError(PROXY_WORDS_NOW),
      false,
    ],
    ["earlier legacy proxy words", PROXY_WORDS, false],
    ["current legacy proxy words", PROXY_WORDS_NOW, false],
    [
      "the code with the chat-rating words",
      signatureRequiredError(RATING_WORDS),
      false,
    ],
    ["legacy chat-rating words", RATING_WORDS, false],
  ])("reads %s", (_label, error, isSetup) => {
    expect(isDeviceSetupRefusal(error)).toBe(isSetup);
  });

  it("never takes a proxy session's refusal for a setup one", () => {
    expect(
      isDeviceSetupRefusal(signatureRequiredError(SETUP_WORDS_NOW), {
        proxySession: true,
      })
    ).toBe(false);
    expect(isDeviceSetupRefusal(SETUP_WORDS, { proxySession: true })).toBe(
      false
    );
  });

  it("tells a setup refusal from a proxy's and from other errors", () => {
    expect(isDeviceSetupRefusal(signatureRequiredError())).toBe(true);
    expect(isDeviceSetupRefusal(SETUP_WORDS)).toBe(true);
    expect(
      isDeviceSetupRefusal(
        Object.assign(new Error("Forbidden"), {
          status: 403,
          response: {
            status: 403,
            body: JSON.stringify({ code: "DEVICE_SIGNATURE_REQUIRED" }),
          },
        })
      )
    ).toBe(true);
    expect(isDeviceSetupRefusal(signatureRequiredError(PROXY_WORDS))).toBe(
      false
    );
    expect(isDeviceSetupRefusal(PROXY_WORDS)).toBe(false);
    expect(
      isDeviceSetupRefusal(
        Object.assign(new Error("Forbidden"), { status: 403 })
      )
    ).toBe(false);
  });
});
