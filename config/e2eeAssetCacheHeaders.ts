// The WebAssembly modules of encrypted messages live in public/e2ee under
// content-hashed names, `<module>-<first 16 hex of its SHA-256>.wasm`: the
// OpenMLS module `mls-wasm-*` (scripts/build-mls-wasm.cjs) and the SLH-DSA
// device-approval module `pq-wasm-*` (scripts/build-pq-wasm.cjs), beside the
// signing worker that runs the latter, `pq-worker-*.js` (same script). The
// build scripts delete their older hashed files on rebuild. Next serves
// public files with max-age=0, so every sign-in and engine start would
// revalidate 1.8 MB. A new build gets a new name, so a year-long immutable
// policy never pins stale bytes; the loaders still check the modules' bytes
// against the bundled SHA-256 before use. Only hashed names match the rule.
export const e2eeAssetCacheHeaders = {
  source:
    "/e2ee/:file((?:mls|pq)-wasm-[0-9a-f]{16}\\.wasm|pq-worker-[0-9a-f]{16}\\.js)",
  headers: [
    { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
  ],
};
