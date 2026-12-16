import pLimit from "p-limit";

import type { ApiXTdhCollection } from "@/generated/models/ApiXTdhCollection";
import type { ApiXTdhCollectionsPage } from "@/generated/models/ApiXTdhCollectionsPage";
import type { ApiXTdhGrant } from "@/generated/models/ApiXTdhGrant";
import type { ApiXTdhGrantsPage } from "@/generated/models/ApiXTdhGrantsPage";
import { ApiXTdhGrantTargetTokenMode } from "@/generated/models/ApiXTdhGrantTargetTokenMode";
import type { ApiXTdhStats } from "@/generated/models/ApiXTdhStats";
import type { ApiXTdhToken } from "@/generated/models/ApiXTdhToken";
import type { ApiXTdhTokensPage } from "@/generated/models/ApiXTdhTokensPage";
import { toCsvCell } from "@/helpers/csv-export.helpers";
import { commonApiFetch } from "@/services/api/common-api";

/**
 * One identity's xTDH record, built in the browser from 6529.io's public xTDH
 * reads: its totals, every grant it made with its dates, and the xTDH on each
 * token it held at the last daily xTDH run.
 */
export interface XtdhRecordSource {
  readonly stats: ApiXTdhStats;
  readonly grants: readonly ApiXTdhGrant[];
  readonly collections: readonly ApiXTdhCollection[];
  readonly tokens: readonly ApiXTdhToken[];
  /**
   * Lines saying where 6529.io listed fewer rows than it counted, or where a
   * list has no count to check against.
   */
  readonly gaps: readonly string[];
}

type FetchJson = <T>(param: {
  endpoint: string;
  params?: Record<string, string>;
}) => Promise<T>;

const GRANTS_PAGE_SIZE = 500;
const LIST_PAGE_SIZE = 100;
const MAX_PAGES = 1_000;
/** Collections whose tokens are read at the same time. */
const COLLECTIONS_AT_ONCE = 4;

/**
 * The lists order by one column with no tiebreak, so rows with equal values
 * can move between pages. Each list is read again in other orders until
 * every counted row has been seen.
 */
const GRANT_ORDERS = [
  ["created_at", "ASC"],
  ["created_at", "DESC"],
  ["valid_from", "ASC"],
  ["rate", "ASC"],
] as const;
/** Also used for collections, which sort the same way. */
const TOKEN_ORDERS = [
  ["xtdh", "DESC"],
  ["xtdh", "ASC"],
  ["xtdh_rate", "DESC"],
] as const;

async function allPages<T>(
  fetchPage: (page: number) => Promise<{ data: T[]; next: boolean }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const result = await fetchPage(page);
    rows.push(...result.data);
    if (!result.next || result.data.length === 0) {
      return rows;
    }
  }
  throw new Error("The xTDH record has more pages than expected.");
}

async function fetchGrants(
  identity: string,
  fetchJson: FetchJson
): Promise<{ grants: ApiXTdhGrant[]; gap: string | null }> {
  const byId = new Map<string, ApiXTdhGrant>();
  let counted = 0;
  for (const [sort, direction] of GRANT_ORDERS) {
    const rows = await allPages(async (page) => {
      const result = await fetchJson<ApiXTdhGrantsPage>({
        endpoint: "xtdh/grants",
        params: {
          grantor: identity,
          page: page.toString(),
          page_size: GRANTS_PAGE_SIZE.toString(),
          sort,
          sort_direction: direction,
        },
      });
      counted = Math.max(counted, result.count);
      return result;
    });
    for (const row of rows) {
      byId.set(row.id, row);
    }
    if (byId.size >= counted) {
      break;
    }
  }
  const grants = [...byId.values()].sort(
    (a, b) => a.created_at - b.created_at || a.id.localeCompare(b.id)
  );
  const gap =
    grants.length < counted
      ? `When this file was made, 6529.io listed ${grants.length} of the ${counted} grants it counted.`
      : null;
  return { grants, gap };
}

async function fetchCollections(
  identity: string,
  fetchJson: FetchJson
): Promise<{ collections: ApiXTdhCollection[]; gap: string | null }> {
  const byContract = new Map<string, ApiXTdhCollection>();
  let firstReadPages = 0;
  for (const [sort, order] of TOKEN_ORDERS) {
    let pages = 0;
    const rows = await allPages((page) => {
      pages = page;
      return fetchJson<ApiXTdhCollectionsPage>({
        endpoint: "xtdh/collections",
        params: {
          identity,
          page: page.toString(),
          page_size: LIST_PAGE_SIZE.toString(),
          sort,
          order,
        },
      });
    });
    for (const row of rows) {
      byContract.set(row.contract.toLowerCase(), row);
    }
    firstReadPages ||= pages;
    // One page has no page edge for equal values to move across. The list
    // gives no count, so a longer one is also read in the other orders.
    if (pages === 1) {
      break;
    }
  }
  // With no count, a list longer than one page can't be shown complete.
  const gap =
    firstReadPages > 1
      ? `6529.io gives no count of the collections, so some may be missing from the ${byContract.size} listed here.`
      : null;
  return { collections: [...byContract.values()], gap };
}

async function fetchCollectionTokens(
  identity: string,
  collection: ApiXTdhCollection,
  fetchJson: FetchJson
): Promise<{ tokens: ApiXTdhToken[]; gaps: string[] }> {
  const byToken = new Map<number, ApiXTdhToken>();
  // The collection counts its tokens with xTDH on them (total_token_count)
  // and its tokens with an xTDH rate (active_token_count).
  const withXtdh = () =>
    [...byToken.values()].filter((token) => token.xtdh > 0).length;
  const withRate = () =>
    [...byToken.values()].filter((token) => token.xtdh_rate > 0).length;
  for (const [sort, order] of TOKEN_ORDERS) {
    const rows = await allPages((page) =>
      fetchJson<ApiXTdhTokensPage>({
        endpoint: "xtdh/tokens",
        params: {
          identity,
          contract: collection.contract,
          page: page.toString(),
          page_size: LIST_PAGE_SIZE.toString(),
          sort,
          order,
        },
      })
    );
    for (const row of rows) {
      byToken.set(row.token, row);
    }
    if (
      withXtdh() >= collection.total_token_count &&
      withRate() >= collection.active_token_count
    ) {
      break;
    }
  }
  const tokens = [...byToken.values()].sort((a, b) => a.token - b.token);
  const name = collection.collection_name ?? collection.contract;
  const gaps: string[] = [];
  if (withXtdh() < collection.total_token_count) {
    gaps.push(
      `6529.io listed ${withXtdh()} of the ${collection.total_token_count} tokens with xTDH it counted in ${name}.`
    );
  }
  if (withRate() < collection.active_token_count) {
    gaps.push(
      `6529.io listed ${withRate()} of the ${collection.active_token_count} tokens with an xTDH rate it counted in ${name}.`
    );
  }
  return { tokens, gaps };
}

/** Reads one identity's record. `identity` is its handle or a wallet. */
export async function fetchXtdhRecord(
  identity: string,
  fetchJson: FetchJson = commonApiFetch
): Promise<XtdhRecordSource> {
  const [stats, grants, collectionList] = await Promise.all([
    fetchJson<ApiXTdhStats>({
      endpoint: `xtdh/stats/${encodeURIComponent(identity)}`,
    }),
    fetchGrants(identity, fetchJson),
    fetchCollections(identity, fetchJson),
  ]);
  const { collections } = collectionList;
  const tokens: ApiXTdhToken[] = [];
  const gaps = [grants.gap, collectionList.gap].filter(
    (gap): gap is string => gap !== null
  );
  // A few collections at a time; results keep the collections' order, so
  // the rows and gap lines come out the same on every run.
  // One failure fails the record: the reads that haven't started skip, and
  // the error waits for the started ones to end, so a retry can't overlap
  // them.
  const limit = pLimit(COLLECTIONS_AT_ONCE);
  const failures: unknown[] = [];
  const perCollection = await Promise.all(
    collections.map((collection) =>
      limit(async () => {
        if (failures.length === 0) {
          try {
            return await fetchCollectionTokens(identity, collection, fetchJson);
          } catch (error) {
            failures.push(error);
          }
        }
        return { tokens: [], gaps: [] };
      })
    )
  );
  if (failures.length > 0) {
    throw failures[0];
  }
  for (const result of perCollection) {
    tokens.push(...result.tokens);
    gaps.push(...result.gaps);
  }
  return { stats, grants: grants.grants, collections, tokens, gaps };
}

export const XTDH_RECORD_NOTE =
  "Each grant's status, dates, rate and token count are as of when this file was made. Every other figure is 6529.io's from its last daily xTDH run before then, which counts up to 00:00 UTC. Numbers are rounded to 6 decimals.";

export const XTDH_RECORD_COLUMNS = [
  "section",
  "item",
  "collection",
  "contract",
  "token",
  "grant_id",
  "status",
  "tokens_in_grant",
  "rate_per_day",
  "xtdh",
  "created_utc",
  "start_utc",
  "end_utc",
] as const;

type Column = (typeof XTDH_RECORD_COLUMNS)[number];
type Row = Partial<Record<Column, string>>;

/**
 * Excel on Windows reads a CSV without this mark in the ANSI code page, which
 * garbles names outside ASCII.
 */
export const UTF8_BOM = "\uFEFF";

/** Excel holds at most this many characters in one cell. */
const EXCEL_CELL_LIMIT = 32_767;

/**
 * The note, then any gap lines, in one cell. Only past Excel's cell limit do
 * the gap lines go on in the next cells of the same row. Lengths are counted
 * before `toCsvCell`, whose `'` guard adds nothing here: the note and every
 * gap line start with a letter or a digit.
 */
function noteCells(gaps: readonly string[]): string[] {
  const cells: string[] = [];
  let cell = XTDH_RECORD_NOTE;
  for (const gap of gaps) {
    if (cell.length + 1 + gap.length > EXCEL_CELL_LIMIT) {
      cells.push(cell);
      cell = gap;
    } else {
      cell = `${cell} ${gap}`;
    }
  }
  cells.push(cell);
  return cells;
}

/** A number rounded to six decimals. */
function numberCell(value: number): string {
  return Number.isFinite(value) ? String(Number(value.toFixed(6))) : "";
}

/** A UTC time to the second, such as 2026-12-14T00:00:00Z. */
function utcTime(millis: number): string {
  return new Date(millis).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Every cell goes through the app's one CSV cell rule. */
function line(cells: readonly string[]): string {
  return cells.map(toCsvCell).join(",");
}

function tableLine(row: Row): string {
  return line(XTDH_RECORD_COLUMNS.map((column) => row[column] ?? ""));
}

export function buildXtdhRecordCsv({
  identityName,
  primaryAddress,
  madeAt,
  source,
}: {
  readonly identityName: string;
  readonly primaryAddress: string;
  readonly madeAt: Date;
  readonly source: XtdhRecordSource;
}): string {
  const { stats } = source;
  const names = new Map(
    source.collections.map((collection) => [
      collection.contract.toLowerCase(),
      collection.collection_name ?? "",
    ])
  );
  const total = (item: string, ratePerDay: number, xtdh: number): Row => ({
    section: "total",
    item,
    rate_per_day: numberCell(ratePerDay),
    xtdh: numberCell(xtdh),
  });
  // The columns stay on row 3: any gap lines join the note on row 2.
  const lines = [
    line([
      "xTDH record",
      identityName,
      primaryAddress,
      `made ${utcTime(madeAt.getTime())}`,
    ]),
    line(["note", ...noteCells(source.gaps)]),
    line([...XTDH_RECORD_COLUMNS]),
    tableLine(total("balance", stats.xtdh_rate, stats.xtdh)),
    tableLine(total("generated", stats.generation_rate, stats.generated_total)),
    tableLine(total("given", stats.outgoing_rate, stats.outgoing_total)),
    tableLine(total("received", stats.incoming_rate, stats.incoming_total)),
    ...source.grants.map((grant) =>
      tableLine({
        section: "given",
        item: "grant",
        collection: grant.target_collection_name ?? "",
        contract: grant.target_contract,
        grant_id: grant.id,
        status: grant.status,
        tokens_in_grant:
          grant.target_token_mode === ApiXTdhGrantTargetTokenMode.All
            ? "all"
            : String(grant.target_tokens_count),
        rate_per_day: numberCell(grant.rate),
        xtdh: numberCell(grant.total_granted),
        created_utc: utcTime(grant.created_at),
        start_utc: grant.valid_from === null ? "" : utcTime(grant.valid_from),
        end_utc: grant.valid_to === null ? "no end" : utcTime(grant.valid_to),
      })
    ),
    ...source.tokens
      .filter((token) => token.xtdh > 0 || token.xtdh_rate > 0)
      .map((token) =>
        tableLine({
          section: "received",
          item: "token",
          collection: names.get(token.contract.toLowerCase()) ?? "",
          contract: token.contract,
          token: String(token.token),
          rate_per_day: numberCell(token.xtdh_rate),
          xtdh: numberCell(token.xtdh),
        })
      ),
  ];
  return `${UTF8_BOM}${lines.join("\r\n")}\r\n`;
}

function trimDashes(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value[start] === "-") {
    start += 1;
  }
  while (end > start && value[end - 1] === "-") {
    end -= 1;
  }
  return value.slice(start, end);
}

/** Such as xtdh-record-alice-2026-12-11.csv. */
export function xtdhRecordFileName(identityName: string, madeAt: Date): string {
  const slug =
    trimDashes(
      identityName.toLowerCase().replaceAll(/[^a-z0-9._-]+/g, "-")
    ).slice(0, 60) || "identity";
  return `xtdh-record-${slug}-${utcTime(madeAt.getTime()).slice(0, 10)}.csv`;
}
