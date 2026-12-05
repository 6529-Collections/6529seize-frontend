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

/** A scheduler that records the delays it is asked for and runs nothing. */
function recordingScheduler() {
  const delays: number[] = [];
  return {
    delays,
    scheduler: {
      setTimeout: (_callback: () => void, ms: number) => {
        delays.push(ms);
        return delays.length;
      },
      clearTimeout: () => undefined,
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
  };
  await say("before backup");
  return { world, server, device, say };
}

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
    const backup = await backedUp(
      setup,
      setup.server.clientFor(setup.device.profileId),
      timers.scheduler
    );

    setup.server.quotaBytes = 1;
    await setup.say("no room for this one");
    timers.delays.length = 0;
    await expect(errorCode(backup.backupNow())).resolves.toBe(
      "E2EE_BACKUP_QUOTA"
    );
    expect(backup.getSnapshot().lastError).toBe("E2EE_BACKUP_QUOTA");
    // No retry timer, and new history doesn't start a run either: the same
    // upload would fail the same way.
    expect(timers.delays).toEqual([]);
    await setup.say("still no room");
    expect(timers.delays).toEqual([]);

    // Asked again with room (Back up now, or a new recovery code): it
    // uploads, and new history starts runs again.
    setup.server.quotaBytes = 256 * 1024 * 1024;
    await expect(backup.backupNow()).resolves.toBe(true);
    expect(backup.getSnapshot()).toMatchObject({
      lastError: null,
      uploading: false,
      counts: { chats: 1, messages: 3 },
    });
    await setup.say("after the space came back");
    expect(timers.delays).toEqual([DEBOUNCE_MS]);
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
    expect(timers.delays).toEqual([ONE_HOUR]);
    await setup.say("still over the budget");
    expect(timers.delays).toEqual([ONE_HOUR]);

    failure = new Error("network down");
    timers.delays.length = 0;
    await expect(errorCode(backup.backupNow())).resolves.toBe(
      "E2EE_BACKUP_FAILED"
    );
    // Soon: in five minutes, or sooner on the next change.
    expect(timers.delays).toEqual([FIVE_MINUTES]);
    await setup.say("while the network is down");
    expect(timers.delays).toEqual([FIVE_MINUTES, DEBOUNCE_MS]);

    failure = null;
    await expect(backup.backupNow()).resolves.toBe(true);
    expect(backup.getSnapshot()).toMatchObject({
      lastError: null,
      counts: { messages: 4 },
    });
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
    expect(timers.delays).toEqual([]);
    await setup.say("after backup was turned off");
    expect(timers.delays).toEqual([]);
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
    expect(backup.getSnapshot().counts).toEqual({ chats: 1, messages: 1 });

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
      counts: { chats: 1, messages: 2 },
    });
    backup.dispose();
  });
});
