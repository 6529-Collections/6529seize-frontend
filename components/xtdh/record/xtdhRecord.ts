import type { ApiXTdhCollection } from "@/generated/models/ApiXTdhCollection";
import type { ApiXTdhCollectionsPage } from "@/generated/models/ApiXTdhCollectionsPage";
import type { ApiXTdhGrant } from "@/generated/models/ApiXTdhGrant";
import type { ApiXTdhGrantsPage } from "@/generated/models/ApiXTdhGrantsPage";
import { ApiXTdhGrantTargetTokenMode } from "@/generated/models/ApiXTdhGrantTargetTokenMode";
import type { ApiXTdhStats } from "@/generated/models/ApiXTdhStats";
import type { ApiXTdhToken } from "@/generated/models/ApiXTdhToken";
import type { ApiXTdhTokensPage } from "@/generated/models/ApiXTdhTokensPage";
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
  /** Lines saying where 6529.io listed fewer rows than it counted. */
  readonly gaps: readonly string[];
}

type FetchJson = <T>(param: {
  endpoint: string;
  params?: Record<string, string>;
}) => Promise<T>;

const GRANTS_PAGE_SIZE = 500;
const LIST_PAGE_SIZE = 100;
const MAX_PAGES = 1_000;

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
      ? `6529.io listed ${grants.length} of the ${counted} grants it counted.`
      : null;
  return { grants, gap };
}

async function fetchCollections(
  identity: string,
  fetchJson: FetchJson
): Promise<ApiXTdhCollection[]> {
  const byContract = new Map<string, ApiXTdhCollection>();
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
    // One page has no page edge for equal values to move across. The list
    // gives no count, so a longer one is also read in the other orders.
    if (pages === 1) {
      break;
    }
  }
  return [...byContract.values()];
}

async function fetchCollectionTokens(
  identity: string,
  collection: ApiXTdhCollection,
  fetchJson: FetchJson
): Promise<{ tokens: ApiXTdhToken[]; gap: string | null }> {
  const byToken = new Map<number, ApiXTdhToken>();
  // The collection counts its tokens with xTDH on them.
  const withXtdh = () =>
    [...byToken.values()].filter((token) => token.xtdh > 0).length;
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
    if (withXtdh() >= collection.total_token_count) {
      break;
    }
  }
  const tokens = [...byToken.values()].sort((a, b) => a.token - b.token);
  const listed = withXtdh();
  const name = collection.collection_name ?? collection.contract;
  const gap =
    listed < collection.total_token_count
      ? `6529.io listed ${listed} of the ${collection.total_token_count} tokens with xTDH it counted in ${name}.`
      : null;
  return { tokens, gap };
}

/** Reads one identity's record. `identity` is its handle or a wallet. */
export async function fetchXtdhRecord(
  identity: string,
  fetchJson: FetchJson = commonApiFetch
): Promise<XtdhRecordSource> {
  const [stats, grants, collections] = await Promise.all([
    fetchJson<ApiXTdhStats>({
      endpoint: `xtdh/stats/${encodeURIComponent(identity)}`,
    }),
    fetchGrants(identity, fetchJson),
    fetchCollections(identity, fetchJson),
  ]);
  const tokens: ApiXTdhToken[] = [];
  const gaps: string[] = grants.gap ? [grants.gap] : [];
  for (const collection of collections) {
    const result = await fetchCollectionTokens(identity, collection, fetchJson);
    tokens.push(...result.tokens);
    if (result.gap) {
      gaps.push(result.gap);
    }
  }
  return { stats, grants: grants.grants, collections, tokens, gaps };
}

export const XTDH_RECORD_NOTE =
  "Grant status and dates are as of when this file was made. xTDH amounts and rates are 6529.io's figures from its last daily xTDH run before then, which counts up to 00:00 UTC.";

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

/** A text cell; one that a spreadsheet would read as a formula is quoted. */
function textCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** A number without float noise past six decimals. */
function numberCell(value: number): string {
  return Number.isFinite(value) ? String(Number(value.toFixed(6))) : "";
}

/** A UTC time to the second, such as 2026-12-17T00:00:00Z. */
function utcTime(millis: number): string {
  return new Date(millis).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function line(cells: readonly string[]): string {
  return cells.join(",");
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
  const lines = [
    line([
      "xTDH record",
      textCell(identityName),
      textCell(primaryAddress),
      `made ${utcTime(madeAt.getTime())} UTC`,
    ]),
    line(["note", textCell(XTDH_RECORD_NOTE)]),
    ...source.gaps.map((gap) => line(["note", textCell(gap)])),
    line([...XTDH_RECORD_COLUMNS]),
    tableLine(total("balance", stats.xtdh_rate, stats.xtdh)),
    tableLine(total("generated", stats.generation_rate, stats.generated_total)),
    tableLine(total("given", stats.outgoing_rate, stats.outgoing_total)),
    tableLine(total("received", stats.incoming_rate, stats.incoming_total)),
    ...source.grants.map((grant) =>
      tableLine({
        section: "given",
        item: "grant",
        collection: textCell(grant.target_collection_name ?? ""),
        contract: textCell(grant.target_contract),
        grant_id: textCell(grant.id),
        status: textCell(grant.status),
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
          collection: textCell(names.get(token.contract.toLowerCase()) ?? ""),
          contract: textCell(token.contract),
          token: String(token.token),
          rate_per_day: numberCell(token.xtdh_rate),
          xtdh: numberCell(token.xtdh),
        })
      ),
  ];
  return `${lines.join("\r\n")}\r\n`;
}

/** Such as xtdh-record-alice-2026-12-11.csv. */
export function xtdhRecordFileName(identityName: string, madeAt: Date): string {
  const slug =
    identityName
      .toLowerCase()
      .replaceAll(/[^a-z0-9._-]+/g, "-")
      .replaceAll(/^-+|-+$/g, "")
      .slice(0, 60) || "identity";
  return `xtdh-record-${slug}-${utcTime(madeAt.getTime()).slice(0, 10)}.csv`;
}
