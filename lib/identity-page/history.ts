import type { Hex } from "viem";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { expectedNetworkId } from "@/lib/chain-identity/operation";
import {
  readSource,
  type RecordSource,
} from "@/lib/chain-transactions/recordModel";
import { asNumber } from "./chainValues";

type Fields = Readonly<Record<string, unknown>>;
const fields = (v: unknown): Fields | null =>
  typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Fields)
    : null;

export function historyId(value: unknown): Hex | null {
  return typeof value === "string" && /^0x(?!0{64}$)[a-f0-9]{64}$/i.test(value)
    ? (value.toLowerCase() as Hex)
    : null;
}

function heightOf(value: unknown) {
  const n = asNumber(value);
  return n !== null && Number.isSafeInteger(n) && n > 0 ? n : null;
}

export interface HistoryCursor {
  readonly network: Hex;
  readonly after: Hex;
  readonly root?: Hex;
  readonly indexRoot?: Hex;
  readonly indexHeight?: number;
  readonly height: number;
}

export interface HistoryRow {
  readonly id: Hex;
  readonly source: RecordSource;
  readonly time: number;
  readonly state:
    | "final"
    | "in_block"
    | "failed"
    | "refused"
    | "pending"
    | "unknown";
  readonly direction: "given" | "received" | null;
  readonly currency: Hex | null;
}

interface HistoryPage {
  readonly missing?: boolean;
  readonly rows: readonly HistoryRow[];
  readonly next: HistoryCursor | null;
  readonly partial: boolean;
  readonly from: number | null;
}

function stateOf(row: Fields, block: Fields): HistoryRow["state"] {
  const ok = fields(row["result"])?.["ok"];
  if (row["state"] === "failed" || ok === false) {
    return block["final"] === true ? "failed" : "refused";
  }
  if (row["state"] === "in_block" && block["final"] === false && ok === true)
    return "in_block";
  if (row["state"] === "in_block" || block["final"] === false) return "pending";
  if (row["state"] === "final" && block["final"] === true && ok === true)
    return "final";
  return "unknown";
}

// The gateway already combines the identity with the wallets bound at
// this read height. A wallet's earlier ratings for another identity must
// not count as this identity's own ratings.
function directionOf(source: RecordSource, principal: Hex) {
  if (source.op !== "RATING_SET" && source.op !== "PTDH_RATE") return null;
  // The proxy submitted PTDH_RATE. Only the grantor gave the rating.
  if (source.op === "RATING_SET" && source.principal === principal)
    return "given";
  if (
    asNumber(source.body?.["targetKind"]) === 1 &&
    historyId(source.body?.["target"]) === principal
  )
    return "received";
  return null;
}

function rowOf(
  value: unknown,
  principal: Hex,
  accounts: ReadonlySet<string>
): HistoryRow | null {
  const row = fields(value);
  const id = historyId(row?.["id"]);
  const block = fields(row?.["block"]);
  const time = heightOf(block?.["time"]);
  const via = row?.["via"];
  if (!row || !id || !block || time === null || time > 8640000000000000)
    return null;
  if (
    !Array.isArray(via) ||
    !via.some(
      (a: unknown) => typeof a === "string" && accounts.has(a.toLowerCase())
    )
  )
    return null;
  const source = readSource({ row });
  if (!source) return null;
  const direction = directionOf(source, principal);
  if (source.op === "RATING_SET" && !direction && source.body !== null)
    return null;
  const asset = fields(row["asset"]);
  return {
    id,
    source,
    time,
    direction,
    state: stateOf(row, block),
    currency: asset?.["currency"] === true ? historyId(asset["id"]) : null,
  };
}

function readStamp(envelope: Fields | null, cursor: HistoryCursor | null) {
  const read = fields(envelope?.["read"]);
  const height = heightOf(read?.["height"]);
  const network = historyId(read?.["network"]);
  const root = historyId(read?.["root"]);
  const expected = cursor?.network ?? expectedNetworkId();
  if (
    height === null ||
    !network ||
    (expected && network !== expected) ||
    (cursor && height !== cursor.height) ||
    (cursor?.root && root !== cursor.root)
  ) {
    throw new Error("Unexpected history read stamp");
  }
  return { height, network, ...(root ? { root } : {}) };
}

export async function readHistory(
  principal: Hex,
  cursor: HistoryCursor | null,
  signal?: AbortSignal,
  expected?: Pick<HistoryCursor, "network" | "height" | "root">
): Promise<HistoryPage> {
  const envelope = fields(
    await chainGateway.getIdentityHistory(
      principal,
      cursor?.after,
      // At a completed head the wallet and transaction index must agree.
      expected ? undefined : cursor?.height,
      signal
    )
  );
  const stamp = readStamp(envelope, cursor);
  if (
    expected &&
    (stamp.height !== expected.height ||
      stamp.root !== expected.root ||
      stamp.network !== expected.network)
  ) {
    throw new Error("Identity and history are from different blocks");
  }
  const data = fields(envelope?.["data"]);
  const asOf = fields(data?.["asOf"]);
  const indexRoot = historyId(asOf?.["root"]);
  const indexHeight = heightOf(asOf?.["height"]);
  // Older gateways publish only the index height. If a root is supplied,
  // it must match too, even when a replacement kept the same height.
  if (
    expected &&
    (indexHeight !== expected.height ||
      (asOf && "root" in asOf && indexRoot !== expected.root))
  ) {
    throw new Error("History index no longer matches this identity");
  }
  // The read pins the wallets. The transaction index can still change
  // independently. Never append a page from another version of that index.
  if (
    (cursor?.indexRoot && indexRoot !== cursor.indexRoot) ||
    (cursor?.indexHeight !== undefined && indexHeight !== cursor.indexHeight)
  ) {
    throw new Error("Transaction history changed while paging");
  }
  const values = data?.["transactions"];
  if (
    !data ||
    historyId(data["principalId"]) !== principal ||
    !Array.isArray(values)
  ) {
    throw new Error("Unexpected identity history");
  }
  const accounts = new Set<string>([principal]);
  const wallets = data["wallets"];
  if (Array.isArray(wallets)) {
    for (const wallet of wallets) {
      if (typeof wallet === "string" && /^0x[a-f0-9]{40}$/i.test(wallet))
        accounts.add(wallet.toLowerCase());
    }
  }
  const rows = values
    .map((v: unknown) => rowOf(v, principal, accounts))
    .filter((row) => row !== null);
  const after = historyId(envelope?.["next"]);
  const next =
    data["more"] === true &&
    after &&
    after === historyId(fields(values.at(-1))?.["id"])
      ? {
          ...stamp,
          after,
          ...(indexRoot ? { indexRoot } : {}),
          ...(indexHeight !== null ? { indexHeight } : {}),
        }
      : null;
  const end = data["more"] === false && envelope?.["next"] === null;
  return {
    rows,
    next,
    from: heightOf(data["ratingsReceivedFrom"]),
    partial:
      data["complete"] !== true ||
      rows.length !== values.length ||
      (!end && !next),
  };
}

// Keep both edits to a rating even when their category and day agree.
// Stop on a repeated cursor rather than offering the same page forever.
export function historyView(pages: readonly HistoryPage[]) {
  const rows = new Map<Hex, HistoryRow>();
  let from = 0;
  for (const page of pages) {
    from = Math.max(from, page.from ?? 0);
    for (const row of page.rows) {
      const previous = rows.get(row.id);
      if (
        !previous ||
        (previous.state !== "final" &&
          previous.state !== "failed" &&
          (row.state === "final" || row.state === "failed"))
      )
        rows.set(row.id, row);
    }
  }
  const next = pages.at(-1)?.next;
  const stalled =
    next && pages.slice(0, -1).some((page) => page.next?.after === next.after);
  return {
    rows: [...rows.values()],
    from,
    next: stalled ? null : next,
    partial: !!stalled || pages.some((page) => page.partial),
  };
}
