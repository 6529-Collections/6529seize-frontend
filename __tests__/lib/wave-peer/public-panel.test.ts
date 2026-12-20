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
  verifyMembership: () => mockProof(),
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

function install(failure?: "clockMismatch" | "accessDenied" | null) {
  const life = new AbortController();
  const owner: PeerAccount = {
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
    posts: [],
    canLeave: false,
  });
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(mockCloseRelay).toHaveBeenCalledTimes(1);
  release();
});
