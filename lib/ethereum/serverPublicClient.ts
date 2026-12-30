import { readLimitedText } from "@/lib/fetch/limitedBody";
import { discardResponse } from "@/lib/fetch/fetchDeadline";
import { fetchPublicUrl, parsePublicUrl } from "@/lib/security/urlGuard";
import {
  createPublicClient,
  fallback,
  http,
  HttpRequestError,
  isHex,
  shouldThrow,
  TimeoutError,
  type CcipRequestParameters,
  type Chain,
  type Hex,
  type FallbackTransport,
  type HttpTransport,
  type HttpTransportConfig,
  type PublicClient,
  type Transport,
} from "viem";

const CCIP_GATEWAY_TIMEOUT_MS = 4_000;
const CCIP_GATEWAY_MAX_BYTES = 256 * 1024;
const CCIP_GATEWAY_MAX_URLS = 3;

type ServerPublicClientOptions<chain extends Chain> = {
  readonly chain: chain;
  readonly timeoutMs: number;
  /** Omit to use the chain's default public RPC URL. */
  readonly rpcUrl?: string | undefined;
  readonly retryCount?: number;
  readonly retryDelay?: number;
  readonly onFetchRequest?: HttpTransportConfig["onFetchRequest"];
  /**
   * Groups contract reads made in the same tick into Multicall3 calls, so a
   * page that reads many contracts at once sends a few RPC requests, not dozens.
   */
  readonly multicallBatch?: boolean;
  /** Further RPC URLs tried in turn when the first fails or rate-limits. */
  readonly fallbackRpcUrls?: readonly string[];
  /**
   * Shared by the clients of one job, such as one registry load. Once a
   * request to the first URL fails with an error the fallback moves past,
   * `failed` is set, and every later request through a client that shares it
   * skips that URL. Used only with `fallbackRpcUrls`.
   */
  readonly firstRpcUrlState?: FirstRpcUrlState;
};

export type FirstRpcUrlState = { failed: boolean };

/**
 * The first transport of a fallback, made to refuse at once after it has
 * failed: the fallback then goes straight to the next URL instead of waiting
 * for a URL that hangs on every request. A revert is an answer: the fallback
 * throws it instead of moving on, and it does not count as a failure.
 *
 * viem's own timeout covers a request only until its response headers, so a
 * body that stalls after them would hang the request with no error. Each
 * request through this transport also races its own timer of `timeoutMs`,
 * which counts as a failure when it fires.
 */
function skippedAfterFailure(
  transport: HttpTransport,
  state: FirstRpcUrlState,
  timeoutMs: number
): Transport {
  return (parameters) => {
    const inner = transport(parameters);
    const url = inner.value?.url ?? "";
    const request = (async (args, options) => {
      if (state.failed) {
        throw new HttpRequestError({
          url,
          details: "Skipped: this RPC URL failed earlier in the same job.",
        });
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new TimeoutError({ body: args, url }));
        }, timeoutMs);
        if (typeof timer === "object") timer.unref();
      });
      try {
        return await Promise.race([inner.request(args, options), limit]);
      } catch (error) {
        if (error instanceof Error && !shouldThrow(error)) state.failed = true;
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }) as typeof inner.request;
    return { ...inner, request };
  };
}

function toGatewayError(url: string, error: unknown): HttpRequestError {
  if (error instanceof HttpRequestError) {
    return error;
  }
  return new HttpRequestError({
    url,
    details: error instanceof Error ? error.message : String(error),
  });
}

function parseGatewayJsonData(url: string, text: string): unknown {
  try {
    return (JSON.parse(text) as { readonly data?: unknown } | null)?.data;
  } catch {
    throw new HttpRequestError({
      url,
      details: "Gateway returned invalid JSON.",
    });
  }
}

/**
 * Mirrors viem's default EIP-3668 gateway request, but only over HTTPS through
 * the guarded public-URL fetcher, with a deadline and a response size cap.
 */
async function requestGateway(
  url: string,
  { data, requestOptions, sender }: Omit<CcipRequestParameters, "urls">
): Promise<Hex> {
  const method = url.includes("{data}") ? "GET" : "POST";
  const gatewayUrl = parsePublicUrl(
    url.replaceAll("{sender}", sender.toLowerCase()).replaceAll("{data}", data),
    { allowedProtocols: ["https:"] }
  );
  const response = await fetchPublicUrl(
    gatewayUrl,
    {
      method,
      signal: requestOptions?.signal ?? null,
      ...(method === "POST"
        ? {
            body: JSON.stringify({ data, sender }),
            headers: { "Content-Type": "application/json" },
          }
        : {}),
    },
    { timeoutMs: CCIP_GATEWAY_TIMEOUT_MS, maxRedirects: 0 }
  );

  if (!response.ok) {
    discardResponse(response);
    throw new HttpRequestError({
      url,
      status: response.status,
      details: response.statusText,
    });
  }

  const text = await readLimitedText(response, CCIP_GATEWAY_MAX_BYTES);
  const isJson = response.headers
    .get("content-type")
    ?.toLowerCase()
    .startsWith("application/json");
  const result = isJson ? parseGatewayJsonData(url, text) : text;

  if (!isHex(result)) {
    throw new HttpRequestError({
      url,
      details: "Gateway response data must be a hex value.",
    });
  }

  return result;
}

async function requestCcipGateway({
  urls,
  ...parameters
}: CcipRequestParameters): Promise<Hex> {
  const signal = parameters.requestOptions?.signal;
  let lastError: Error = new Error("No CCIP-Read gateway URL was provided.");

  for (const url of urls.slice(0, CCIP_GATEWAY_MAX_URLS)) {
    signal?.throwIfAborted();
    try {
      return await requestGateway(url, parameters);
    } catch (error) {
      signal?.throwIfAborted();
      lastError = toGatewayError(url, error);
    }
  }

  throw lastError;
}

/**
 * Creates a server-side viem public client. Every server client must come from
 * here so CCIP-Read gateway requests always go through the guarded fetcher.
 */
export function createServerPublicClient<const chain extends Chain>({
  chain,
  timeoutMs,
  rpcUrl,
  retryCount = 0,
  retryDelay,
  onFetchRequest,
  multicallBatch = false,
  fallbackRpcUrls = [],
  firstRpcUrlState,
}: ServerPublicClientOptions<chain>): PublicClient<
  HttpTransport | FallbackTransport,
  chain
> {
  const httpOf = (url: string | undefined, retries: number) =>
    http(url, {
      retryCount: retries,
      ...(retryDelay === undefined ? {} : { retryDelay }),
      ...(onFetchRequest === undefined ? {} : { onFetchRequest }),
      timeout: timeoutMs,
    });
  // With fallbacks, each URL is asked once in turn and the set is retried as a whole.
  const transport =
    fallbackRpcUrls.length === 0
      ? httpOf(rpcUrl, retryCount)
      : fallback(
          [rpcUrl, ...fallbackRpcUrls].map(
            (url, index): Transport =>
              index === 0 && firstRpcUrlState !== undefined
                ? skippedAfterFailure(
                    httpOf(url, 0),
                    firstRpcUrlState,
                    timeoutMs
                  )
                : httpOf(url, 0)
          ),
          {
            retryCount,
            ...(retryDelay === undefined ? {} : { retryDelay }),
          }
        );
  return createPublicClient({
    chain,
    ccipRead: { request: requestCcipGateway },
    ...(multicallBatch ? { batch: { multicall: true } } : {}),
    transport,
  });
}
