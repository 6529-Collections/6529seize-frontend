/**
 * Starts the signing worker (pq.worker.ts) as a module worker. `signer.ts`
 * imports this file dynamically, and only where `Worker` exists, because
 * Jest compiles TypeScript to CommonJS, where `import.meta` is a syntax
 * error.
 */
export function startPqWorker(): Worker {
  return new Worker(new URL("./pq.worker.ts", import.meta.url), {
    type: "module",
  });
}
