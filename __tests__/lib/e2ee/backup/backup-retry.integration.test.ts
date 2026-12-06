/**
 * @jest-environment node
 *
 * Integration: when a failed backup run is tried again, a generation that
 * disappears partway through an upload, and history that changes while a
 * run reads it. Real OpenMLS WASM engines + fake backup server.
 */
import { E2eeApiError } from "@/lib/e2ee/api";
import type { E2eeBackupApi } from "@/lib/e2ee/backup/api";
import { E2eeBackupManager } from "@/lib/e2ee/backup/manager";
import {
  type BackupStateStore,
  createMemoryBackupStateStore,
} from "@/lib/e2ee/backup/state";
import {
  createFakeBackupServer,
  type FakeBackupServer,
} from "../support/fakeBackupServer";
import {
  addUser,
  createWorld,
  settle,
  type TestDevice,
  type World,
} from "../support/harness";

jest.setTimeout(180_000);

const DEBOUNCE_MS = 30_000;
const FIVE_MINUTES = 5 * 60_000;
const ONE_HOUR = 60 * 60_000;

/**
 * A scheduler that records the delays it is asked for and runs nothing, so
 * a timer still pending is one that would fire.
 */
function recordingScheduler() {
  const delays: number[] = [];
  const live = new Map<unknown, { ms: number; callback: () => void }>();
  // Its own counter: the tests clear `delays`, and a handle must never repeat.
  let lastHandle = 0;
  return {
    delays,
    /** Delays of the timers set and not cleared. */
    pending: () => [...live.values()].map((timer) => timer.ms),
    /** Runs the pending timers now, as if they came due. */
    fireAll: () => {
      const due = [...live.values()];
      live.clear();
      for (const timer of due) {
        timer.callback();
      }
    },
    scheduler: {
      setTimeout: (callback: () => void, ms: number) => {
        delays.push(ms);
        lastHandle += 1;
        live.set(lastHandle, { ms, callback });
        return lastHandle;
      },
      clearTimeout: (handle: unknown) => {
        live.delete(handle);
      },
    },
  };
}

const errorCode = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code ?? "unknown";
  }
  return null;
};

/** The engine's store, for its coalesced change notice. */
interface NotifyingStore {
  readonly notifyScheduled: boolean;
  subscribe(listener: () => void): () => void;
}

/**
 * The engine's store tells subscribers about changes on a short coalesced
 * timer. Waits for a pending notice (and any it leads to), so the backup
 * manager, subscribed earlier and told first, has heard about every change
 * before a test checks what it scheduled.
 */
async function engineNotified(device: TestDevice): Promise<void> {
  const store = (
    device.engine as unknown as { ctx?: { store?: Partial<NotifyingStore> } }
  ).ctx?.store;
  // Fail loudly if the store changes shape, rather than racing or hanging.
  if (
    typeof store?.notifyScheduled !== "boolean" ||
    typeof store.subscribe !== "function"
  ) {
    throw new Error("The engine store no longer exposes its pending notice");
  }
  const notifying = store as NotifyingStore;
  while (notifying.notifyScheduled) {
    await new Promise<void>((resolve) => {
      const unsubscribe = notifying.subscribe(() => {
        unsubscribe();
        resolve();
      });
    });
  }
}

interface Setup {
  readonly world: World;
  readonly server: FakeBackupServer;
  readonly device: TestDevice;
  /** Sends a message in the one chat and lets it settle. */
  readonly say: (text: string) => Promise<void>;
}

async function setUp(name: string): Promise<Setup> {
  const world = await createWorld();
  const server = createFakeBackupServer(world.clock.now);
  const alice = await addUser(world, `alice${name}`);
  await addUser(world, `bob${name}`);
  const device = alice.primary;
  const g = await device.engine.createConversation({
    profileIds: [`bob${name}`],
    kind: "dm",
  });
  await settle(world);
  const say = async (text: string) => {
    await device.engine.send(g, { text });
    await settle(world);
    await engineNotified(device);
  };
  await say("before backup");
  return { world, server, device, say };
}

const messagesIn = (backup: E2eeBackupManager): number =>
  backup.getSnapshot().counts?.messages ?? 0;

/** A started manager with a first backup in place. */
async function backedUp(
  { world, device }: Setup,
  api: E2eeBackupApi,
  scheduler: ReturnType<typeof recordingScheduler>["scheduler"],
  state: BackupStateStore = createMemoryBackupStateStore()
): Promise<E2eeBackupManager> {
  const backup = new E2eeBackupManager({
    profileId: device.profileId,
    engine: device.engine,
    api,
    state,
    now: world.clock.now,
    scheduler,
    debounceMs: DEBOUNCE_MS,
  });
  await backup.start();
  await expect(backup.confirmBackup(await backup.prepareBackup())).resolves.toBe(
    true
  );
  return backup;
}

describe("E2EE backup retries and interrupted runs", () => {
  it("leaves full storage alone until asked again, not every five minutes or on each message", async () => {
    const setup = await setUp("quota");
    const timers = recordingScheduler();
    const real = setup.server.clientFor(setup.device.profileId);
    let duringUpload: (() => Promise<void>) | null = null;
    const api: E2eeBackupApi = {
      ...real,
      appendChunk: async (backupId, body) => {
        const arrive = duringUpload;
        duringUpload = null;
        await arrive?.();
        return real.appendChunk(backupId, body);
      },
    };
    const backup = await backedUp(setup, api, timers.scheduler);

    const backedUpMessages = messagesIn(backup);
    setup.server.quotaBytes = 1;
    await setup.say("no room for this one");
    // A message arrives while the failing run uploads: new history queues
    // the usual debounced run before the failure is known.
    duringUpload = () => setup.say("arrived during the failing upload");
    timers.delays.length = 0;
    await expect(errorCode(backup.backupNow())).resolves.toBe(
      "E2EE_BACKUP_QUOTA"
    );
    expect(backup.getSnapshot().lastError).toBe("E2EE_BACKUP_QUOTA");
    expect(timers.delays).toContain(DEBOUNCE_MS);
    // The failure drops that run and sets no retry timer...
    expect(timers.pending()).toEqual([]);
    // ...and new history doesn't start one: the same upload would fail the
    // same way.
    await setup.say("still no room");
    expect(timers.pending()).toEqual([]);

    // Asked again with room (Back up now, or a new recovery code): it
    // uploads, and new history starts runs again.
    setup.server.quotaBytes = 256 * 1024 * 1024;
    await expect(backup.backupNow()).resolves.toBe(true);
    expect(backup.getSnapshot()).toMatchObject({
      lastError: null,
      uploading: false,
    });
    expect(messagesIn(backup)).toBe(backedUpMessages + 3);
    await setup.say("after the space came back");
    expect(timers.pending()).toEqual([DEBOUNCE_MS]);
    backup.dispose();
  });

  it("tries a used-up upload budget again in an hour and a network error in five minutes", async () => {
    const setup = await setUp("ratelimit");
    const timers = recordingScheduler();
    const real = setup.server.clientFor(setup.device.profileId);
    let failure: Error | null = null;
    const api: E2eeBackupApi = {
      ...real,
      appendChunk: async (backupId, body) => {
        if (failure) {
          throw failure;
        }
        return real.appendChunk(backupId, body);
      },
    };
    const backup = await backedUp(setup, api, timers.scheduler);
    const backedUpMessages = messagesIn(backup);

    failure = new E2eeApiError({
      message: "daily budget",
      status: 429,
      code: "E2EE_RATE_LIMITED",
    });
    await setup.say("over today's budget");
    timers.delays.length = 0;
    await expect(errorCode(backup.backupNow())).resolves.toBe(
      "E2EE_RATE_LIMITED"
    );
    // In an hour, and not on every new message meanwhile.
    expect(timers.pending()).toEqual([ONE_HOUR]);
    await setup.say("still over the budget");
    expect(timers.pending()).toEqual([ONE_HOUR]);

    failure = new Error("network down");
    timers.delays.length = 0;
    await expect(errorCode(backup.backupNow())).resolves.toBe(
      "E2EE_BACKUP_FAILED"
    );
    // Soon: in five minutes, or sooner on the next change.
    expect(timers.pending()).toEqual([FIVE_MINUTES]);
    await setup.say("while the network is down");
    expect(timers.pending()).toEqual([DEBOUNCE_MS]);

    failure = null;
    await expect(backup.backupNow()).resolves.toBe(true);
    expect(backup.getSnapshot().lastError).toBeNull();
    expect(messagesIn(backup)).toBe(backedUpMessages + 3);
    backup.dispose();
  });

  it("doesn't let a run that came due during a failing upload repeat it", async () => {
    const setup = await setUp("queued");
    const timers = recordingScheduler();
    const real = setup.server.clientFor(setup.device.profileId);
    let appends = 0;
    let duringUpload: (() => Promise<void>) | null = null;
    const api: E2eeBackupApi = {
      ...real,
      appendChunk: async (backupId, body) => {
        appends += 1;
        const arrive = duringUpload;
        duringUpload = null;
        await arrive?.();
        return real.appendChunk(backupId, body);
      },
    };
    const backup = await backedUp(setup, api, timers.scheduler);

    setup.server.quotaBytes = 1;
    await setup.say("no room for this one");
    // A message arrives mid-upload and its debounced run comes due at once:
    // it waits behind the upload that is about to fail.
    duringUpload = async () => {
      await setup.say("arrived during the failing upload");
      timers.fireAll();
    };
    appends = 0;
    await expect(errorCode(backup.backupNow())).resolves.toBe(
      "E2EE_BACKUP_QUOTA"
    );
    // Let the queued run take its turn: it must not upload again.
    await backup.refresh();
    expect(appends).toBe(1);
    expect(timers.pending()).toEqual([]);
    backup.dispose();
  });

  it("still runs the retry timer's own run after the failure that set it", async () => {
    const setup = await setUp("retrytimer");
    const timers = recordingScheduler();
    const real = setup.server.clientFor(setup.device.profileId);
    let limited = false;
    const api: E2eeBackupApi = {
      ...real,
      appendChunk: async (backupId, body) => {
        if (limited) {
          throw new E2eeApiError({
            message: "daily budget",
            status: 429,
            code: "E2EE_RATE_LIMITED",
          });
        }
        return real.appendChunk(backupId, body);
      },
    };
    const backup = await backedUp(setup, api, timers.scheduler);
    const backedUpMessages = messagesIn(backup);

    limited = true;
    await setup.say("over today's budget");
    await expect(errorCode(backup.backupNow())).resolves.toBe(
      "E2EE_RATE_LIMITED"
    );
    expect(timers.pending()).toEqual([ONE_HOUR]);
    // The hour passes and the budget is back: the retry goes ahead.
    limited = false;
    timers.fireAll();
    await backup.refresh();
    expect(backup.getSnapshot().lastError).toBeNull();
    expect(messagesIn(backup)).toBe(backedUpMessages + 1);
    backup.dispose();
  });

  it("drops a generation turned off elsewhere partway through an upload, without retrying", async () => {
    const setup = await setUp("gone");
    const timers = recordingScheduler();
    const state = createMemoryBackupStateStore();
    const real = setup.server.clientFor(setup.device.profileId);
    let turnOffAfterAppend = false;
    const api: E2eeBackupApi = {
      ...real,
      appendChunk: async (backupId, body) => {
        const chunk = await real.appendChunk(backupId, body);
        if (turnOffAfterAppend) {
          // Another device turns backup off right after this chunk landed:
          // the run's next request finds the generation gone (404).
          turnOffAfterAppend = false;
          await real.deleteAll();
        }
        return chunk;
      },
    };
    const backup = await backedUp(setup, api, timers.scheduler, state);

    await setup.say("uploaded just before the generation went away");
    turnOffAfterAppend = true;
    timers.delays.length = 0;
    await expect(errorCode(backup.backupNow())).resolves.toBe(
      "E2EE_BACKUP_REPLACED"
    );
    // The device forgets the gone generation and reads the server afresh.
    expect(backup.getSnapshot()).toMatchObject({
      phase: "off",
      busy: false,
      lastError: "E2EE_BACKUP_REPLACED",
    });
    await expect(state.get(setup.device.profileId)).resolves.toBeNull();
    expect(setup.server.generations(setup.device.profileId)).toEqual([]);
    // Nothing to carry on with: no retry, and new history starts no run.
    expect(timers.pending()).toEqual([]);
    await setup.say("after backup was turned off");
    expect(timers.pending()).toEqual([]);
    backup.dispose();
  });

  it("uploads a message that arrives while a run reads history before saying it's up to date", async () => {
    const setup = await setUp("midread");
    const timers = recordingScheduler();
    const backup = await backedUp(
      setup,
      setup.server.clientFor(setup.device.profileId),
      timers.scheduler
    );
    const backedUpMessages = messagesIn(backup);

    const engine = setup.device.engine;
    const read = engine.backupHistory.bind(engine);
    jest.spyOn(engine, "backupHistory").mockImplementationOnce(async () => {
      // The read finishes, then a message arrives before the run uploads.
      const history = await read();
      await setup.say("arrived during the read");
      return history;
    });

    // The first run uploads the older read, sees the engine changed, reads
    // again and uploads the new message too: only then is it up to date.
    await expect(backup.backupNow()).resolves.toBe(true);
    expect(backup.getSnapshot()).toMatchObject({
      uploading: false,
      lastError: null,
    });
    expect(messagesIn(backup)).toBe(backedUpMessages + 1);
    backup.dispose();
  });
});
