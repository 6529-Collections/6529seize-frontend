/**
 * @jest-environment node
 *
 * The signing worker (lib/e2ee/pq/signer.ts, contract v1.3 section 11.8):
 * started from the bundled same-origin file the manifest names, a
 * background signature runs only in it (never in the page), and the
 * committed bundle is what its sources make. Jest has no Worker, so a stub
 * stands in for it here.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PQ_SIGNATURE_BYTES } from "@/lib/e2ee/pq/records";
import { PqSigner } from "@/lib/e2ee/pq/signer";
import {
  PQ_WASM_MANIFEST,
  PQ_WORKER_MANIFEST,
} from "@/lib/e2ee/pq/wasm/manifest";

const wasmBytes = (): Uint8Array =>
  new Uint8Array(
    readFileSync(join(process.cwd(), "public", PQ_WASM_MANIFEST.file))
  );

const SEED = new Uint8Array(48).fill(3);
const MESSAGE = new Uint8Array(32).fill(4);
const CONTEXT = new Uint8Array(0);

type WorkerBehaviour = (
  worker: StubWorker,
  message: { id: number; request: { op: string } }
) => void;

/** A Worker that records how it was started and answers as told. */
class StubWorker extends EventTarget {
  static started: { url: unknown; options: unknown }[] = [];
  static behaviour: WorkerBehaviour = () => undefined;
  terminated = false;

  constructor(url: unknown, options: unknown) {
    super();
    StubWorker.started.push({ url, options });
  }

  postMessage(message: { id: number; request: { op: string } }): void {
    queueMicrotask(() => StubWorker.behaviour(this, message));
  }

  terminate(): void {
    this.terminated = true;
  }

  reply(data: unknown): void {
    const event = new Event("message");
    Object.defineProperty(event, "data", { value: data });
    this.dispatchEvent(event);
  }

  fail(): void {
    this.dispatchEvent(new Event("error", { cancelable: true }));
  }
}

const globals = globalThis as { Worker?: unknown };

describe("PqSigner and its worker", () => {
  const original = globals.Worker;

  beforeEach(() => {
    StubWorker.started = [];
    StubWorker.behaviour = () => undefined;
  });

  afterEach(() => {
    if (original === undefined) {
      delete globals.Worker;
    } else {
      globals.Worker = original;
    }
  });

  it("starts the bundled worker from its same-origin path as a module worker", async () => {
    globals.Worker = StubWorker;
    const signature = new Uint8Array(PQ_SIGNATURE_BYTES).fill(9);
    StubWorker.behaviour = (worker, message) =>
      worker.reply({ id: message.id, ok: true, result: signature });
    const signer = new PqSigner();
    await expect(signer.canSignInBackground()).resolves.toBe(true);
    expect(StubWorker.started).toEqual([
      { url: PQ_WORKER_MANIFEST.file, options: { type: "module" } },
    ]);
    expect(PQ_WORKER_MANIFEST.file).toMatch(
      /^\/e2ee\/pq-worker-[0-9a-f]{16}\.js$/u
    );
    // A background signature runs there.
    await expect(
      signer.sign(SEED, MESSAGE, CONTEXT, { background: true })
    ).resolves.toEqual(signature);
    expect(StubWorker.started).toHaveLength(1);
  });

  it("never signs in the page in the background without a worker", async () => {
    delete globals.Worker;
    const signer = new PqSigner({ wasmBytes: wasmBytes() });
    await expect(signer.canSignInBackground()).resolves.toBe(false);
    await expect(
      signer.sign(SEED, MESSAGE, CONTEXT, { background: true })
    ).rejects.toThrow(/^E2EE_PQ:NO_WORKER: /u);
    // Nor makes a key there.
    await expect(
      signer.publicKeyFromSeed(SEED, { background: true })
    ).rejects.toThrow(/^E2EE_PQ:NO_WORKER: /u);
    // A call someone waits for still runs here.
    await expect(signer.publicKeyFromSeed(SEED)).resolves.toHaveLength(32);
  });

  it("never falls back to the page in the background when the worker fails", async () => {
    globals.Worker = StubWorker;
    StubWorker.behaviour = (worker) => worker.fail();
    const signer = new PqSigner({ wasmBytes: wasmBytes() });
    await expect(signer.canSignInBackground()).resolves.toBe(true);
    await expect(
      signer.sign(SEED, MESSAGE, CONTEXT, { background: true })
    ).rejects.toThrow(/^E2EE_PQ:NO_WORKER: /u);
    // From then on it knows there is no worker.
    await expect(signer.canSignInBackground()).resolves.toBe(false);
    await expect(
      signer.publicKeyFromSeed(SEED, { background: true })
    ).rejects.toThrow(/^E2EE_PQ:NO_WORKER: /u);
    await expect(signer.publicKeyFromSeed(SEED)).resolves.toHaveLength(32);
  });

  it("drops foreign messages before the shipped worker reads the request", async () => {
    const origin = "https://chat.example";
    const postMessage = jest.fn();
    const worker = Object.assign(new EventTarget(), {
      location: { origin },
      postMessage,
    });
    const originalSelf = Object.getOwnPropertyDescriptor(globalThis, "self");
    Object.defineProperty(globalThis, "self", {
      configurable: true,
      value: worker,
    });
    try {
      await jest.isolateModulesAsync(async () => {
        await import(join(process.cwd(), "public", PQ_WORKER_MANIFEST.file));
      });
      // An id without a request gets a synchronous error, never a WASM load.
      const send = (from: string) =>
        worker.dispatchEvent(
          new MessageEvent("message", { origin: from, data: { id: 7 } })
        );
      send("https://other.example");
      expect(postMessage).not.toHaveBeenCalled();
      send(origin);
      expect(postMessage).toHaveBeenCalledWith(
        {
          id: 7,
          ok: false,
          error: expect.stringMatching(/^E2EE_PQ:BAD_INPUT:/u),
        },
        { transfer: [] }
      );
      send("");
      expect(postMessage).toHaveBeenCalledTimes(2);
    } finally {
      if (originalSelf) {
        Object.defineProperty(globalThis, "self", originalSelf);
      } else {
        Reflect.deleteProperty(globalThis, "self");
      }
    }
  });

  it("ships the worker bundle its sources make", () => {
    const result = spawnSync(
      process.execPath,
      [join(process.cwd(), "scripts", "build-pq-wasm.cjs"), "--check-worker"],
      { encoding: "utf8" }
    );
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  }, 60_000);
});
