import type { Hex } from "viem";
import { getChainGatewayUrl } from "./config";

/**
 * The public chain gateway: the node's read-and-submit API (drafts, submits,
 * reads) and the gateway's own document store and drip. Requests carry no
 * cookie or login: a transaction authenticates itself.
 */

/** How long one gateway request may take before it's dropped. */
export const DEFAULT_TIMEOUT_MS = 15_000;
/** The notice's readiness read: the page doesn't wait long to show it. */
const READINESS_TIMEOUT_MS = 3_000;
/**
 * The readiness read before a write. A read that doesn't answer in time
 * holds the write, so it waits longer than the notice's, for a slow
 * connection.
 */
export const WRITE_READINESS_TIMEOUT_MS = 10_000;

export class ChainGatewayError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "ChainGatewayError";
  }
}

interface Envelope<T> {
  readonly data?: T;
  readonly next?: string | null;
  readonly error?: { readonly code?: string; readonly message?: string };
}

export interface ChainIdentity {
  readonly principalId: Hex;
  readonly kind: string;
  readonly status: string;
  readonly handle: string | null;
  readonly anchor: Hex;
  readonly primary: Hex;
  readonly wallets: readonly Hex[];
  readonly profile: {
    readonly docCid: Hex;
    readonly version: number;
    readonly updatedHeight: number;
  } | null;
  readonly rep?: { readonly total: string; readonly raters: number };
  readonly nic?: { readonly total: string; readonly raters: number };
  /** `tdh` is the rater's cap: the most REP, and the most NIC, it can give. */
  readonly level?: {
    readonly level: number;
    readonly tdh?: string;
    readonly tdhDay?: number;
  } | null;
  /** Whether it may claim a handle now; from gateway 0.30. */
  readonly handleClaim?: ChainHandleClaim | null;
}

/**
 * Whether an identity may claim a handle now. `reason` says why not:
 * "short" (3 and 4 character handles open later), "wait" (one claim per
 * 30 days, until `nextClaimAt`), "tdh" (`seasonedTdh` under `minTdh`);
 * or "tdh_unchecked" while still eligible: the gateway couldn't read the
 * TDH, so the chain checks it when the claim runs. Before the chain limits
 * claims, every claim is open and `minTdh` is null.
 */
export interface ChainHandleClaim {
  readonly eligible: boolean;
  readonly seasonedTdh: string | null;
  readonly minTdh: string | null;
  readonly nextClaimAt: number | null;
  readonly shortNamesOpen: boolean;
  readonly reason: "short" | "wait" | "tdh" | "tdh_unchecked" | null;
}

interface ChainHandle {
  readonly handle: string;
  readonly valid: boolean;
  readonly available: boolean;
  readonly status: "free" | "claimed" | "reserved" | "invalid";
  readonly principalId: Hex | null;
  /** With `claimFor`, from gateway 0.30: free and that identity may claim it. */
  readonly claimable?: boolean;
  readonly handleClaim?: ChainHandleClaim;
}

export interface ChainTypedData {
  readonly domain: {
    readonly name: string;
    readonly version: string;
    readonly salt: Hex;
  };
  readonly primaryType: string;
  readonly types: Readonly<
    Record<string, readonly { readonly name: string; readonly type: string }[]>
  >;
  readonly message: Readonly<Record<string, unknown>>;
}

export interface ChainDraft {
  readonly txId: Hex;
  readonly opType: number;
  readonly opName: string | null;
  readonly opVersion: number;
  readonly typedData: ChainTypedData;
  readonly unsigned: Hex;
  readonly envelope: {
    readonly networkId: Hex;
    readonly header: Readonly<Record<string, unknown>>;
  };
  readonly signatures: readonly {
    readonly role: number;
    readonly keyType: number;
    readonly signer: Hex | null;
  }[];
  readonly fee: {
    readonly maxWork: string;
    readonly worst: string;
    readonly maxFee: string;
    readonly sizeBytes: number;
  };
  /**
   * Who pays the fee as the head stands: the identity, while what is left on
   * it covers the whole fee, or the signing wallet. Null when no balance
   * pays; absent from gateways that don't say.
   */
  readonly feePayer?: {
    readonly kind: string;
    readonly account: Hex;
  } | null;
}

export interface ChainDraftRequest {
  readonly opType: string;
  /** A variant body's case (SERVING_GRANT's); the node takes 1 when absent. */
  readonly variantCase?: number;
  readonly principal?: Hex | null;
  /** keyType 1: the signing wallet. */
  readonly signer?: Hex;
  /** keyType 2: a session key, its id and its grant. */
  readonly keyType?: 1 | 2;
  readonly keyId?: Hex;
  readonly authRef?: Hex;
  readonly body: Readonly<Record<string, unknown>>;
  readonly validForMs?: number;
  /**
   * The window's end, ms: the node drafts with this expiresAt in place of
   * now plus validForMs.
   */
  readonly expiresAt?: number;
  /** The header's nonceLane (0 to 15); 0 when absent. */
  readonly nonceLane?: number;
  /**
   * The header's nonce, decimal. Absent, the node takes its head's next
   * nonce in the namespace, which doesn't count what its pool holds.
   */
  readonly nonce?: string;
  /**
   * Entry 0's key when a member of the signer wallet's own rules signs
   * for it; `signer` stays the wallet the header names.
   */
  readonly member?: Hex;
  /** The co-signing wallets (role 2), when the request names them. */
  readonly cosigners?: readonly Hex[];
  /**
   * IDENTITY_MERGE: the merged identity's signing wallets (role 5), when
   * the request names them.
   */
  readonly mergeSources?: readonly Hex[];
}

export interface ChainSignatureEntry {
  readonly role: number;
  readonly keyType: number;
  readonly sig: Hex;
}

export interface ChainTxStatus {
  readonly status: "final" | "in_block" | "failed" | "pending";
  readonly height?: number;
  /** The root of the block that holds it. */
  readonly block?: Hex;
  /** Whether that block is final, when the node says so beside `status`. */
  readonly final?: boolean;
  readonly result?: {
    readonly code: number | string;
    readonly name: string;
    readonly detail: number;
  };
}

/**
 * The node's heights when it answered, from the stamp on every answer: its
 * head, and its finalized block with that block's time. Null when the
 * answer carried none.
 */
interface ChainAnswerHeights {
  readonly headHeight: number | null;
  readonly finalizedHeight: number | null;
  readonly finalizedTime: number | null;
}

/**
 * A transaction as one node sees it: in a block on its chain or in its
 * pool (`tx`), or neither (`tx` null), with that node's heights.
 */
export interface ChainTxRead {
  readonly tx: ChainTxStatus | null;
  readonly heights: ChainAnswerHeights;
}

interface ChainReadStamp {
  readonly at?: string;
  readonly headHeight?: number;
  readonly finalizedHeight?: number;
  readonly time?: number;
}

const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;

const heightsOf = (read: ChainReadStamp | undefined): ChainAnswerHeights => ({
  headHeight: count(read?.headHeight),
  finalizedHeight: count(read?.finalizedHeight),
  // A read at the finalized side stamps that block's time.
  finalizedTime: read?.at === "finalized" ? count(read.time) : null,
});

interface ChainOps {
  readonly ruleVersion: number;
  readonly currencyAsset: Hex;
  /**
   * How long a wallet removed from an identity waits before it can join or
   * create one again; null or absent when the chain doesn't say.
   */
  readonly rejoinWaitMs?: number | null;
  /** The operations the head's rule version runs. */
  readonly ops?: readonly {
    readonly opType: number;
    readonly name: string;
  }[];
}

/** A wallet's place in the identities: bound, or when it last left one. */
export interface ChainWalletMembership {
  readonly wallet: Hex;
  readonly principalId: Hex | null;
  readonly leftAt?: { readonly leftMs: number; readonly from: Hex } | null;
}

export interface ChainDelegationRecord {
  readonly scope: "identity" | "wallet";
  readonly holder: Hex;
  readonly collection: Hex;
  readonly delegate: Hex;
  readonly useCase: number;
  readonly allTokens: number;
  readonly tokenId: Hex;
  readonly expiry: string;
  readonly expired: boolean;
  readonly source: "imported" | "set";
}

/**
 * A wallet's standing under the identity control rule (rule version 11):
 * "senior" counts toward a majority and may start or cancel a waiting
 * change; "probation" and "junior" may do neither yet.
 */
export type ChainControlStanding = "senior" | "probation" | "junior";

/** A change of an identity's wallets that waits before it applies. */
export interface ChainControlChange {
  /** POLICY_CANCEL kind 4's `proposalId`. */
  readonly changeId: Hex;
  readonly kind: "join" | "remove" | "firstPolicy" | "unknown";
  readonly proposer: Hex;
  /** The wallet joining or removed; null for a first policy. */
  readonly wallet: Hex | null;
  /** A first policy's member count; null for the others. */
  readonly policyMembers: number | null;
  readonly dueMs: number;
}

/** A change that came due and didn't apply, kept until the next one. */
export interface ChainLapsedControlChange extends ChainControlChange {
  readonly lapsedMs: number;
  /** The node's words; a page shows its own words for `reasonCode`. */
  readonly reason: string;
  readonly reasonCode: number;
}

/**
 * `GET /v1/identities/{p}/control`: whether the identity control rule
 * decides changes of the identity's wallets (no policy in force), each
 * wallet's standing, how many senior signatures apply a change at once,
 * and the identity's waiting and lapsed changes, oldest first.
 */
export interface ChainIdentityControl {
  readonly principalId: Hex;
  readonly controlRule: boolean;
  readonly decides: boolean;
  readonly policyInForce: boolean;
  readonly tdhDay: number;
  readonly wallets: readonly {
    readonly wallet: Hex;
    readonly standing: ChainControlStanding;
  }[];
  readonly seniors: number;
  /** Null with no senior wallet: no count applies a change then. */
  readonly atOnceSigners: number | null;
  readonly memberChangeDelayMs: number;
  readonly pending: readonly ChainControlChange[];
  readonly lapsed: readonly ChainLapsedControlChange[];
  /**
   * The height the node read it at, from the answer's stamp (not the
   * node's data): null when the answer carried none.
   */
  readonly readHeight?: number | null;
}

interface ChainStateRecord {
  readonly key: Hex;
  readonly value: Hex | null;
  readonly valueFields: Readonly<Record<string, unknown>> | null;
}

interface ChainDocUpload {
  readonly cid: string;
  readonly cid_hex: Hex;
}

interface ChainDripInfo {
  readonly address: Hex;
  readonly amount: string;
  readonly message?: string;
}

interface ChainDripResult {
  readonly sent?: boolean;
  readonly to?: Hex;
  readonly tx_id?: Hex;
}

const requireBase = (): string => {
  const base = getChainGatewayUrl();
  if (base === null) {
    throw new ChainGatewayError(0, "unconfigured", "No chain gateway is set.");
  }
  return base;
};

const withTimeout = (signal?: AbortSignal, timeoutMs = DEFAULT_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    },
  };
};

interface RequestOptions {
  readonly query?:
    | Readonly<Record<string, string | number | undefined>>
    | undefined;
  readonly json?: unknown;
  readonly bytes?: Uint8Array | undefined;
  readonly signal?: AbortSignal | undefined;
  /** 404 reads as null instead of an error. */
  readonly nullOn404?: boolean | undefined;
  /** A 404 answers its whole body (with `bare`), not an error. */
  readonly bodyOn404?: boolean | undefined;
  /**
   * A 2xx says the gateway took the request, so a body cut off after it
   * reads as no data, not as no answer.
   */
  readonly takenOnOk?: boolean | undefined;
  /**
   * A 503 with the node's envelope answers its `data`, not an error: a node
   * that isn't ready answers its status that way. A body cut off by the
   * deadline or an abort reads as no answer (status 0), as with bodyOn404.
   */
  readonly bodyOn503?: boolean | undefined;
  /** In place of DEFAULT_TIMEOUT_MS. */
  readonly timeoutMs?: number | undefined;
  /** The doc store and the drip answer without the node's envelope. */
  readonly bare?: boolean | undefined;
}

const urlOf = (path: string, options: RequestOptions): string => {
  const url = new URL(`${requireBase()}${path}`);
  for (const [name, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) {
      url.searchParams.set(name, String(value));
    }
  }
  return url.toString();
};

const bodyOf = (
  options: RequestOptions
): { readonly body: BodyInit | null; readonly type: string | null } => {
  if (options.json !== undefined) {
    return { body: JSON.stringify(options.json), type: "application/json" };
  }
  if (options.bytes !== undefined) {
    return {
      body: new Uint8Array(options.bytes),
      type: "application/octet-stream",
    };
  }
  return { body: null, type: null };
};

const text = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/** The node's `{ error: { code, message } }`, or the gateway's own `{ error, message }`. */
const refusalOf = (status: number, parsed: unknown): ChainGatewayError => {
  const answer = (parsed ?? {}) as { error?: unknown; message?: unknown };
  const nested =
    typeof answer.error === "object" && answer.error !== null
      ? (answer.error as { code?: unknown; message?: unknown })
      : null;
  return new ChainGatewayError(
    status,
    text(nested?.code) ?? text(answer.error) ?? `http_${status}`,
    text(nested?.message) ??
      text(answer.message) ??
      `The gateway refused the request (${status}).`
  );
};

async function request<T>(
  method: "GET" | "POST",
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { body, type } = bodyOf(options);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (type !== null) {
    headers["Content-Type"] = type;
  }
  const noAnswer = () =>
    new ChainGatewayError(
      0,
      "network",
      "The 6529 Network gateway did not answer."
    );
  // fetch resolves at the headers, so the deadline and the caller's abort
  // stay on until the body is read too.
  const timeout = withTimeout(options.signal, options.timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch(urlOf(path, options), {
        method,
        headers,
        body,
        credentials: "omit",
        cache: "no-store",
        signal: timeout.signal,
      });
    } catch {
      throw noAnswer();
    }
    if (response.status === 404 && options.nullOn404 === true) {
      return null as T;
    }
    // A body cut off by the deadline or the abort is no answer only when
    // the answer is in the body (a 2xx without `takenOnOk`, a 404 with
    // bodyOn404, a 503 with bodyOn503). Otherwise the status answers: a
    // refusal stays a refusal, and a 2xx with `takenOnOk` was taken. A body
    // that isn't JSON reads as null.
    const answerInBody = response.ok
      ? options.takenOnOk !== true
      : (response.status === 404 && options.bodyOn404 === true) ||
        (response.status === 503 && options.bodyOn503 === true);
    const parsed: unknown = await response.json().catch(() => {
      if (answerInBody && timeout.signal.aborted) {
        throw noAnswer();
      }
      return null;
    });
    if (response.status === 404 && options.bodyOn404 === true) {
      return parsed as T;
    }
    if (response.status === 503 && options.bodyOn503 === true) {
      // Only the node's own not-ready status: the gateway's proxy answers
      // 503 too when no node answers it, with an error and no status.
      const data = (parsed as Envelope<T> | null)?.data;
      if (
        typeof data === "object" &&
        data !== null &&
        (data as { readonly ready?: unknown }).ready === false
      ) {
        return data;
      }
    }
    if (!response.ok) {
      throw refusalOf(response.status, parsed);
    }
    if (options.bare === true) {
      return parsed as T;
    }
    return (parsed as Envelope<T> | null)?.data as T;
  } finally {
    timeout.done();
  }
}

const lower = (value: string): string => value.toLowerCase();

export const chainGateway = {
  /**
   * The node's status; each read stamp names the network, and ruleVersion
   * is the rule version at the head's next slot. A node that isn't ready
   * answers 503, which this read throws on, so the rule version is unknown
   * then; getReadiness reads that answer.
   */
  getStatus: (signal?: AbortSignal) =>
    request<
      | {
          readonly ready?: boolean;
          readonly finalized?: {
            readonly network?: Hex;
            readonly height?: number;
            readonly root?: Hex;
          };
          readonly head?: {
            readonly network?: Hex;
            readonly height?: number;
            readonly root?: Hex;
          };
          readonly ruleVersion?: number | null;
        }
      | undefined
    >("GET", "/v1/status", { signal }),

  /**
   * Whether the node is ready for writes. `ready` is false while it has no
   * chain state yet, hasn't heard from its driver for 30 s, or its head is
   * more than 15 slots behind the chain's clock (catching up, or the chain
   * makes no blocks); `notReady` says why. The node answers that with 503
   * and its status in the body, which this read returns.
   */
  getReadiness: (
    signal?: AbortSignal,
    timeoutMs: number = READINESS_TIMEOUT_MS
  ) =>
    request<
      { readonly ready?: boolean; readonly notReady?: string } | undefined
    >("GET", "/v1/status", {
      signal,
      bodyOn503: true,
      timeoutMs,
    }),

  getOps: (signal?: AbortSignal) =>
    request<ChainOps>("GET", "/v1/ops", { signal }),

  // Keep the read stamp and next cursor for the combined identity and wallet list.
  getIdentityHistory: (
    principalId: Hex,
    after: Hex | undefined,
    height: number | undefined,
    signal?: AbortSignal
  ) =>
    request<unknown>("GET", `/v1/identities/${lower(principalId)}/txs`, {
      signal,
      bare: true,
      query: {
        at: height === undefined ? "head" : undefined,
        limit: 10,
        after,
        height,
      },
    }),

  getIdentityValidators: (principalId: Hex, signal?: AbortSignal) =>
    request<unknown>("GET", `/v1/identities/${lower(principalId)}/validators`, {
      signal,
      bare: true,
    }),

  getValidatorDays: (principalId: Hex, signal?: AbortSignal) =>
    request<unknown>(
      "GET",
      `/v1/identities/${lower(principalId)}/validators/days`,
      { signal, bare: true }
    ),

  getDayRoster: (
    day: number,
    height: number,
    after: Hex | undefined,
    signal?: AbortSignal
  ) =>
    request<unknown>("GET", `/v1/validators/days/${day}`, {
      signal,
      bare: true,
      query: { height, after, limit: 1 },
    }),

  getIdentity: (principalId: Hex, signal?: AbortSignal) =>
    request<ChainIdentity | null>(
      "GET",
      `/v1/identities/${lower(principalId)}`,
      { signal, nullOn404: true, query: { at: "head" } }
    ),

  getIdentityByWallet: (wallet: Hex, signal?: AbortSignal) =>
    request<ChainIdentity | null>(
      "GET",
      `/v1/identities/by-wallet/${lower(wallet)}`,
      { signal, nullOn404: true, query: { at: "head" } }
    ),

  /**
   * The identity control rule's view of an identity, at the head; null where
   * the gateway doesn't serve it.
   */
  getIdentityControl: async (
    principalId: Hex,
    signal?: AbortSignal
  ): Promise<ChainIdentityControl | null> => {
    const answer = await request<{
      readonly data?: ChainIdentityControl;
      readonly read?: { readonly height?: number };
    } | null>("GET", `/v1/identities/${lower(principalId)}/control`, {
      signal,
      nullOn404: true,
      bare: true,
      query: { at: "head" },
    });
    return answer?.data
      ? { ...answer.data, readHeight: count(answer.read?.height) }
      : null;
  },

  /** The import's state: `import.completed` once every record is written. */
  getMembership: (signal?: AbortSignal) =>
    request<
      | {
          readonly import?: {
            readonly completed?: boolean;
            readonly doneHeight?: number;
          } | null;
        }
      | undefined
    >("GET", "/v1/membership", { signal }),

  /** The wallet's identity at the finalized height, with the read stamp. */
  getIdentityByWalletFinalized: (wallet: Hex, signal?: AbortSignal) =>
    request<{
      readonly read?: { readonly height?: number };
      readonly data?: ChainIdentity;
    } | null>("GET", `/v1/identities/by-wallet/${lower(wallet)}`, {
      signal,
      nullOn404: true,
      bare: true,
    }),

  getIdentityByHandle: (handle: string, signal?: AbortSignal) =>
    request<ChainIdentity | null>(
      "GET",
      `/v1/identities/by-handle/${encodeURIComponent(lower(handle))}`,
      { signal, nullOn404: true }
    ),

  getWalletMembership: (wallet: Hex, signal?: AbortSignal) =>
    request<ChainWalletMembership>(
      "GET",
      `/v1/membership/wallets/${lower(wallet)}`,
      { signal, query: { at: "head" } }
    ),

  /** A handle's status; with `claimFor`, whether that identity may claim it. */
  getHandle: (handle: string, signal?: AbortSignal, claimFor?: Hex) =>
    request<ChainHandle>(
      "GET",
      `/v1/handles/${encodeURIComponent(lower(handle))}`,
      {
        signal,
        query:
          claimFor === undefined
            ? { at: "head" }
            : { at: "head", for: lower(claimFor) },
      }
    ),

  getDelegationsOfWallet: (wallet: Hex, signal?: AbortSignal) =>
    request<
      readonly {
        readonly scope: "identity" | "wallet";
        readonly holder: Hex;
        readonly records: readonly ChainDelegationRecord[];
        readonly more: boolean;
      }[]
    >("GET", `/v1/delegations/of-wallet/${lower(wallet)}`, {
      signal,
      query: { at: "head", limit: 1000 },
    }),

  /** Keep the stamp when joining several state records at the current head. */
  getStateAtHead: (key: Hex, signal?: AbortSignal) =>
    request<{
      readonly read: unknown;
      readonly data: ChainStateRecord;
    }>("GET", `/v1/state/${lower(key)}`, {
      signal,
      bare: true,
      query: { at: "head" },
    }),

  getState: (key: Hex, signal?: AbortSignal) =>
    request<ChainStateRecord>("GET", `/v1/state/${lower(key)}`, {
      signal,
      query: { at: "head" },
    }),

  getTx: (txId: Hex, signal?: AbortSignal) =>
    request<ChainTxStatus | null>("GET", `/v1/tx/${lower(txId)}`, {
      signal,
      nullOn404: true,
    }),

  /**
   * The transaction with the answering node's heights. A node answers only
   * from its own chain and pool, so `tx` null says only that this node
   * holds it in neither now.
   */
  readTx: async (txId: Hex, signal?: AbortSignal): Promise<ChainTxRead> => {
    const answer = await request<{
      readonly data?: ChainTxStatus;
      readonly read?: ChainReadStamp;
    } | null>("GET", `/v1/tx/${lower(txId)}`, {
      signal,
      bare: true,
      bodyOn404: true,
    });
    return { tx: answer?.data ?? null, heights: heightsOf(answer?.read) };
  },

  draft: (draft: ChainDraftRequest, signal?: AbortSignal) =>
    request<ChainDraft>("POST", "/v1/draft", { json: draft, signal }),

  // Once a 2xx arrives the gateway has the change, so a body cut off after
  // it is undefined, not "did not answer". submitAndAwait follows the
  // change by its draft's txId either way.
  submit: (
    unsigned: Hex,
    signatures: readonly ChainSignatureEntry[],
    signal?: AbortSignal
  ) =>
    request<{ readonly txId: Hex; readonly accepted: boolean } | undefined>(
      "POST",
      "/v1/submit",
      { json: { unsigned, signatures }, signal, takenOnOk: true }
    ),

  uploadDoc: (bytes: Uint8Array, cidHex: Hex, signal?: AbortSignal) =>
    request<ChainDocUpload>("POST", "/v1/docs", {
      bytes,
      signal,
      bare: true,
      query: { cid: cidHex },
    }),

  getDoc: async (cidHex: Hex, signal?: AbortSignal): Promise<Uint8Array> => {
    const timeout = withTimeout(signal);
    try {
      const response = await fetch(
        `${requireBase()}/v1/docs/${lower(cidHex)}`,
        { credentials: "omit", signal: timeout.signal }
      );
      if (!response.ok) {
        throw new ChainGatewayError(
          response.status,
          `http_${response.status}`,
          "The profile document could not be read."
        );
      }
      return new Uint8Array(await response.arrayBuffer());
    } finally {
      timeout.done();
    }
  },

  getDrip: (signal?: AbortSignal) =>
    request<ChainDripInfo>("GET", "/v1/drip", { signal, bare: true }),

  postDrip: (address: Hex, signature: Hex, signal?: AbortSignal) =>
    request<ChainDripResult>("POST", "/v1/drip", {
      json: { address: lower(address), signature },
      signal,
      bare: true,
    }),
};

/**
 * A GET on the node's API, unwrapped from its envelope, for the site's other
 * chain clients (lib/chain-waves). The same base URL, timeout and refusals as
 * `chainGateway`.
 */
export const chainGatewayGet = <T>(
  path: string,
  options: Pick<RequestOptions, "query" | "signal" | "nullOn404"> = {}
): Promise<T> => request<T>("GET", path, options);
