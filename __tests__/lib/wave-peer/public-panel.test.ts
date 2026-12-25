/** @jest-environment node */
import type { PeerAccount } from "@/lib/wave-peer/public-account";
import type { PeerInstallation } from "@/lib/wave-peer/public-installation";
import { PublicPanel } from "@/lib/wave-peer/public-panel";
import { clock, postingProfile, route } from "./public-fixture";

const mockRead = jest.fn();
const mockVerifier = jest.fn();
const mockAuthorize = jest.fn();
const mockWithdraw = jest.fn();
const mockPublish = jest.fn();
const mockCloseRelay = jest.fn();
const mockProof = jest.fn();
const mockRows = jest.fn();

jest.mock("@/lib/wave-peer/public-device", () => ({
  onPeerWithdrawal: () => () => undefined,
  readPeerDevice: () => mockRead(),
  consentState: () => "linked",
  linkedPeer: () => true,
  peerPaused: () => false,
}));
jest.mock("@/lib/wave-peer/public-head", () => ({
  createPeerVerifier: () => mockVerifier(),
  bindPeerView: (_: unknown, head: unknown) => head,
}));
jest.mock("@/lib/wave-peer/public-enrollment", () => ({
  verifyMembership: (_: unknown, _device: unknown, onInactive?: () => void) =>
    mockProof(onInactive),
  leavePeer: () => mockWithdraw(),
}));
jest.mock("@/lib/wave-peer/public-publish", () => ({
  publishPeerPost: () => mockPublish(),
}));
jest.mock("@/lib/wave-peer/public-relay", () => ({
  openPeerRelay: () => ({
    ready: () => true,
    close: mockCloseRelay,
    authorize: () => mockAuthorize(),
  }),
}));
jest.mock("@/lib/wave-peer/public-timeline", () => ({
  peerTimeline: () => ({
    clear: jest.fn(),
    list: () => mockRows(),
    renew: () => Promise.resolve(true),
    earliestExpiry: () => Infinity,
  }),
}));

const mockStop = jest.fn();
const mockDevice = (expires_at: number) => ({
  grant: { id: "saved", revoked_at: null, expires_at },
});

function install(
  failure?: "clockMismatch" | "accessDenied" | null,
  background?: PeerAccount["background"]
) {
  const life = new AbortController();
  const owner: PeerAccount = {
    background,
    viewer: { address: "0x" + "41".repeat(20), profileId: postingProfile },
    signal: life.signal,
    route,
    origin: "6529.io",
    until: clock + 100_000,
    close: () => life.abort(),
    current: () => !life.signal.aborted,
    request: jest.fn(),
  };
  let current = true;
  let lose: (() => void) | undefined;
  const view = (generation = 1) => ({
    current: () => current,
    watch: jest.fn(),
    generation,
    validUntilMs: Date.now() + 50_000,
    size: 2,
  });
  const observe = jest.fn(async () => (failure === undefined ? view() : null));
  const authority = {
    failure,
    observe,
    close: mockStop,
    watch: (fn: () => void) => {
      lose = fn;
    },
  };
  mockVerifier.mockReturnValue(authority);
  const sign = jest.fn();
  const panel = new PublicPanel(
    owner,
    { route } as PeerInstallation,
    sign,
    () => true
  );
  const release = panel.subscribe(jest.fn());
  panel.start();
  return {
    panel,
    owner,
    sign,
    life,
    observe,
    view,
    invalidate: () => {
      current = false;
      lose?.();
    },
    release: () => {
      release();
      panel.close();
    },
  };
}

beforeEach(() => {
  jest.useFakeTimers({ now: clock });
  jest.resetAllMocks();
  mockRead.mockResolvedValue(mockDevice(clock + 3600000));
  mockAuthorize.mockResolvedValue(true);
  mockProof.mockResolvedValue(true);
  mockWithdraw.mockResolvedValue(true);
  mockRows.mockReturnValue([{ id: "first" }]);
});

afterEach(() => {
  jest.useRealTimers();
});

it("holds a displayed log during ordinary renewal, blocks Send and clears the log before a new roster", async () => {
  const { panel, observe, view, release } = install();
  await jest.advanceTimersByTimeAsync(0);
  expect(panel.snapshot().phase).toBe("connected");
  const displayed = panel.snapshot().posts;
  const next = Promise.withResolvers<ReturnType<typeof view>>();
  observe.mockReturnValueOnce(next.promise);
  await jest.advanceTimersByTimeAsync(20_000);
  expect(panel.snapshot().phase).toBe("checking");
  expect(panel.snapshot().posts).toBe(displayed);
  expect(await panel.send("on hold")).toBe("held");
  expect(mockPublish).not.toHaveBeenCalled();
  const check = Promise.withResolvers<boolean>();
  mockProof.mockReturnValueOnce(check.promise);
  next.resolve(view(2));
  await jest.advanceTimersByTimeAsync(0);
  expect(panel.snapshot().posts).toHaveLength(0);
  expect(mockCloseRelay).toHaveBeenCalledTimes(1);
  mockRows.mockReturnValue([]);
  check.resolve(true);
  await jest.advanceTimersByTimeAsync(0);
  expect(panel.snapshot()).toMatchObject({
    phase: "connected",
    generation: 2,
    posts: [],
  });
  expect(mockAuthorize).toHaveBeenCalledTimes(2);
  release();
  expect(jest.getTimerCount()).toBe(0);
});

function backgroundFixture() {
  const next = new AbortController();
  const detach = jest.fn();
  const watch = jest.fn((_onLoss: () => void) => detach);
  const reopen = jest.fn<PeerAccount | null, []>();
  const panel = install(undefined, { watch, reopen });
  reopen.mockReturnValue({
    ...panel.owner,
    signal: next.signal,
    background: undefined,
    current: () => !next.signal.aborted,
    close: () => next.abort(),
  });
  return { ...panel, watch, reopen, detach, next };
}

it("closes on hiding and requires an explicit new check before displaying any posts", async () => {
  const { panel, life, observe, view, reopen, next, detach, sign, release } =
    backgroundFixture();
  await jest.advanceTimersByTimeAsync(0);
  expect(panel.snapshot().phase).toBe("connected");
  life.abort();
  expect(panel.snapshot()).toMatchObject({
    phase: "paused",
    generation: null,
    posts: [],
    peers: 0,
    canLeave: false,
  });
  expect(mockCloseRelay).toHaveBeenCalledTimes(1);
  expect(await panel.join()).toBe(false);
  expect(await panel.leave()).toBe(false);
  expect(await panel.send("hold")).toBe("held");
  await jest.advanceTimersByTimeAsync(60000);
  expect(reopen).not.toHaveBeenCalled();
  expect(observe).toHaveBeenCalledTimes(1);
  const pending = Promise.withResolvers<ReturnType<typeof view>>();
  observe.mockReturnValueOnce(pending.promise);
  mockRows.mockReturnValue([]);
  panel.retry();
  panel.retry();
  await jest.advanceTimersByTimeAsync(0);
  expect(reopen).toHaveBeenCalledTimes(1);
  expect(detach).toHaveBeenCalledTimes(1);
  expect(observe).toHaveBeenCalledTimes(2);
  expect(panel.snapshot()).toMatchObject({ phase: "pending", posts: [] });
  expect(mockAuthorize).toHaveBeenCalledTimes(1);
  pending.resolve(view());
  await jest.advanceTimersByTimeAsync(0);
  expect(mockProof).toHaveBeenCalledTimes(2);
  expect(mockAuthorize).toHaveBeenCalledTimes(2);
  expect(panel.snapshot()).toMatchObject({ phase: "connected", posts: [] });
  expect(mockPublish).not.toHaveBeenCalled();
  expect(sign).not.toHaveBeenCalled();
  expect(life.signal.aborted).toBe(true);
  release();
  expect(next.signal.aborted).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});

it("keeps delivery uncertain through a pause and never resends a pending post", async () => {
  const { panel, life, sign, release } = backgroundFixture();
  await jest.advanceTimersByTimeAsync(0);
  const send = Promise.withResolvers<string>();
  mockPublish.mockReturnValueOnce(send.promise);
  const result = panel.send("first");
  expect(panel.snapshot().phase).toBe("sending");
  life.abort();
  expect(panel.snapshot()).toMatchObject({
    phase: "paused",
    notice: null,
    deliveryUncertain: true,
  });
  panel.retry();
  await jest.advanceTimersByTimeAsync(0);
  send.resolve("accepted");
  expect(await result).toBe("uncertain");
  expect(panel.snapshot()).toMatchObject({
    phase: "connected",
    notice: null,
    deliveryUncertain: true,
  });
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(sign).not.toHaveBeenCalled();
  release();
});

it.each([0, 2])(
  "keeps a paused send unconfirmed while explaining only verified inactive membership (roster size %i)",
  async (size) => {
    const { panel, observe, view, life, sign, release } = backgroundFixture();
    await jest.advanceTimersByTimeAsync(0);
    const send = Promise.withResolvers<string>();
    mockPublish.mockReturnValueOnce(send.promise);
    const result = panel.send("once");
    life.abort();
    observe.mockResolvedValue({ ...view(), size });
    mockProof.mockImplementation((onInactive?: () => void) => {
      onInactive?.();
      return false;
    });

    panel.retry();
    await jest.advanceTimersByTimeAsync(4499);
    expect(panel.snapshot().phase).toBe("pending");
    await jest.advanceTimersByTimeAsync(1);
    expect(observe).toHaveBeenCalledTimes(5);
    expect(mockProof).toHaveBeenCalledTimes(size === 0 ? 2 : 5);
    send.resolve("accepted");
    expect(await result).toBe("uncertain");
    expect(panel.snapshot()).toMatchObject({
      phase: "offline",
      notice: "membershipInactive",
      deliveryUncertain: true,
      canLeave: true,
      posts: [],
    });
    expect(await panel.join()).toBe(false);
    expect(await panel.send("no")).toBe("held");
    expect(mockAuthorize).toHaveBeenCalledTimes(1);
    expect(mockWithdraw).not.toHaveBeenCalled();
    expect(mockPublish).toHaveBeenCalledTimes(1);
    expect(sign).not.toHaveBeenCalled();

    // A new check cannot reuse the previous inactivity finding.
    mockProof.mockResolvedValue(false);
    panel.retry();
    await jest.advanceTimersByTimeAsync(4500);
    expect(panel.snapshot()).toMatchObject({
      phase: "offline",
      notice: null,
      deliveryUncertain: true,
      canLeave: true,
    });
    expect(mockPublish).toHaveBeenCalledTimes(1);
    expect(mockWithdraw).not.toHaveBeenCalled();
    release();
  }
);

it("discards the pause on a session change and refuses to resume", async () => {
  const { panel, life, observe, watch, reopen, release } = backgroundFixture();
  await jest.advanceTimersByTimeAsync(0);
  life.abort();
  watch.mock.calls[0]?.[0]();
  panel.retry();
  expect(panel.snapshot()).toMatchObject({
    phase: "offline",
    notice: "sessionEnded",
    posts: [],
  });
  expect(reopen).not.toHaveBeenCalled();
  expect(observe).toHaveBeenCalledTimes(1);
  release();
});

it("fails closed when the original login cannot be reopened", async () => {
  const { panel, life, observe, reopen, release } = backgroundFixture();
  await jest.advanceTimersByTimeAsync(0);
  life.abort();
  reopen.mockReturnValue(null);
  panel.retry();
  expect(panel.snapshot()).toMatchObject({
    phase: "offline",
    notice: "sessionEnded",
    posts: [],
  });
  expect(observe).toHaveBeenCalledTimes(1);
  release();
});

it("withdraws from an authenticated account even if a pending renewal has failed", async () => {
  const { panel, observe, view, invalidate, release } = install();
  await jest.advanceTimersByTimeAsync(0);
  const next = Promise.withResolvers<ReturnType<typeof view>>();
  observe.mockReturnValueOnce(next.promise);
  await jest.advanceTimersByTimeAsync(20_000);
  invalidate();
  expect(panel.snapshot()).toMatchObject({
    phase: "pending",
    canLeave: true,
    posts: [],
  });
  expect(await panel.leave()).toBe(true);
  next.resolve(view());
  await jest.advanceTimersByTimeAsync(21_000);
  expect(panel.snapshot()).toMatchObject({
    phase: "left",
    canLeave: false,
    posts: [],
  });
  expect(mockAuthorize).toHaveBeenCalledTimes(1);
  expect(mockWithdraw).toHaveBeenCalledTimes(1);
  release();
});

it("offers an explicit join after the saved grant expires instead of retrying the old grant", async () => {
  mockRead.mockResolvedValue(mockDevice(clock));
  const { panel, release } = install();
  await jest.advanceTimersByTimeAsync(0);
  expect(panel.snapshot().phase).toBe("join");
  expect(mockProof).not.toHaveBeenCalled();
  expect(mockAuthorize).not.toHaveBeenCalled();
  release();
});

it("waits out the signing margin once and then offers Join without renewing a grant", async () => {
  mockRead.mockResolvedValue(mockDevice(clock + 60_000));
  const { panel, observe, release } = install();
  await jest.advanceTimersByTimeAsync(59_999);
  expect(panel.snapshot()).toMatchObject({
    phase: "pending",
    canLeave: true,
    posts: [],
  });
  expect(observe).not.toHaveBeenCalled();
  expect(mockProof).not.toHaveBeenCalled();
  expect(mockRead).toHaveBeenCalledTimes(1);
  expect(await panel.send("late")).toBe("held");
  await jest.advanceTimersByTimeAsync(1);
  expect(mockRead).toHaveBeenCalledTimes(2);
  expect(panel.snapshot().phase).toBe("join");
  expect(mockAuthorize).not.toHaveBeenCalled();
  expect(mockPublish).not.toHaveBeenCalled();
  release();
});

it("cancels the expiry wake when the user leaves during the signing margin", async () => {
  mockRead.mockResolvedValue(mockDevice(clock + 900));
  const { panel, observe, release } = install();
  await jest.advanceTimersByTimeAsync(100);
  expect(await panel.leave()).toBe(true);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(mockRead).toHaveBeenCalledTimes(1);
  expect(observe).not.toHaveBeenCalled();
  expect(panel.snapshot().phase).toBe("left");
  release();
});

it.each(["clockMismatch", "accessDenied", null] as const)(
  "keeps Join closed and reports only a confirmed verification issue (%s)",
  async (failure) => {
    mockRead.mockResolvedValue(undefined);
    const { panel, observe, sign, view, release } = install(failure);
    await jest.advanceTimersByTimeAsync(4499);
    expect(panel.snapshot()).toMatchObject({ phase: "pending", notice: null });
    await jest.advanceTimersByTimeAsync(1);
    expect(observe).toHaveBeenCalledTimes(4);
    expect(panel.snapshot()).toMatchObject({
      phase: "offline",
      notice: failure,
    });
    expect(await panel.join()).toBe(false);
    expect(sign).not.toHaveBeenCalled();
    expect(mockAuthorize).not.toHaveBeenCalled();

    observe.mockResolvedValueOnce(view());
    panel.retry();
    await jest.advanceTimersByTimeAsync(0);
    expect(panel.snapshot()).toMatchObject({ phase: "join", notice: null });
    expect(sign).not.toHaveBeenCalled();
    release();
  }
);

it.each([0, 2])(
  "requires explicit withdrawal and rechecking for confirmed inactive membership (roster size %i)",
  async (size) => {
    mockProof.mockImplementation((onInactive?: () => void) => {
      onInactive?.();
      return false;
    });
    const { panel, observe, sign, view, release } = install();
    observe.mockResolvedValue({ ...view(), size });
    await jest.advanceTimersByTimeAsync(4499);
    expect(panel.snapshot()).toMatchObject({ phase: "pending", notice: null });
    await jest.advanceTimersByTimeAsync(1);
    expect(observe).toHaveBeenCalledTimes(4);
    expect(mockProof).toHaveBeenCalledTimes(size === 0 ? 1 : 4);
    expect(panel.snapshot()).toMatchObject({
      phase: "offline",
      notice: "membershipInactive",
      canLeave: true,
      posts: [],
    });
    expect(await panel.join()).toBe(false);
    expect(await panel.send("blocked")).toBe("held");
    expect(mockAuthorize).not.toHaveBeenCalled();
    expect(mockWithdraw).not.toHaveBeenCalled();
    panel.retry();
    expect(panel.snapshot().notice).toBeNull();
    await jest.advanceTimersByTimeAsync(4500);
    expect(panel.snapshot().notice).toBe("membershipInactive");
    panel.suspend();
    expect(panel.snapshot()).toMatchObject({
      phase: "offline",
      canLeave: true,
      notice: null,
    });
    expect(mockWithdraw).not.toHaveBeenCalled();
    expect(await panel.leave()).toBe(true);
    expect(mockWithdraw).toHaveBeenCalledTimes(1);
    expect(panel.snapshot()).toMatchObject({ phase: "left", canLeave: false });
    mockRead.mockResolvedValue(undefined);
    panel.retry();
    await jest.advanceTimersByTimeAsync(0);
    expect(panel.snapshot()).toMatchObject({ phase: "join", notice: null });
    expect(sign).not.toHaveBeenCalled();
    expect(mockPublish).not.toHaveBeenCalled();
    release();
  }
);

it("does not infer an inactive membership from a relay failure", async () => {
  mockAuthorize.mockResolvedValue(false);
  const { panel, release } = install();
  await jest.advanceTimersByTimeAsync(4500);
  expect(panel.snapshot()).toMatchObject({
    phase: "offline",
    notice: null,
    canLeave: true,
  });
  expect(mockWithdraw).not.toHaveBeenCalled();
  release();
});

it("requires another sign-in after losing the login clock and permits only direct withdrawal", async () => {
  const { panel, invalidate, release } = install();
  await jest.advanceTimersByTimeAsync(0);
  mockVerifier.mockReturnValue(null);
  invalidate();
  await jest.advanceTimersByTimeAsync(1000);
  expect(panel.snapshot()).toMatchObject({
    phase: "offline",
    notice: "sessionEnded",
    canLeave: true,
    posts: [],
  });
  panel.retry();
  await jest.advanceTimersByTimeAsync(30_000);
  expect(mockVerifier).toHaveBeenCalledTimes(2);
  expect(await panel.send("stale")).toBe("held");
  expect(await panel.leave()).toBe(true);
  expect(mockPublish).not.toHaveBeenCalled();
  release();
});

it("rejects a delayed send result after an account switch without trying again", async () => {
  const { panel, life, release } = install();
  await jest.advanceTimersByTimeAsync(0);
  const send = Promise.withResolvers<string>();
  mockPublish.mockReturnValueOnce(send.promise);
  const result = panel.send("one send");
  life.abort();
  send.resolve("accepted");
  expect(await result).toBe("uncertain");
  expect(panel.snapshot()).toMatchObject({
    phase: "offline",
    notice: "sessionEnded",
    deliveryUncertain: false,
    posts: [],
    canLeave: false,
  });
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(mockCloseRelay).toHaveBeenCalledTimes(1);
  release();
});
