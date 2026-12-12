/**
 * Dedicated module worker of `PqSigner` (signer.ts). It loads the hash-checked
 * SLH-DSA-SHAKE-128s module and answers each request with one response of
 * the same id, so a signature never blocks the page's thread. The signer
 * sends one request at a time.
 *
 * Seeds and recovery secrets arrive as transferred copies; the worker
 * overwrites them with zeros after the call. Error responses carry only
 * `E2EE_PQ:` messages (see `pqErrorMessage`).
 */
import {
  isPqWorkerRequest,
  pqErrorMessage,
  resultTransfer,
  runPqRequest,
  wipeRequestSecrets,
  type PqWorkerResponse,
} from "./protocol";
import { loadPqWasm } from "./wasm";

const BAD_REQUEST = "E2EE_PQ:BAD_INPUT: malformed worker request";

function reply(response: PqWorkerResponse): void {
  self.postMessage(response, {
    transfer: response.ok ? resultTransfer(response.result) : [],
  });
}

async function handle(data: unknown): Promise<void> {
  if (!isPqWorkerRequest(data)) {
    const id =
      typeof data === "object" && data !== null && "id" in data
        ? data.id
        : undefined;
    if (typeof id === "number") {
      reply({ id, ok: false, error: BAD_REQUEST });
    }
    return;
  }
  let response: PqWorkerResponse;
  try {
    const wasm = await loadPqWasm();
    response = {
      id: data.id,
      ok: true,
      result: runPqRequest(wasm, data.request),
    };
  } catch (error: unknown) {
    response = { id: data.id, ok: false, error: pqErrorMessage(error) };
  } finally {
    wipeRequestSecrets(data.request);
  }
  reply(response);
}

// A dedicated worker hears only the page that started it, whose messages
// carry an empty origin; anything else must come from this origin.
self.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (event.origin !== "" && event.origin !== self.location.origin) {
    return;
  }
  void handle(event.data);
});
