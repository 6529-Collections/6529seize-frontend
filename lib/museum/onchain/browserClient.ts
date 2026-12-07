import "client-only";
import { createPublicClient, http, type HttpTransportConfig } from "viem";
import { readRegistrySnapshot } from "./registry";

type FetchFn = NonNullable<HttpTransportConfig["fetchFn"]>;

/**
 * The visitor's fetch, with `signal` added to each RPC request. viem passes
 * its own timeout signal in `init.signal`, and both stay in force. Setting
 * `fetchOptions.signal` instead would replace the timeout signal, so a hung
 * request would never time out. viem does not retry an aborted request.
 */
function fetchWithSignal(signal: AbortSignal): FetchFn {
  return (input, init) =>
    fetch(input, {
      ...init,
      signal:
        init?.signal === undefined || init.signal === null
          ? signal
          : AbortSignal.any([init.signal, signal]),
    });
}

/**
 * Browser verification uses the visitor's fetch, never the Node-only server
 * transport. `signal` stops the read's RPC requests.
 */
export function readBrowserRegistrySnapshot(signal?: AbortSignal) {
  return readRegistrySnapshot(
    ({ chain, rpcUrl, timeoutMs, ...transportOptions }) =>
      createPublicClient({
        chain,
        transport: http(rpcUrl, {
          ...transportOptions,
          timeout: timeoutMs,
          ...(signal === undefined ? {} : { fetchFn: fetchWithSignal(signal) }),
        }),
      })
  );
}
