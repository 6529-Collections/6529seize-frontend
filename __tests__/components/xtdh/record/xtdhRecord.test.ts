import {
  buildXtdhRecordCsv,
  fetchXtdhRecord,
  UTF8_BOM,
  XTDH_RECORD_COLUMNS,
  XTDH_RECORD_NOTE,
  xtdhRecordFileName,
  type XtdhRecordSource,
} from "@/components/xtdh/record/xtdhRecord";
import type { ApiXTdhCollection } from "@/generated/models/ApiXTdhCollection";
import type { ApiXTdhGrant } from "@/generated/models/ApiXTdhGrant";
import { ApiXTdhGrantStatus } from "@/generated/models/ApiXTdhGrantStatus";
import { ApiXTdhGrantTargetChain } from "@/generated/models/ApiXTdhGrantTargetChain";
import { ApiXTdhGrantTargetTokenMode } from "@/generated/models/ApiXTdhGrantTargetTokenMode";
import type { ApiXTdhStats } from "@/generated/models/ApiXTdhStats";
import type { ApiXTdhToken } from "@/generated/models/ApiXTdhToken";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

const DEC_1 = Date.UTC(2026, 11, 1);
const DEC_5 = Date.UTC(2026, 11, 5, 12, 30);
const MADE_AT = new Date(Date.UTC(2026, 11, 11, 14, 5, 9, 450));

const stats = {
  xtdh: 1234.5,
  xtdh_rate: 10.25,
  generated_total: 2000,
  generation_rate: 20,
  outgoing_total: 800.1 + 0.2,
  outgoing_rate: 12,
  incoming_total: 34.5,
  incoming_rate: 2.25,
  multiplier: 0.1,
  unused_rate: 8,
  outgoing_collections_count: 2,
  outgoing_tokens_count: 3,
} as ApiXTdhStats;

function grant(overrides: Partial<ApiXTdhGrant>): ApiXTdhGrant {
  return {
    id: "g1",
    grantor: {} as ApiXTdhGrant["grantor"],
    target_chain: ApiXTdhGrantTargetChain.EthereumMainnet,
    target_contract: "0xaaa",
    target_token_mode: ApiXTdhGrantTargetTokenMode.All,
    target_tokens_count: 0,
    target_collection_name: "Punks, Inc",
    created_at: DEC_1,
    updated_at: DEC_1,
    valid_from: DEC_1,
    valid_to: null,
    rate: 5,
    error_details: null,
    status: ApiXTdhGrantStatus.Granted,
    is_irrevocable: false,
    total_granted: 50,
    ...overrides,
  };
}

function token(contract: string, id: number, xtdh: number): ApiXTdhToken {
  return {
    contract,
    token: id,
    owner: {} as ApiXTdhToken["owner"],
    xtdh,
    xtdh_rate: xtdh / 10,
    total_contributor_count: 1,
    active_contributor_count: 1,
  };
}

function collection(
  contract: string,
  name: string | null,
  count: number
): ApiXTdhCollection {
  return {
    contract,
    collection_name: name,
    xtdh: 0,
    xtdh_rate: 0,
    total_token_count: count,
    active_token_count: count,
    total_contributor_count: 1,
    active_contributor_count: 1,
  };
}

const emptySource: XtdhRecordSource = {
  stats,
  grants: [],
  collections: [],
  tokens: [],
  gaps: [],
};

/** The CSV's lines, after checking it starts with the UTF-8 mark. */
function csvLines(source: XtdhRecordSource): string[] {
  const csv = buildXtdhRecordCsv({
    identityName: "alice",
    primaryAddress: "0xabc",
    madeAt: MADE_AT,
    source,
  });
  expect(csv.startsWith(UTF8_BOM)).toBe(true);
  return csv.slice(UTF8_BOM.length).split("\r\n");
}

describe("buildXtdhRecordCsv", () => {
  it("writes the header, the note, totals, grants given and tokens held", () => {
    const source: XtdhRecordSource = {
      stats,
      grants: [
        grant({}),
        grant({
          id: "g2",
          target_contract: "0xbbb",
          target_collection_name: "=HYPERLINK(1)",
          target_token_mode: ApiXTdhGrantTargetTokenMode.Include,
          target_tokens_count: 3,
          valid_from: null,
          valid_to: DEC_5,
          status: ApiXTdhGrantStatus.Pending,
          total_granted: 0,
        }),
      ],
      collections: [collection("0xCCC", 'The "C" set', 1)],
      tokens: [
        token("0xccc", 7, 12.3456789),
        // Nothing on it and nothing coming: left out.
        { ...token("0xccc", 8, 0), xtdh_rate: 0 },
      ],
      gaps: [],
    };

    expect(csvLines(source)).toEqual([
      "xTDH record,alice,0xabc,made 2026-12-11T14:05:09Z",
      `note,"${XTDH_RECORD_NOTE}"`,
      XTDH_RECORD_COLUMNS.join(","),
      "total,balance,,,,,,,10.25,1234.5,,,",
      "total,generated,,,,,,,20,2000,,,",
      "total,given,,,,,,,12,800.3,,,",
      "total,received,,,,,,,2.25,34.5,,,",
      'given,grant,"Punks, Inc",0xaaa,,g1,GRANTED,all,5,50,2026-12-01T00:00:00Z,2026-12-01T00:00:00Z,no end',
      "given,grant,'=HYPERLINK(1),0xbbb,,g2,PENDING,3,5,0,2026-12-01T00:00:00Z,,2026-12-05T12:30:00Z",
      'received,token,"The ""C"" set",0xccc,7,,,,1.234568,12.345679,,,',
      "",
    ]);
  });

  it("adds every gap 6529.io left to the note, so the columns stay on row 3", () => {
    const lines = csvLines({
      ...emptySource,
      gaps: [
        "When this file was made, 6529.io listed 1 of the 2 grants it counted.",
        "6529.io listed 3 of the 4 tokens with xTDH it counted in C.",
      ],
    });
    expect(lines.slice(1, 3)).toEqual([
      `note,"${XTDH_RECORD_NOTE} When this file was made, 6529.io listed 1 of the 2 grants it counted. 6529.io listed 3 of the 4 tokens with xTDH it counted in C."`,
      XTDH_RECORD_COLUMNS.join(","),
    ]);
  });

  it("starts a new note cell only past Excel's 32,767-character cell limit", () => {
    const gaps = Array.from(
      { length: 600 },
      (_, index) =>
        `6529.io listed 0 of the ${index + 1} tokens with xTDH it counted in C${index}.`
    );
    const lines = csvLines({ ...emptySource, gaps });
    // The note is quoted for its commas. The gap lines have none.
    const row = /^note,"([^"]*)",([^,"]*)$/.exec(lines[1] ?? "");
    expect(row).not.toBeNull();
    const [first, second] = [row?.[1] ?? "", row?.[2] ?? ""];
    // The first cell takes the note and as many lines as fit: 504 of them,
    // 32,764 characters. The 505th, 64 characters, would pass the limit.
    expect(first).toBe([XTDH_RECORD_NOTE, ...gaps.slice(0, 504)].join(" "));
    expect(first).toHaveLength(32_764);
    expect(second).toBe(gaps.slice(504).join(" "));
    expect(lines[2]).toBe(XTDH_RECORD_COLUMNS.join(","));
  });

  it("keeps a note of exactly 32,767 characters in one cell", () => {
    const gap = `6529.io ${"x".repeat(32_767 - XTDH_RECORD_NOTE.length - 9)}`;
    const cell = `${XTDH_RECORD_NOTE} ${gap}`;
    expect(cell).toHaveLength(32_767);
    expect(csvLines({ ...emptySource, gaps: [gap] })[1]).toBe(`note,"${cell}"`);
  });

  it("starts a second cell at 32,768 characters", () => {
    const gap = `6529.io ${"x".repeat(32_767 - XTDH_RECORD_NOTE.length - 8)}`;
    expect(`${XTDH_RECORD_NOTE} ${gap}`).toHaveLength(32_768);
    expect(csvLines({ ...emptySource, gaps: [gap] })[1]).toBe(
      `note,"${XTDH_RECORD_NOTE}",${gap}`
    );
  });

  it.each([
    ["=", "=A1", "'=A1"],
    ["+", "+A1", "'+A1"],
    ["-", "-A1", "'-A1"],
    ["@", "@SUM(A1)", "'@SUM(A1)"],
    ["a tab", "\tA1", "'\tA1"],
    ["a carriage return", "\rA1", '"\'\rA1"'],
  ])("writes a name that starts with %s as text", (_start, name, cell) => {
    const lines = csvLines({
      ...emptySource,
      grants: [grant({ target_collection_name: name })],
    });
    expect(lines[7]).toBe(
      `given,grant,${cell},0xaaa,,g1,GRANTED,all,5,50,2026-12-01T00:00:00Z,2026-12-01T00:00:00Z,no end`
    );
  });

  it("quotes a name with a line break, and keeps it in one row", () => {
    const lines = csvLines({
      ...emptySource,
      grants: [grant({ target_collection_name: "Line one\nLine two" })],
    });
    expect(lines[7]).toBe(
      'given,grant,"Line one\nLine two",0xaaa,,g1,GRANTED,all,5,50,2026-12-01T00:00:00Z,2026-12-01T00:00:00Z,no end'
    );
    expect(lines).toHaveLength(9);
  });
});

describe("xtdhRecordFileName", () => {
  it("names the file after the identity and the UTC date", () => {
    expect(xtdhRecordFileName("Alice.eth", MADE_AT)).toBe(
      "xtdh-record-alice.eth-2026-12-11.csv"
    );
    expect(xtdhRecordFileName("??", MADE_AT)).toBe(
      "xtdh-record-identity-2026-12-11.csv"
    );
  });

  it("drops dashes at either end of the name, and keeps them inside", () => {
    expect(xtdhRecordFileName("--My  Wallet--", MADE_AT)).toBe(
      "xtdh-record-my-wallet-2026-12-11.csv"
    );
    expect(xtdhRecordFileName("a--b", MADE_AT)).toBe(
      "xtdh-record-a--b-2026-12-11.csv"
    );
  });
});

describe("fetchXtdhRecord", () => {
  type Call = {
    endpoint: string;
    params?: Partial<
      Record<"page" | "sort" | "sort_direction" | "order", string>
    >;
  };

  function api(handlers: Record<string, (call: Call) => unknown>) {
    const calls: Call[] = [];
    const fetchJson = jest.fn(async (call: Call) => {
      calls.push(call);
      const key = call.endpoint.startsWith("xtdh/stats/")
        ? "stats"
        : call.endpoint;
      const handler = handlers[key];
      if (!handler) {
        throw new Error(`unexpected ${call.endpoint}`);
      }
      return handler(call);
    });
    return { calls, fetchJson: fetchJson as never };
  }

  it("pages through every grants page and every token page", async () => {
    const pages: Record<string, ApiXTdhGrant[]> = {
      "1": [grant({ id: "g1" }), grant({ id: "g2" })],
      "2": [grant({ id: "g3" })],
    };
    const { calls, fetchJson } = api({
      stats: () => stats,
      "xtdh/grants": ({ params }) => ({
        data: pages[params!.page!],
        count: 3,
        page: Number(params!.page),
        next: params!.page === "1",
      }),
      "xtdh/collections": () => ({
        data: [collection("0xccc", "C", 2)],
        page: 1,
        next: false,
      }),
      "xtdh/tokens": ({ params }) => ({
        data: [token("0xccc", params!.page === "1" ? 1 : 2, 5)],
        page: Number(params!.page),
        next: params!.page === "1",
      }),
    });

    const record = await fetchXtdhRecord("alice", fetchJson);

    expect(record.grants.map((g) => g.id)).toEqual(["g1", "g2", "g3"]);
    expect(record.tokens.map((t) => t.token)).toEqual([1, 2]);
    expect(record.gaps).toEqual([]);
    expect(calls.find((c) => c.endpoint === "xtdh/grants")?.params).toEqual(
      expect.objectContaining({ grantor: "alice", page_size: "500" })
    );
    expect(
      calls.filter((c) => c.endpoint === "xtdh/tokens")[0]?.params
    ).toEqual(
      expect.objectContaining({ identity: "alice", contract: "0xccc" })
    );
  });

  it("reads again in other orders when equal values hid a row, and notes what stays missing", async () => {
    const { fetchJson } = api({
      stats: () => stats,
      // The first order shows g1 twice; the second shows g2. g3 never shows.
      "xtdh/grants": ({ params }) => ({
        data:
          params!.sort === "created_at" && params!.sort_direction === "ASC"
            ? [grant({ id: "g1" }), grant({ id: "g1" })]
            : [grant({ id: "g2" })],
        count: 3,
        page: 1,
        next: false,
      }),
      "xtdh/collections": () => ({
        data: [collection("0xccc", "C", 2)],
        page: 1,
        next: false,
      }),
      "xtdh/tokens": ({ params }) => ({
        data: [token("0xccc", params!.order === "DESC" ? 1 : 2, 5)],
        page: 1,
        next: false,
      }),
    });

    const record = await fetchXtdhRecord("alice", fetchJson);

    expect(record.grants.map((g) => g.id)).toEqual(["g1", "g2"]);
    expect(record.tokens.map((t) => t.token)).toEqual([1, 2]);
    expect(record.gaps).toEqual([
      "When this file was made, 6529.io listed 2 of the 3 grants it counted.",
    ]);
  });

  it("reads collections in other orders when they span pages", async () => {
    const { fetchJson } = api({
      stats: () => stats,
      "xtdh/grants": () => ({ data: [], count: 0, page: 1, next: false }),
      // Ordered by xTDH, two collections with equal xTDH swap places between
      // the two pages, so 0xbbb never shows. Ascending, it does.
      "xtdh/collections": ({ params }) =>
        params!.order === "DESC"
          ? {
              data: [collection("0xaaa", "A", 0)],
              page: Number(params!.page),
              next: params!.page === "1",
            }
          : {
              data: [collection("0xbbb", "B", 0), collection("0xaaa", "A", 0)],
              page: 1,
              next: false,
            },
      "xtdh/tokens": () => ({ data: [], page: 1, next: false }),
    });

    const record = await fetchXtdhRecord("alice", fetchJson);

    expect(record.collections.map((c) => c.contract)).toEqual([
      "0xaaa",
      "0xbbb",
    ]);
    // The list has no count, so the file says it can't show it is complete.
    expect(record.gaps).toEqual([
      "6529.io gives no count of the collections, so some may be missing from the 2 listed here.",
    ]);
  });

  it("reads tokens again until it has every token with xTDH and every token with a rate", async () => {
    const { fetchJson } = api({
      stats: () => stats,
      "xtdh/grants": () => ({ data: [], count: 0, page: 1, next: false }),
      // One token with xTDH, and two with a rate: token 2 has no xTDH yet.
      "xtdh/collections": () => ({
        data: [{ ...collection("0xccc", "C", 1), active_token_count: 2 }],
        page: 1,
        next: false,
      }),
      // xTDH descending ends at token 1; token 2 shows only in other orders.
      "xtdh/tokens": ({ params }) => ({
        data:
          params!.order === "DESC" && params!.sort === "xtdh"
            ? [token("0xccc", 1, 5)]
            : [token("0xccc", 1, 5), { ...token("0xccc", 2, 0), xtdh_rate: 1 }],
        page: 1,
        next: false,
      }),
    });

    const record = await fetchXtdhRecord("alice", fetchJson);

    expect(record.tokens.map((t) => t.token)).toEqual([1, 2]);
    expect(record.gaps).toEqual([]);
  });

  it("reads up to 4 collections at once and keeps their order", async () => {
    const contracts = ["0xa1", "0xa2", "0xa3", "0xa4", "0xa5", "0xa6"];
    let inFlight = 0;
    let mostInFlight = 0;
    const { fetchJson } = api({
      stats: () => stats,
      "xtdh/grants": () => ({ data: [], count: 0, page: 1, next: false }),
      "xtdh/collections": () => ({
        data: contracts.map((contract) => collection(contract, contract, 1)),
        page: 1,
        next: false,
      }),
      "xtdh/tokens": async (call) => {
        const contract = (call.params as { contract: string }).contract;
        inFlight += 1;
        mostInFlight = Math.max(mostInFlight, inFlight);
        // The first collections answer last.
        const wait = (contracts.length - contracts.indexOf(contract)) * 5;
        await new Promise((resolve) => setTimeout(resolve, wait));
        inFlight -= 1;
        return { data: [token(contract, 1, 5)], page: 1, next: false };
      },
    });

    const record = await fetchXtdhRecord("alice", fetchJson);

    expect(record.tokens.map((t) => t.contract)).toEqual(contracts);
    expect(mostInFlight).toBe(4);
  });

  it("starts no more collection reads once one fails, and fails after the started ones end", async () => {
    const contracts = ["0xb1", "0xb2", "0xb3", "0xb4", "0xb5", "0xb6", "0xb7"];
    const started: string[] = [];
    const ended: string[] = [];
    const { fetchJson } = api({
      stats: () => stats,
      "xtdh/grants": () => ({ data: [], count: 0, page: 1, next: false }),
      "xtdh/collections": () => ({
        data: contracts.map((contract) => collection(contract, contract, 1)),
        page: 1,
        next: false,
      }),
      "xtdh/tokens": async (call) => {
        const contract = (call.params as { contract: string }).contract;
        started.push(contract);
        if (contract === "0xb1") {
          throw new Error("down");
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
        ended.push(contract);
        return { data: [token(contract, 1, 5)], page: 1, next: false };
      },
    });

    await expect(fetchXtdhRecord("alice", fetchJson)).rejects.toThrow("down");

    expect(ended).toEqual(["0xb2", "0xb3", "0xb4"]);
    expect(started).toEqual(["0xb1", "0xb2", "0xb3", "0xb4"]);
  });

  it("notes the tokens 6529.io counted but never listed", async () => {
    const { fetchJson } = api({
      stats: () => stats,
      "xtdh/grants": () => ({ data: [], count: 0, page: 1, next: false }),
      "xtdh/collections": () => ({
        data: [{ ...collection("0xccc", "C", 2), active_token_count: 3 }],
        page: 1,
        next: false,
      }),
      "xtdh/tokens": () => ({
        data: [token("0xccc", 1, 5)],
        page: 1,
        next: false,
      }),
    });

    const record = await fetchXtdhRecord("alice", fetchJson);

    expect(record.gaps).toEqual([
      "6529.io listed 1 of the 2 tokens with xTDH it counted in C.",
      "6529.io listed 1 of the 3 tokens with an xTDH rate it counted in C.",
    ]);
  });
});
