/**
 * Requests to the SLH-DSA-SHAKE-128s module and the message protocol between
 * `PqSigner` (signer.ts) and its worker (pq.worker.ts). The worker and the
 * signer's in-thread path both execute requests through {@link runPqRequest}.
 */
import type { PqWasmExports } from "./wasm";

/** One call into the module. Field names follow the wasm exports. */
export type PqRequest =
  | { readonly op: "keccak256"; readonly data: Uint8Array }
  | { readonly op: "rootSeedFromRecoverySecret"; readonly secret: Uint8Array }
  | { readonly op: "publicKeyFromSeed"; readonly seed: Uint8Array }
  | {
      readonly op: "sign";
      readonly seed: Uint8Array;
      readonly message: Uint8Array;
      readonly context: Uint8Array;
      readonly addrnd: Uint8Array;
    }
  | {
      readonly op: "verify";
      readonly publicKey: Uint8Array;
      readonly message: Uint8Array;
      readonly context: Uint8Array;
      readonly signature: Uint8Array;
    };

/** `verify` gives a boolean; every other operation gives bytes. */
export type PqResult = Uint8Array | boolean;

export interface PqWorkerRequest {
  readonly id: number;
  readonly request: PqRequest;
  /** Module URL for the worker's loader; the manifest path when absent. */
  readonly wasmUrl?: string;
}

export type PqWorkerResponse =
  | { readonly id: number; readonly ok: true; readonly result: PqResult }
  | { readonly id: number; readonly ok: false; readonly error: string };

const ERROR_PREFIX = "E2EE_PQ:";
export const PQ_INTERNAL_ERROR = "E2EE_PQ:INTERNAL: the signing module failed";
/** Prefix of a background call's error when no signing worker runs. */
export const PQ_NO_WORKER = "E2EE_PQ:NO_WORKER";

/** Byte fields of each operation, in wasm argument order. */
const BYTE_FIELDS: Readonly<Record<PqRequest["op"], readonly string[]>> = {
  keccak256: ["data"],
  rootSeedFromRecoverySecret: ["secret"],
  publicKeyFromSeed: ["seed"],
  sign: ["seed", "message", "context", "addrnd"],
  verify: ["publicKey", "message", "context", "signature"],
};

export function runPqRequest(
  wasm: PqWasmExports,
  request: PqRequest
): PqResult {
  switch (request.op) {
    case "keccak256":
      return wasm.keccak256(request.data);
    case "rootSeedFromRecoverySecret":
      return wasm.rootSeedFromRecoverySecret(request.secret);
    case "publicKeyFromSeed":
      return wasm.publicKeyFromSeed(request.seed);
    case "sign":
      return wasm.sign(
        request.seed,
        request.message,
        request.context,
        request.addrnd
      );
    case "verify":
      return wasm.verify(
        request.publicKey,
        request.message,
        request.context,
        request.signature
      );
  }
}

/**
 * A copy of `request` whose byte fields own new buffers, and those buffers
 * for a `postMessage` transfer list. The caller's arrays stay attached.
 */
export function transferableRequest(request: PqRequest): {
  readonly request: PqRequest;
  readonly transfer: ArrayBuffer[];
} {
  const transfer: ArrayBuffer[] = [];
  const copy = (bytes: Uint8Array): Uint8Array => {
    const owned = new Uint8Array(bytes);
    transfer.push(owned.buffer);
    return owned;
  };
  switch (request.op) {
    case "keccak256":
      return {
        request: { op: request.op, data: copy(request.data) },
        transfer,
      };
    case "rootSeedFromRecoverySecret":
      return {
        request: { op: request.op, secret: copy(request.secret) },
        transfer,
      };
    case "publicKeyFromSeed":
      return {
        request: { op: request.op, seed: copy(request.seed) },
        transfer,
      };
    case "sign":
      return {
        request: {
          op: request.op,
          seed: copy(request.seed),
          message: copy(request.message),
          context: copy(request.context),
          addrnd: copy(request.addrnd),
        },
        transfer,
      };
    case "verify":
      return {
        request: {
          op: request.op,
          publicKey: copy(request.publicKey),
          message: copy(request.message),
          context: copy(request.context),
          signature: copy(request.signature),
        },
        transfer,
      };
  }
}

/** The result's buffer for a `postMessage` transfer list. */
export function resultTransfer(result: PqResult): ArrayBuffer[] {
  return result instanceof Uint8Array && result.buffer instanceof ArrayBuffer
    ? [result.buffer]
    : [];
}

/** Overwrites the seed or recovery secret of a request with zeros. */
export function wipeRequestSecrets(request: PqRequest): void {
  if (request.op === "sign" || request.op === "publicKeyFromSeed") {
    request.seed.fill(0);
  } else if (request.op === "rootSeedFromRecoverySecret") {
    request.secret.fill(0);
  }
}

/**
 * The message of an `E2EE_PQ:` error, or a fixed internal error for anything
 * else, so foreign error text never reaches the caller or a log.
 */
export function pqErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.startsWith(ERROR_PREFIX)) {
    return error.message;
  }
  if (typeof error === "string" && error.startsWith(ERROR_PREFIX)) {
    return error;
  }
  return PQ_INTERNAL_ERROR;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOp(value: unknown): value is PqRequest["op"] {
  return typeof value === "string" && Object.hasOwn(BYTE_FIELDS, value);
}

function isPqRequest(value: unknown): value is PqRequest {
  if (!isRecord(value)) {
    return false;
  }
  const op = value["op"];
  return (
    isOp(op) &&
    BYTE_FIELDS[op].every((field) => value[field] instanceof Uint8Array)
  );
}

export function isPqWorkerRequest(value: unknown): value is PqWorkerRequest {
  return (
    isRecord(value) &&
    typeof value["id"] === "number" &&
    isPqRequest(value["request"]) &&
    (value["wasmUrl"] === undefined || typeof value["wasmUrl"] === "string")
  );
}

export function isPqWorkerResponse(value: unknown): value is PqWorkerResponse {
  if (!isRecord(value) || typeof value["id"] !== "number") {
    return false;
  }
  if (value["ok"] === true) {
    const result = value["result"];
    return result instanceof Uint8Array || typeof result === "boolean";
  }
  return value["ok"] === false && typeof value["error"] === "string";
}
