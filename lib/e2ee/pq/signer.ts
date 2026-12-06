/**
 * Typed client of the SLH-DSA-SHAKE-128s module (`lib/e2ee/pq/wasm`) that
 * signs encrypted chat device approvals.
 *
 * A signature takes about two seconds of computation (1.9 to 2.0 s per
 * signature in Node 24 on an x86-64 server, December 2026), so in a browser the
 * signer runs the module in a dedicated module Web Worker (`pq.worker.ts`).
 * Where `Worker` is missing (Node, Jest, server rendering), or the worker
 * fails to start or load, it runs the module in the calling thread, which then
 * blocks for the length of each call.
 *
 * Requests run one at a time, in call order. Byte arguments are copied before
 * they go to the worker, so the caller's arrays stay usable and the caller
 * decides when to wipe its own seeds. Errors are `Error("E2EE_PQ:<CODE>:
 * <message>")`; messages name lengths and states, never input bytes.
 */
import {
  isPqWorkerResponse,
  PQ_INTERNAL_ERROR,
  pqErrorMessage,
  runPqRequest,
  transferableRequest,
  type PqRequest,
  type PqResult,
  type PqWorkerRequest,
} from "./protocol";

/** Length of the hedged signing randomness (FIPS 205 `opt_rand`). */
const ADDRND_BYTES = 16;
const NO_RANDOMNESS =
  "E2EE_PQ:NO_RANDOMNESS: crypto.getRandomValues is not available";
const TERMINATED = "E2EE_PQ:TERMINATED: the signer was terminated";

export interface PqSignerOptions {
  /** Module URL instead of the manifest path, in the worker and in-thread. */
  readonly wasmUrl?: string;
  /** Module bytes for the in-thread path (tests, desktop). Still hash-checked. */
  readonly wasmBytes?: Uint8Array;
  /** `false` runs the module in the calling thread even where Worker exists. */
  readonly useWorker?: boolean;
}

interface PendingRequest {
  readonly id: number;
  readonly resolve: (result: PqResult) => void;
  readonly reject: (error: Error) => void;
}

/** The worker stopped or never started; the request runs in-thread instead. */
class WorkerUnavailableError extends Error {}

function expectBytes(result: PqResult): Uint8Array {
  if (result instanceof Uint8Array) {
    return result;
  }
  throw new Error(PQ_INTERNAL_ERROR);
}

function expectBoolean(result: PqResult): boolean {
  if (typeof result === "boolean") {
    return result;
  }
  throw new Error(PQ_INTERNAL_ERROR);
}

function freshAddrnd(): Uint8Array {
  // Typed as optional: plain-HTTP origins and old runtimes lack WebCrypto.
  const webCrypto: Crypto | undefined = (globalThis as { crypto?: Crypto })
    .crypto;
  if (webCrypto === undefined) {
    throw new Error(NO_RANDOMNESS);
  }
  return webCrypto.getRandomValues(new Uint8Array(ADDRND_BYTES));
}

export class PqSigner {
  private readonly options: PqSignerOptions;
  private worker: Worker | null = null;
  private workerFailed = false;
  private pending: PendingRequest | null = null;
  private nextId = 1;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: PqSignerOptions = {}) {
    this.options = options;
  }

  /** The 32-byte public key `PK.seed || PK.root` of a 48-byte seed. */
  async publicKeyFromSeed(seed: Uint8Array): Promise<Uint8Array> {
    return expectBytes(await this.enqueue({ op: "publicKeyFromSeed", seed }));
  }

  /**
   * Hedged pure SLH-DSA-SHAKE-128s signature (7856 bytes) of `message` under
   * `context` (at most 255 bytes, empty allowed) with the key of a 48-byte
   * seed. The 16 bytes of `addrnd` come from `crypto.getRandomValues`.
   */
  async sign(
    seed: Uint8Array,
    message: Uint8Array,
    context: Uint8Array
  ): Promise<Uint8Array> {
    const addrnd = freshAddrnd();
    return expectBytes(
      await this.enqueue({ op: "sign", seed, message, context, addrnd })
    );
  }

  /**
   * Whether `signature` is a valid pure SLH-DSA-SHAKE-128s signature of
   * `message` under `context` and a 32-byte public key. Wrong lengths give
   * `false`.
   */
  async verify(
    publicKey: Uint8Array,
    message: Uint8Array,
    context: Uint8Array,
    signature: Uint8Array
  ): Promise<boolean> {
    return expectBoolean(
      await this.enqueue({
        op: "verify",
        publicKey,
        message,
        context,
        signature,
      })
    );
  }

  /** The 48-byte root seed of a 32-byte recovery secret. */
  async rootSeedFromRecoverySecret(secret: Uint8Array): Promise<Uint8Array> {
    return expectBytes(
      await this.enqueue({ op: "rootSeedFromRecoverySecret", secret })
    );
  }

  /** keccak256 of `data` (32 bytes). */
  async keccak256(data: Uint8Array): Promise<Uint8Array> {
    return expectBytes(await this.enqueue({ op: "keccak256", data }));
  }

  /**
   * Stops the worker. A request in the worker rejects with
   * `E2EE_PQ:TERMINATED`; a later call starts a new worker.
   */
  terminate(): void {
    this.worker?.terminate();
    this.worker = null;
    const pending = this.pending;
    this.pending = null;
    pending?.reject(new Error(TERMINATED));
  }

  private enqueue(request: PqRequest): Promise<PqResult> {
    const run = this.queue.then(() => this.dispatch(request));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async dispatch(request: PqRequest): Promise<PqResult> {
    const worker = await this.startWorker();
    if (worker !== null) {
      try {
        return await this.postToWorker(worker, request);
      } catch (error: unknown) {
        if (!(error instanceof WorkerUnavailableError)) {
          throw error;
        }
      }
    }
    return this.runInThread(request);
  }

  private async startWorker(): Promise<Worker | null> {
    if (this.worker !== null) {
      return this.worker;
    }
    if (
      this.workerFailed ||
      this.options.useWorker === false ||
      typeof Worker === "undefined"
    ) {
      return null;
    }
    try {
      const { startPqWorker } = await import("./start-worker");
      const worker = startPqWorker();
      worker.addEventListener("message", (event: MessageEvent<unknown>) => {
        this.onWorkerMessage(event.data);
      });
      worker.addEventListener("error", (event: Event) => {
        event.preventDefault();
        this.onWorkerFailure(worker);
      });
      worker.addEventListener("messageerror", () => {
        this.onWorkerFailure(worker);
      });
      this.worker = worker;
      return worker;
    } catch {
      // For example a cross-origin script URL or a blocking CSP.
      this.workerFailed = true;
      return null;
    }
  }

  private postToWorker(worker: Worker, request: PqRequest): Promise<PqResult> {
    return new Promise<PqResult>((resolve, reject) => {
      const id = this.nextId;
      this.nextId += 1;
      this.pending = { id, resolve, reject };
      const copy = transferableRequest(request);
      const message: PqWorkerRequest =
        this.options.wasmUrl === undefined
          ? { id, request: copy.request }
          : { id, request: copy.request, wasmUrl: this.options.wasmUrl };
      try {
        worker.postMessage(message, copy.transfer);
      } catch {
        this.pending = null;
        reject(new WorkerUnavailableError());
      }
    });
  }

  private onWorkerMessage(data: unknown): void {
    const pending = this.pending;
    if (
      pending === null ||
      !isPqWorkerResponse(data) ||
      data.id !== pending.id
    ) {
      return;
    }
    this.pending = null;
    if (data.ok) {
      pending.resolve(data.result);
    } else {
      pending.reject(new Error(pqErrorMessage(data.error)));
    }
  }

  /** The worker script failed to load or crashed: run in-thread from now on. */
  private onWorkerFailure(worker: Worker): void {
    if (this.worker !== worker) {
      return;
    }
    worker.terminate();
    this.worker = null;
    this.workerFailed = true;
    const pending = this.pending;
    this.pending = null;
    pending?.reject(new WorkerUnavailableError());
  }

  private async runInThread(request: PqRequest): Promise<PqResult> {
    try {
      const { loadPqWasm } = await import("./wasm");
      const wasm = await loadPqWasm({
        bytes: this.options.wasmBytes,
        url: this.options.wasmUrl,
      });
      return runPqRequest(wasm, request);
    } catch (error: unknown) {
      throw new Error(pqErrorMessage(error));
    }
  }
}
