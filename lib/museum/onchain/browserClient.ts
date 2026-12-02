import "client-only";
import { createPublicClient, http } from "viem";
import { readRegistrySnapshot } from "./registry";

/** Browser verification uses the visitor's fetch, never the Node-only server transport. */
export function readBrowserRegistrySnapshot() {
  return readRegistrySnapshot(
    ({ chain, rpcUrl, timeoutMs, ...transportOptions }) =>
      createPublicClient({
        chain,
        transport: http(rpcUrl, { ...transportOptions, timeout: timeoutMs }),
      })
  );
}
