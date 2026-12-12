/* tslint:disable */
/* eslint-disable */

/**
 * keccak256 of `data` (32 bytes).
 */
export function keccak256(data: Uint8Array): Uint8Array;

/**
 * `{"algorithm":"SLH-DSA-SHAKE-128s","crate":"slh-dsa 0.2.0"}`
 */
export function moduleInfo(): string;

/**
 * The 32-byte public key `PK.seed || PK.root` of a 48-byte seed.
 */
export function publicKeyFromSeed(seed: Uint8Array): Uint8Array;

/**
 * The first 48 bytes of SHAKE256("6529 pq root v1" || secret) for a 32-byte
 * secret.
 */
export function rootSeedFromRecoverySecret(secret: Uint8Array): Uint8Array;

/**
 * Pure SLH-DSA-SHAKE-128s signature (7856 bytes). `addrnd` is 16 bytes
 * (hedged) or empty (deterministic); `context` is at most 255 bytes.
 */
export function sign(seed: Uint8Array, message: Uint8Array, context: Uint8Array, addrnd: Uint8Array): Uint8Array;

/**
 * Whether `signature` is a valid pure SLH-DSA-SHAKE-128s signature. Inputs
 * of the wrong length give `false`.
 */
export function verify(public_key: Uint8Array, message: Uint8Array, context: Uint8Array, signature: Uint8Array): boolean;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly keccak256: (a: number, b: number, c: number) => void;
    readonly moduleInfo: (a: number) => void;
    readonly publicKeyFromSeed: (a: number, b: number, c: number) => void;
    readonly rootSeedFromRecoverySecret: (a: number, b: number, c: number) => void;
    readonly sign: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly verify: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number) => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
