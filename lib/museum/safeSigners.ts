import {
  getAddress,
  parseAbi,
  toEventSelector,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { mainnet } from "viem/chains";
import { createServerPublicClient } from "@/lib/ethereum/serverPublicClient";
import { toLoadableImageUrl } from "@/lib/media/loadable-image-url";
import { isListed } from "@/lib/museum/catalogue/recordFields";
import { asRecord, bodyOf, familyOf } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";

/*
 * Who can act for the Museum: the signers of the Safe that holds its works,
 * read from Ethereum on the server, with each signer's identity on the 6529
 * chain where it has one. Nothing here is fixed in code: the
 * Safe's address comes from the Museum's records, and its signers and
 * threshold from the chain.
 */

/** 6529's own Ethereum RPC, which the server reads for the Safe and its history. */
const MAINNET_RPC_URL = "https://rpc1.6529.io";

/**
 * A reader of Ethereum mainnet through 6529's RPC, from the guarded server
 * factory, so ENS lookups that use CCIP-Read go through its fetcher. Two
 * retries, because a read that fails is not tried again for ten minutes.
 */
export function mainnetClient(timeoutMs: number) {
  return createServerPublicClient({
    chain: mainnet,
    rpcUrl: MAINNET_RPC_URL,
    timeoutMs,
    retryCount: 2,
  });
}
/** The 6529 chain's public gateway. */
const IDENTITY_GATEWAY = "https://gateway.6529.io";
/** How long one gateway request may take, so a hung request cannot hold up a read. */
const GATEWAY_TIMEOUT_MS = 10_000;

const SAFE_ABI = parseAbi([
  "function getOwners() view returns (address[])",
  "function getThreshold() view returns (uint256)",
]);

export interface SignerIdentity {
  readonly handle: string;
  /** The profile's display name, when it gives one. */
  readonly displayName: string | null;
  /**
   * A picture the profile names, as stored, when it names one a page can
   * show: an https URL, or an IPFS, IPNS or Arweave address (ipfs://,
   * ipns://, ar://, a bare CID or a gateway URL).
   */
  readonly picture: string | null;
}

export interface SafeSigner {
  readonly address: Address;
  /** The address's primary ENS name, read from Ethereum. */
  readonly ens: string | null;
  /** The signer's identity on the 6529 chain; null when it has none or the gateway did not answer. */
  readonly identity: SignerIdentity | null;
}

interface SafeSigners {
  readonly threshold: number;
  readonly signers: readonly SafeSigner[];
  /** The block the signers and threshold were read at. */
  readonly block: bigint;
  /** False when the gateway did not answer, so no identity could be read. */
  readonly identitiesRead: boolean;
}

type SafeReader = Pick<
  PublicClient,
  "getBlockNumber" | "readContract" | "getEnsName"
>;

/** A profile document's fields: `6529.ProfileDoc.v1`, length-prefixed key-value pairs. */
export function profileDocFields(bytes: Uint8Array): Record<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let offset = 0;
  const u32 = () => {
    if (offset + 4 > bytes.length) throw new RangeError("short document");
    const value = view.getUint32(offset);
    offset += 4;
    return value;
  };
  const text = () => {
    const length = u32();
    if (offset + length > bytes.length) throw new RangeError("short string");
    const value = decoder.decode(bytes.subarray(offset, offset + length));
    offset += length;
    return value;
  };
  try {
    if (text() !== "6529.ProfileDoc.v1") return {};
    // The principal, the document's version and parent, then the fields.
    offset += 32;
    u32();
    u32();
    offset += 32;
    const count = u32();
    if (count > 64) return {};
    const fields: Record<string, string> = {};
    for (let index = 0; index < count; index += 1) {
      const key = text();
      fields[key] = text();
    }
    return fields;
  } catch {
    return {};
  }
}

const PICTURE_KEYS = ["pfp", "picture", "avatar", "image"] as const;

function pictureOf(fields: Record<string, string>): string | null {
  for (const key of PICTURE_KEYS) {
    const value = fields[key]?.trim();
    if (value !== undefined && toLoadableImageUrl(value) !== null) return value;
  }
  return null;
}

/**
 * A wallet's identity on the 6529 chain, through the gateway: its handle,
 * and the display name and picture its profile document gives. Null when
 * no identity has the wallet; throws when the gateway does not answer.
 */
export async function readSignerIdentity(
  address: Address,
  fetcher: typeof fetch = fetch,
  gateway: string = IDENTITY_GATEWAY
): Promise<SignerIdentity | null> {
  const response = await fetcher(
    `${gateway}/v1/identities/by-wallet/${address.toLowerCase()}`,
    {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
    }
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`gateway ${response.status}`);
  const body = (await response.json()) as {
    data?: { handle?: unknown; profile?: { docCid?: unknown } | null };
  };
  const handle = body.data?.handle;
  if (typeof handle !== "string" || handle === "") return null;
  const cid = body.data?.profile?.docCid;
  let fields: Record<string, string> = {};
  if (typeof cid === "string" && /^0x[0-9a-f]+$/iu.test(cid)) {
    const doc = await fetcher(`${gateway}/v1/docs/${cid}`, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
    }).catch(() => null);
    if (doc?.ok)
      fields = profileDocFields(new Uint8Array(await doc.arrayBuffer()));
  }
  const displayName = fields["displayName"]?.trim() ?? "";
  return {
    handle,
    displayName: displayName === "" ? null : displayName,
    picture: pictureOf(fields),
  };
}

/**
 * The Safe's signers and threshold at the latest block, each signer with
 * its ENS name and its 6529 identity. Identities are best effort: when the
 * gateway fails, the signers come back with addresses and ENS names only.
 */
export async function readSafeSigners(
  client: SafeReader,
  safe: Address,
  fetcher: typeof fetch = fetch
): Promise<SafeSigners> {
  const block = await client.getBlockNumber();
  const [owners, threshold] = await Promise.all([
    client.readContract({
      address: safe,
      abi: SAFE_ABI,
      functionName: "getOwners",
      blockNumber: block,
    }),
    client.readContract({
      address: safe,
      abi: SAFE_ABI,
      functionName: "getThreshold",
      blockNumber: block,
    }),
  ]);
  const addresses = owners.map((owner) => getAddress(owner));
  const [names, identities] = await Promise.all([
    Promise.all(
      addresses.map((address) =>
        client.getEnsName({ address }).catch(() => null)
      )
    ),
    Promise.all(
      addresses.map((address) =>
        readSignerIdentity(address, fetcher).then(
          (identity) => ({ ok: true as const, identity }),
          () => ({ ok: false as const, identity: null })
        )
      )
    ),
  ]);
  return {
    threshold: Number(threshold),
    block,
    identitiesRead: identities.some((item) => item.ok),
    signers: addresses.map((address, index) => ({
      address,
      ens: names[index] ?? null,
      identity: identities[index]?.identity ?? null,
    })),
  };
}

/** The widest block range the RPC answers a log query for. */
const LOG_WINDOW = 2_000n;
/**
 * How far back the server looks for the last change: 64 windows, about
 * 128,000 blocks or 18 days. An older change is left to the Museum's
 * custody record (see recordedSignerChange); without one the page leaves
 * the line out.
 */
const MAX_WINDOWS = 64;
const PARALLEL_WINDOWS = 4;

/** Events by which a Safe's signers or threshold change after it is set up. */
const SIGNER_EVENTS: ReadonlySet<Hex> = new Set([
  toEventSelector("AddedOwner(address)"),
  toEventSelector("RemovedOwner(address)"),
  toEventSelector("ChangedThreshold(uint256)"),
]);

interface SignerChange {
  readonly block: bigint;
  readonly transactionHash: Hex;
  /** The block's time, in seconds since 1970. */
  readonly timestamp: bigint;
}

type LogReader = Pick<PublicClient, "getLogs" | "getBlock">;

/**
 * The Safe's last change of signers or threshold: the newest owner or
 * threshold event in the recent blocks up to `latest`, read window by
 * window back from it. Its setup is no change. Null when none falls
 * within the windows read.
 */
export async function readLastSignerChange(
  client: LogReader,
  safe: Address,
  latest: bigint
): Promise<SignerChange | null> {
  for (let start = 0; start < MAX_WINDOWS; start += PARALLEL_WINDOWS) {
    const windows = Array.from(
      { length: Math.min(PARALLEL_WINDOWS, MAX_WINDOWS - start) },
      (_, offset) => {
        const toBlock = latest - BigInt(start + offset) * LOG_WINDOW;
        const fromBlock = toBlock - LOG_WINDOW + 1n;
        return { fromBlock: fromBlock < 0n ? 0n : fromBlock, toBlock };
      }
    ).filter((window) => window.toBlock >= 0n);
    if (windows.length === 0) return null;
    const results = await Promise.all(
      windows.map((window) => client.getLogs({ address: safe, ...window }))
    );
    // Windows run newest first; the first one with a change holds the last.
    for (const logs of results) {
      const changes = logs.filter(
        (log) => log.topics[0] !== undefined && SIGNER_EVENTS.has(log.topics[0])
      );
      const last = changes.at(-1);
      if (last !== undefined) {
        const block = await client.getBlock({ blockNumber: last.blockNumber });
        return {
          block: last.blockNumber,
          transactionHash: last.transactionHash,
          timestamp: block.timestamp,
        };
      }
    }
  }
  return null;
}

/** A change of signers or threshold in the report: decimal strings. */
interface ReportedChange {
  readonly block: string;
  readonly transactionHash: Hex;
  /** Seconds since 1970. */
  readonly timestamp: string;
}

/**
 * What the About page shows of the Safe, as one answer the server caches
 * and the browser fetches: plain JSON, with block numbers and times as
 * decimal strings.
 */
export interface SignersReport {
  readonly safe: Address;
  readonly threshold: number;
  /** The block the signers and threshold were read at. */
  readonly block: string;
  /** False when the gateway did not answer, so no identity could be read. */
  readonly identitiesRead: boolean;
  readonly signers: readonly SafeSigner[];
  /**
   * The last change of signers or threshold: from the look-back, else from
   * the Museum's custody record; null when neither gives one.
   */
  readonly change: ReportedChange | null;
}

/** Local IDs of the Museum's readings of its Safe, by the day of the reading. */
const SIGNERS_READING = /^6529NM-SAFE-SIGNERS-(\d{8})$/u;
const TRANSACTION_HASH = /^0x[0-9a-fA-F]{64}$/u;

/** A reading's `last_change` ({block, time, transaction}); null when malformed. */
function recordedChangeOf(value: unknown): ReportedChange | null {
  const change = asRecord(value);
  const block = change?.["block"];
  const transaction = change?.["transaction"];
  const time = change?.["time"];
  if (typeof block !== "number" || !Number.isSafeInteger(block) || block < 0)
    return null;
  if (typeof transaction !== "string" || !TRANSACTION_HASH.test(transaction))
    return null;
  const millis = typeof time === "string" ? Date.parse(time) : Number.NaN;
  if (Number.isNaN(millis)) return null;
  return {
    block: block.toString(),
    transactionHash: transaction as Hex,
    timestamp: Math.floor(millis / 1000).toString(),
  };
}

/**
 * The Safe a reading names: `body.result.safe.address`, else the address
 * in `body.target` (a CAIP-10 account such as `eip155:1:0x…`).
 */
function readingSafeOf(
  body: Record<string, unknown>,
  result: Record<string, unknown> | null
): string | null {
  const address = asRecord(result?.["safe"])?.["address"];
  if (typeof address === "string") return address;
  const target = body["target"];
  return typeof target === "string"
    ? (/:(0x[0-9a-fA-F]{40})$/u.exec(target)?.[1] ?? null)
    : null;
}

/** A listed reading of `safe`: the day its local ID names and its last change. */
function signersReadingOf(
  record: OnchainMuseumRecord,
  safe: Address
): { readonly day: string; readonly change: ReportedChange } | null {
  const { profile } = record;
  if (
    profile === null ||
    familyOf(record) !== "PRV_OBSERVATION" ||
    profile.kind !== "chain_state" ||
    !isListed(record)
  )
    return null;
  const day = SIGNERS_READING.exec(profile.localId)?.[1];
  const body = bodyOf(record);
  const result = asRecord(body["result"]);
  const address = readingSafeOf(body, result);
  if (day === undefined || address?.toLowerCase() !== safe.toLowerCase())
    return null;
  const change = recordedChangeOf(result?.["last_change"]);
  return change === null ? null : { day, change };
}

/**
 * The last change of the Safe's signers or threshold that the Museum's
 * newest custody reading of it records. A reading is a PRV_OBSERVATION of
 * kind `chain_state` with local ID `6529NM-SAFE-SIGNERS-<yyyymmdd>`, whose
 * `body.result.safe.address`, or else `body.target`, is `safe` (in any
 * case); the latest day
 * counts. Null when no listed reading of the Safe gives a well-formed
 * `last_change`.
 */
export function recordedSignerChange(
  records: readonly OnchainMuseumRecord[],
  safe: Address
): ReportedChange | null {
  let newest: { readonly day: string; readonly change: ReportedChange } | null =
    null;
  for (const record of records) {
    const reading = signersReadingOf(record, safe);
    if (reading !== null && (newest === null || reading.day > newest.day))
      newest = reading;
  }
  return newest?.change ?? null;
}

/**
 * The signers, the threshold and the last change, read once. When the
 * look-back finds no change or fails, the change is `recorded`, the one the
 * Museum's custody record gives. A change after that reading and before
 * the look-back's span is not seen until a later reading records it. A
 * failed read of the Safe throws.
 */
export async function readSignersReport(
  client: SafeReader & LogReader,
  safe: Address,
  fetcher: typeof fetch = fetch,
  recorded: ReportedChange | null = null
): Promise<SignersReport> {
  const result = await readSafeSigners(client, safe, fetcher);
  const change = await readLastSignerChange(client, safe, result.block).catch(
    () => null
  );
  return {
    safe,
    threshold: result.threshold,
    block: result.block.toString(),
    identitiesRead: result.identitiesRead,
    signers: result.signers,
    change:
      change === null
        ? recorded
        : {
            block: change.block.toString(),
            transactionHash: change.transactionHash,
            timestamp: change.timestamp.toString(),
          },
  };
}
