/**
 * Loader for the SLH-DSA-SHAKE-128s (FIPS 205) WebAssembly module that signs
 * and verifies encrypted chat device approvals.
 *
 * The module is built from `native/pq-wasm` by `6529 run build:pq-wasm` and
 * served from `public/e2ee/` under a content-hashed name. Before
 * instantiating, the loader checks the bytes against the SHA-256 in
 * `manifest.ts`, which ships inside the reviewed JS bundle. A swapped or
 * corrupted binary is refused.
 *
 * Import this module only through a dynamic `import()` so neither the glue
 * nor the binary enters the main bundle. `lib/e2ee/pq/signer.ts` runs it in a
 * Web Worker.
 */
import initPqWasm, {
  keccak256,
  moduleInfo,
  publicKeyFromSeed,
  rootSeedFromRecoverySecret,
  sign,
  verify,
} from "./generated/pq_wasm";
import { PQ_WASM_MANIFEST } from "./manifest";

export { PQ_WASM_MANIFEST } from "./manifest";

/** The module surface returned by {@link loadPqWasm}. */
export interface PqWasmExports {
  readonly keccak256: typeof keccak256;
  readonly rootSeedFromRecoverySecret: typeof rootSeedFromRecoverySecret;
  readonly publicKeyFromSeed: typeof publicKeyFromSeed;
  readonly sign: typeof sign;
  readonly verify: typeof verify;
  readonly moduleInfo: typeof moduleInfo;
}

interface LoadPqWasmOptions {
  /** Module bytes supplied by the caller (tests, desktop). Still hash-checked. */
  readonly bytes?: Uint8Array | undefined;
  /** URL to fetch instead of the manifest path (for example a CDN prefix). */
  readonly url?: string | undefined;
}

const LOAD_ERROR = "E2EE_PQ:LOAD_FAILED";
const INTEGRITY_ERROR = "E2EE_PQ:INTEGRITY";

let loading: Promise<PqWasmExports> | null = null;

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

async function fetchModule(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(`${LOAD_ERROR}: ${url} returned ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function verifyModule(bytes: Uint8Array<ArrayBuffer>): Promise<void> {
  // Typed as optional: older WebViews and plain-HTTP origins lack WebCrypto.
  const subtle: SubtleCrypto | undefined = (globalThis as { crypto?: Crypto })
    .crypto?.subtle;
  if (subtle === undefined) {
    throw new Error(`${LOAD_ERROR}: WebCrypto is not available`);
  }
  if (bytes.byteLength !== PQ_WASM_MANIFEST.bytes) {
    throw new Error(
      `${INTEGRITY_ERROR}: module size does not match the manifest`
    );
  }
  const digest = toHex(await subtle.digest("SHA-256", bytes));
  if (digest !== PQ_WASM_MANIFEST.sha256) {
    throw new Error(
      `${INTEGRITY_ERROR}: module hash does not match the manifest`
    );
  }
}

async function instantiate(options: LoadPqWasmOptions): Promise<PqWasmExports> {
  const bytes = options.bytes
    ? new Uint8Array(options.bytes)
    : await fetchModule(options.url ?? PQ_WASM_MANIFEST.file);
  await verifyModule(bytes);
  await initPqWasm({ module_or_path: bytes });
  return Object.freeze({
    keccak256,
    rootSeedFromRecoverySecret,
    publicKeyFromSeed,
    sign,
    verify,
    moduleInfo,
  });
}

/**
 * Fetch (unless `bytes` is given), verify and instantiate the module once.
 * Later calls return the same instance; a failed load can be retried.
 */
export function loadPqWasm(
  options: LoadPqWasmOptions = {}
): Promise<PqWasmExports> {
  loading ??= instantiateOnce(options);
  return loading;
}

async function instantiateOnce(
  options: LoadPqWasmOptions
): Promise<PqWasmExports> {
  try {
    return await instantiate(options);
  } catch (error: unknown) {
    loading = null;
    throw error;
  }
}
