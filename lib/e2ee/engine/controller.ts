import { asE2eeApiError } from "../api-errors";
import type { ApiE2eeDeviceGroup } from "../api-types";
import { E2EE_INITIAL_INBOX_WAIT_MS } from "../types";
import { type EngineContext, isActive, ownDeviceKey } from "./context";
import { RetryableError } from "./errors";
import { InboxDiscovery } from "./inbox-discovery";
import {
  groupChanges,
  noteStallFor,
  clearStallFor,
  releaseSendStallIfIdle,
  otherAddDelayMs,
  repairRoster,
  requiredChangesPlanner,
  rosterDelayMs,
  runGroupCommit,
  STALL_RETRY_MS,
} from "./maintenance";
import { requestWithDeadline, sleep } from "./runtime";
import { sendNext } from "./send";
import type { GroupRuntime } from "./store";
import { processInbox, tryCatchUp } from "./sync";

/** Orchestration: sync passes, maintenance, outbox flushing, timers, wakes. */

export const POLL_OPEN_MS = 5_000;
const POLL_IDLE_MS = 30_000;
const MAINTAIN_EVERY_MS = 10 * 60_000;
const WAKE_DEBOUNCE_MS = 50;
const WS_QUIET_MS = 60_000;

const isNetworkish = (error: unknown): boolean => {
  if (error instanceof RetryableError) {
    return true;
  }
  const apiError = asE2eeApiError(error);
  return (
    apiError !== null &&
    (apiError.status === 0 || apiError.status >= 500 || apiError.status === 429)
  );
};

const lastSeqByGroup = (
  serverGroups: readonly ApiE2eeDeviceGroup[] | null
): Map<string, number> =>
  new Map(
    (serverGroups ?? []).map((item) => [
      item.group.toLowerCase(),
      item.last_seq,
    ])
  );

/** The server lists items this device has not caught up with. */
const isBehind = (runtime: GroupRuntime, lastSeq: number): boolean =>
  lastSeq > Math.max(runtime.record.cursor, runtime.listedThrough ?? 0);

const swallowNetwork = async (task: Promise<unknown>): Promise<void> => {
  try {
    await task;
  } catch (error) {
    if (!isNetworkish(error)) {
      throw error;
    }
  }
};

interface ControllerHooks {
  /** Refreshes /e2ee/me (devices + KeyPackage pool). */
  refreshMe: () => Promise<void>;
  /** Called when the server reports this device revoked. */
  onOwnRevoked: () => Promise<void>;
  /** Called after every sync pass (e.g. resolve new members' profiles). */
  afterSync: () => Promise<void>;
  resumeLookups?: () => Promise<void>;
  /** Reads a person's post-quantum record again (D258(b)); never throws. */
  refreshPq?: (profileId: string) => Promise<void>;
}

export class EngineController {
  private readonly ctx: EngineContext;
  private readonly hooks: ControllerHooks;
  private readonly inbox: InboxDiscovery;
  private syncRun: Promise<void> | null = null;
  private syncAgain = false;
  private recheckInbox = false;
  private readonly flushes = new Map<string, Promise<void>>();
  private readonly flushAgain = new Set<string>();
  private readonly maintainedAt = new Map<string, number>();
  private lastFullSyncAt = 0;
  private unsubscribeWake: (() => void) | null = null;

  constructor(ctx: EngineContext, hooks: ControllerHooks) {
    this.ctx = ctx;
    this.hooks = hooks;
    this.inbox = new InboxDiscovery(ctx, {
      isReady: () => this.isReady(),
      onOwnRevoked: hooks.onOwnRevoked,
    });
  }

  private isReady(): boolean {
    return (
      !this.ctx.disposed &&
      !this.ctx.incomingPaused &&
      this.ctx.store.status === "ready" &&
      this.ctx.mls !== null
    );
  }

  private syncRepeat(): boolean {
    return this.syncAgain && this.isReady();
  }

  /** Background work is tracked (idle()) and never throws. */
  private background(task: () => Promise<unknown>): void {
    const promise = (async () => {
      try {
        await task();
      } catch (error) {
        if (!this.ctx.disposed) {
          this.ctx.store.error =
            error instanceof Error ? error.message : "E2EE_BACKGROUND";
          this.ctx.store.touch();
        }
      }
    })();
    void this.ctx.tasks.track(promise);
  }

  // -------------------------------------------------------------------------
  // Sync
  // -------------------------------------------------------------------------

  syncAll(recheckInbox = false): Promise<void> {
    this.recheckInbox ||= recheckInbox;
    if (this.syncRun) {
      this.syncAgain = true;
      return this.syncRun;
    }
    const run = (async () => {
      do {
        this.syncAgain = false;
        const recheck = this.recheckInbox;
        this.recheckInbox = false;
        await this.syncOnce(recheck);
      } while (this.syncRepeat());
    })().finally(() => {
      this.syncRun = null;
    });
    this.syncRun = run;
    return this.ctx.tasks.track(run);
  }

  private async deviceGroups(): Promise<ApiE2eeDeviceGroup[] | null> {
    try {
      return await requestWithDeadline(
        this.ctx.scheduler,
        E2EE_INITIAL_INBOX_WAIT_MS,
        (signal) => this.ctx.api.getDeviceGroups(ownDeviceKey(this.ctx), signal)
      );
    } catch (error) {
      const apiError = asE2eeApiError(error);
      if (apiError?.code === "E2EE_NOT_YOUR_DEVICE") {
        await this.hooks.onOwnRevoked();
        return null;
      }
      if (isNetworkish(error)) {
        return null;
      }
      throw error;
    }
  }

  private async syncOnce(recheckInbox: boolean): Promise<void> {
    if (!this.isReady()) {
      return;
    }
    this.lastFullSyncAt = this.ctx.now();
    const { groups, confirm } = await this.syncInbox(recheckInbox);
    if (!this.isReady()) {
      return;
    }
    await Promise.all([
      this.syncKnownGroups(groups),
      confirm ? this.inbox.confirm() : undefined,
    ]);
  }

  private async syncKnownGroups(
    serverGroups: ApiE2eeDeviceGroup[] | null
  ): Promise<void> {
    // The device listing comes first: maintenance below works from it (the
    // self-group claim budget needs one from the last 15 minutes).
    if (this.ctx.now() - this.ctx.lastMeAt >= MAINTAIN_EVERY_MS) {
      await this.guard(this.hooks.refreshMe());
    }
    if (!this.isReady()) {
      return;
    }
    const lastSeq = lastSeqByGroup(serverGroups);
    for (const [g, runtime] of [...this.ctx.store.groups]) {
      if (!isActive(runtime)) {
        continue;
      }
      const known = lastSeq.get(g);
      const behind = known === undefined || isBehind(runtime, known);
      await this.guard(
        this.syncGroup(g, { fetch: behind || serverGroups === null })
      );
    }
    await this.guard(this.hooks.afterSync());
  }

  /**
   * Catches up only the groups the server lists as having new items, and
   * flushes every group with sends still waiting. The open conversation's
   * fast poll and its catch-up on open use this, so their requests are the
   * same whichever chat is on screen and never name it: the server already
   * knows which groups gained items (D175, P60 §1).
   */
  async syncChanged(): Promise<void> {
    if (!this.isReady()) {
      return;
    }
    const serverGroups = await this.deviceGroups();
    if (!serverGroups || !this.isReady()) {
      return;
    }
    const behind = [...lastSeqByGroup(serverGroups)]
      .filter(([g, known]) => {
        const runtime = this.ctx.store.groups.get(g);
        return isActive(runtime) && isBehind(runtime, known);
      })
      .map(([g]) => g);
    await this.inOrder(behind, (g) => this.syncGroup(g));
    // Sends still waiting from an earlier failed or delayed attempt go out
    // on this pass too, in every group, whichever chat is open: a send is
    // never tied to a chat being opened. (Catching up flushes those above.)
    const caughtUp = new Set(behind);
    const pending = [...this.ctx.store.groups]
      .filter(
        ([g, runtime]) =>
          !caughtUp.has(g) && isActive(runtime) && runtime.outbox.size > 0
      )
      .map(([g]) => g);
    await this.inOrder(pending, (g) => this.flush(g));
  }

  /**
   * Runs a group task one group after another, as the full pass does: every
   * step runs in the engine's serial queue anyway, and running them in
   * parallel would only burst requests against the per-device rate limits.
   */
  private inOrder(
    groups: readonly string[],
    step: (g: string) => Promise<unknown>
  ): Promise<void> {
    return groups.reduce<Promise<void>>(
      (previous, g) => previous.then(() => this.guard(step(g))),
      Promise.resolve()
    );
  }

  /** One group's (or the pool's) failure must not stop the whole pass. */
  private async guard(task: Promise<unknown>): Promise<void> {
    try {
      await task;
    } catch (error) {
      if (this.ctx.disposed) {
        return;
      }
      this.ctx.store.error =
        error instanceof Error ? error.message : "E2EE_SYNC";
      this.ctx.store.touch();
    }
  }

  /** Check chat discovery independently of maintenance and cosmetic lookups. */
  private async syncInbox(recheck: boolean): Promise<{
    groups: ApiE2eeDeviceGroup[] | null;
    confirm: boolean;
  }> {
    this.inbox.begin(recheck);
    try {
      const inboxComplete = await this.pullInbox();
      if (!this.isReady()) return { groups: null, confirm: false };
      const groups = await this.deviceGroups();
      if (inboxComplete === null || groups === null) {
        this.inbox.update("failed");
      } else if (!inboxComplete) {
        this.inbox.update("pending");
      }
      return { groups, confirm: inboxComplete === true && groups !== null };
    } catch (error) {
      this.inbox.update("failed");
      throw error;
    }
  }

  private async pullInbox(): Promise<boolean | null> {
    try {
      return await this.ctx.queue.run(() => processInbox(this.ctx));
    } catch (error) {
      // The inbox is the first own-device call of a pass. Check a revocation
      // here if it arrived before the WebSocket hint.
      if (asE2eeApiError(error)?.code === "E2EE_NOT_YOUR_DEVICE") {
        await this.hooks.onOwnRevoked();
        return null;
      }
      if (isNetworkish(error)) return null;
      throw error;
    }
  }

  /** Catch up one group, then run due maintenance and flush its outbox. */
  async syncGroup(
    g: string,
    options: { fetch: boolean } = { fetch: true }
  ): Promise<void> {
    const runtime = this.ctx.store.groups.get(g);
    if (!this.isReady() || !isActive(runtime)) {
      return;
    }
    const changed = options.fetch
      ? await this.ctx.queue.run(() => tryCatchUp(this.ctx, runtime))
      : false;
    const due =
      changed ||
      runtime.record.selfUpdateRequested ||
      runtime.record.rosterCheckNeeded ||
      this.ctx.now() - (this.maintainedAt.get(g) ?? 0) >= MAINTAIN_EVERY_MS;
    if (due && isActive(runtime)) {
      await this.maintain(g);
    }
    if (runtime.outbox.size > 0 && isActive(runtime)) {
      await this.flush(g);
    }
  }

  // -------------------------------------------------------------------------
  // Maintenance (8.2, 8.4, 8.5)
  // -------------------------------------------------------------------------

  private armRetry(g: string): void {
    this.ctx.timers.arm(`retry:${g}`, STALL_RETRY_MS, () => {
      this.background(async () => {
        await this.maintain(g);
        await this.flush(g);
      });
    });
  }

  /** When group `g`'s periodic maintenance is next due (debug status). */
  nextMaintenanceAt(g: string): number {
    return (this.maintainedAt.get(g) ?? 0) + MAINTAIN_EVERY_MS;
  }

  async maintain(g: string): Promise<void> {
    const runtime = this.ctx.store.groups.get(g);
    if (!this.isReady() || !isActive(runtime)) {
      return;
    }
    this.maintainedAt.set(g, this.ctx.now());
    await runGroupCommit(
      this.ctx,
      g,
      requiredChangesPlanner({
        ctx: this.ctx,
        includeOtherAdds: false,
        allowSelfUpdate: true,
      }),
      () => {
        this.armRetry(g);
      }
    );
    await this.scheduleFollowUps(g);
  }

  private async scheduleFollowUps(g: string): Promise<void> {
    const runtime = this.ctx.store.groups.get(g);
    if (!this.isReady() || !isActive(runtime)) {
      return;
    }
    let otherAdds = 0;
    try {
      const changes = await this.ctx.queue.run(() =>
        groupChanges(this.ctx, runtime, { onlyOwnAdds: false })
      );
      otherAdds = changes.otherAdds.length;
    } catch (error) {
      if (!isNetworkish(error)) {
        throw error;
      }
    }
    if (otherAdds > 0) {
      this.ctx.timers.arm(`adds:${g}`, otherAddDelayMs(this.ctx), () => {
        this.background(() => this.addOtherDevices(g));
      });
    }
    if (runtime.record.rosterCheckNeeded) {
      this.ctx.timers.arm(`roster:${g}`, rosterDelayMs(this.ctx), () => {
        this.background(() => this.rosterCheck(g));
      });
    }
  }

  /** 8.4: other members' devices after the random delay, re-checked. */
  async addOtherDevices(g: string): Promise<void> {
    if (!this.isReady()) {
      return;
    }
    await runGroupCommit(
      this.ctx,
      g,
      requiredChangesPlanner({
        ctx: this.ctx,
        includeOtherAdds: true,
        allowSelfUpdate: false,
      }),
      () => {
        this.armRetry(g);
      }
    );
    const runtime = this.ctx.store.groups.get(g);
    if (runtime?.record.rosterCheckNeeded) {
      this.ctx.timers.arm(`roster:${g}`, rosterDelayMs(this.ctx), () => {
        this.background(() => this.rosterCheck(g));
      });
    }
  }

  async rosterCheck(g: string): Promise<void> {
    const runtime = this.ctx.store.groups.get(g);
    if (!this.isReady() || !isActive(runtime)) {
      return;
    }
    await swallowNetwork(
      this.ctx.queue.run(async () => {
        await tryCatchUp(this.ctx, runtime);
        if (isActive(runtime)) {
          await repairRoster(this.ctx, runtime);
        }
      })
    );
  }

  // -------------------------------------------------------------------------
  // Outbox (8.3)
  // -------------------------------------------------------------------------

  flush(g: string): Promise<void> {
    const running = this.flushes.get(g);
    if (running) {
      this.flushAgain.add(g);
      return running;
    }
    const run = (async () => {
      do {
        this.flushAgain.delete(g);
        await this.flushOnce(g);
      } while (this.flushAgain.has(g) && this.isReady());
    })().finally(() => {
      this.flushes.delete(g);
    });
    this.flushes.set(g, run);
    return this.ctx.tasks.track(run);
  }

  private async flushOnce(g: string): Promise<void> {
    let attempt = 0;
    while (this.isReady()) {
      const runtime = this.ctx.store.groups.get(g);
      if (!isActive(runtime) || runtime.outbox.size === 0) {
        releaseSendStallIfIdle(this.ctx, runtime);
        return;
      }
      const commit = await runGroupCommit(
        this.ctx,
        g,
        requiredChangesPlanner({
          ctx: this.ctx,
          includeOtherAdds: false,
          allowSelfUpdate: false,
        }),
        () => {
          this.armRetry(g);
        }
      );
      if (commit.kind === "delayed") {
        return;
      }
      const step = await this.ctx.queue.run(() => sendNext(this.ctx, runtime));
      if (step === "failed") {
        runtime.sendFailingSince ??= this.ctx.now();
        if (noteStallFor(this.ctx, runtime)) {
          this.armRetry(g);
          return;
        }
        await sleep(
          this.ctx.scheduler,
          Math.min(STALL_RETRY_MS, 250 * 2 ** attempt)
        );
        attempt += 1;
        continue;
      }
      runtime.sendFailingSince = null;
      clearStallFor(this.ctx, runtime);
      attempt = 0;
      if (step === "empty" || step === "inactive") {
        return;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Wake events (5) and polling
  // -------------------------------------------------------------------------

  startBackground(): void {
    const subscribe = this.ctx.options.onWake;
    if (subscribe && !this.unsubscribeWake) {
      this.unsubscribeWake = subscribe((event) => {
        this.onWake(event);
      });
    }
    this.armPoll();
  }

  /**
   * Takes in no new history (sync, polling, wake events) until
   * resumeIncoming(): every sync path checks isReady().
   */
  pauseIncoming(): void {
    this.ctx.incomingPaused = true;
    this.stopBackground();
  }

  /** Takes in history again and catches up on what arrived meanwhile. */
  resumeIncoming(): void {
    if (!this.ctx.incomingPaused) {
      return;
    }
    this.ctx.incomingPaused = false;
    if (this.isReady()) {
      this.startBackground();
      this.background(() => this.syncAll());
    }
  }

  /** Stops wake events and polling; startBackground() resumes both. */
  stopBackground(): void {
    this.unsubscribeWake?.();
    this.unsubscribeWake = null;
    this.ctx.timers.cancel("poll");
    this.inbox.stop();
  }

  /**
   * Re-arms the poll timer now, at the cadence for the current state. Called
   * when a conversation opens so its 5 s polling starts at once instead of
   * after the idle 30 s timer armed earlier.
   */
  restartPolling(): void {
    if (this.isReady()) {
      this.armPoll();
    }
  }

  private armPoll(): void {
    // Not ready (wiped, expired, disposed): a poll in flight does not re-arm.
    if (this.ctx.options.polling === false || !this.isReady()) {
      return;
    }
    const wsQuiet = this.ctx.now() - this.ctx.lastWakeAt > WS_QUIET_MS;
    const open = this.openConversation();
    const ms = open && wsQuiet ? POLL_OPEN_MS : POLL_IDLE_MS;
    this.ctx.timers.arm(
      "poll",
      ms,
      () => {
        this.background(async () => {
          try {
            await this.pollOnce(open);
          } finally {
            this.armPoll();
          }
        });
      },
      false
    );
  }

  private openConversation(): string | null {
    const g = this.ctx.openConversation;
    return g !== null && this.ctx.now() <= this.ctx.openUntil ? g : null;
  }

  private async pollOnce(open: string | null): Promise<void> {
    if (!this.isReady()) {
      return;
    }
    if (open && this.ctx.now() - this.lastFullSyncAt < POLL_IDLE_MS) {
      await this.syncChanged();
      return;
    }
    await this.syncAll();
  }

  private debounce(key: string, task: () => Promise<unknown>): void {
    this.ctx.timers.arm(key, WAKE_DEBOUNCE_MS, () => {
      this.background(task);
    });
  }

  onWake(event: { type: string; data: unknown }): void {
    if (!this.isReady()) {
      return;
    }
    if (event.type === "E2EE_LOOKUP_RESUME") {
      this.debounce(
        "lookup-resume",
        () => this.hooks.resumeLookups?.() ?? Promise.resolve()
      );
      return;
    }
    this.ctx.lastWakeAt = this.ctx.now();
    const data = (
      typeof event.data === "object" && event.data !== null ? event.data : {}
    ) as Record<string, unknown>;
    const group =
      typeof data["group"] === "string" ? data["group"].toLowerCase() : null;
    const profileId =
      typeof data["profile_id"] === "string" ? data["profile_id"] : null;
    const deviceKey =
      typeof data["device_key"] === "string"
        ? data["device_key"].toLowerCase()
        : null;
    switch (event.type) {
      case "E2EE_GROUP_EVENT":
      case "E2EE_ROSTER_CHANGED":
        if (group) {
          this.debounce(`sync:${group}`, () => this.syncGroup(group));
        }
        break;
      case "E2EE_WELCOME":
        this.debounce("inbox", () => this.syncAll());
        break;
      case "E2EE_DEVICE_ADDED":
      case "E2EE_DEVICE_REVOKED":
        if (profileId && deviceKey) {
          this.onDeviceEvent(
            event.type === "E2EE_DEVICE_REVOKED",
            profileId,
            deviceKey
          );
        }
        break;
      case "E2EE_PQ_CHANGED":
        if (profileId) {
          this.onPqChanged(profileId);
        }
        break;
      default:
        break;
    }
  }

  /**
   * A person's post-quantum record changed (an enrolment, a grant or an
   * approval-key announcement, D258(b)). The cached record no longer
   * decides an add by itself (pq-state.ts noteChanged: an add reads it
   * again first). The event's own work runs at most once a minute per
   * person, events in between coalescing, since each read downloads the
   * whole record: their record and devices are read again, this profile's
   * own state is refreshed when it is theirs, and the chats they are in
   * are maintained (devices approved now get added).
   */
  onPqChanged(profileId: string): void {
    const wait = this.ctx.pq.noteChanged(profileId);
    this.ctx.timers.arm(
      `pq:${profileId}`,
      Math.max(WAKE_DEBOUNCE_MS, wait),
      () => {
        this.ctx.pq.noteEventRefresh(profileId);
        this.ctx.directory.invalidateProfile(profileId);
        this.background(() => this.refreshAfterPqChange(profileId));
      }
    );
  }

  private async refreshAfterPqChange(profileId: string): Promise<void> {
    if (profileId === this.ctx.profileId) {
      await this.hooks.refreshMe();
    } else {
      await this.hooks.refreshPq?.(profileId);
    }
    for (const [g, runtime] of this.ctx.store.groups) {
      if (
        isActive(runtime) &&
        runtime.record.members.some((leaf) => leaf.profileId === profileId)
      ) {
        this.debounce(`maintain:${g}`, () => this.maintain(g));
      }
    }
  }

  /**
   * Device added/revoked (5): invalidates caches and flags the affected
   * groups. Returns those groups; schedules their maintenance unless the
   * caller runs it (`schedule` false).
   */
  onDeviceEvent(
    revoked: boolean,
    profileId: string,
    deviceKey: string,
    schedule = true
  ): string[] {
    this.ctx.directory.invalidateProfile(profileId);
    this.ctx.directory.invalidateDevice(deviceKey);
    // Its approval and announced key are read again with the device list.
    this.ctx.pq.invalidate(profileId);
    if (revoked && deviceKey === this.ctx.device?.deviceKey) {
      this.background(() => this.hooks.onOwnRevoked());
      return [];
    }
    if (profileId === this.ctx.profileId && schedule) {
      this.background(() => this.hooks.refreshMe());
    }
    const affected: string[] = [];
    for (const [g, runtime] of this.ctx.store.groups) {
      const member = runtime.record.members.some(
        (leaf) => leaf.profileId === profileId
      );
      if (!isActive(runtime) || !member) {
        continue;
      }
      if (revoked && profileId === this.ctx.profileId) {
        runtime.record.selfUpdateRequested = true;
      }
      affected.push(g);
      if (schedule) {
        this.debounce(`maintain:${g}`, () => this.maintain(g));
      }
    }
    return affected;
  }
}
