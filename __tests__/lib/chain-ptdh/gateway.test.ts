import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  PTDH_PAGE_SIZE,
  PtdhAnswerError,
  ptdhGateway,
  PtdhTooManyError,
  type PtdhGrant,
  type PtdhHolder,
} from "@/lib/chain-ptdh/gateway";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

const gatewayGet = chainGatewayGet as jest.Mock;

const ALICE: Hex = `0x${"0a".repeat(32)}`;
const BOB: Hex = `0x${"0b".repeat(32)}`;
const WALLET: Hex = `0x${"cd".repeat(20)}`;

const word = (n: number): Hex => `0x${n.toString(16).padStart(64, "0")}`;

const SCOPE: PtdhGrant["scope"] = {
  scopeId: word(9),
  flags: 0,
  unlimited: false,
  nic: false,
  repAnyCategory: false,
  repCategories: [{ id: word(7), name: "Art" }],
  waveRepAnyWave: false,
  waveRepWaves: [],
  allDecisions: false,
  waves: [word(8)],
  decisions: [],
  families: { rep: true, nic: false, waveRep: false, decisions: true },
};

function grant(overrides: Partial<PtdhGrant>): PtdhGrant {
  return {
    grantId: word(1),
    index: 0,
    grantor: ALICE,
    grantee: { kind: "identity", principalId: BOB, wallet: null },
    status: "active",
    amount: "100",
    held: "0",
    used: { rep: "0", nic: "0", waveRep: "0" },
    endDay: 20_800,
    settleDay: 20_700,
    cutDay: 0,
    votesEnded: false,
    scope: SCOPE,
    ...overrides,
  };
}

/** `count` grants made by `grantor`, indexes from `from`. */
const givenPage = (from: number, count: number, grantor: Hex = ALICE) =>
  Array.from({ length: count }, (_, i) =>
    grant({ grantId: word(from + i), index: from + i, grantor })
  );

const queryOf = (call: unknown[]) =>
  (call[1] as { query: Record<string, unknown> }).query;

beforeEach(() => {
  gatewayGet.mockReset();
});

describe("ptdhGateway.grantsByGiver", () => {
  it("reads one short page at the head", async () => {
    gatewayGet.mockResolvedValueOnce(givenPage(0, 3));
    await expect(ptdhGateway.grantsByGiver(ALICE)).resolves.toHaveLength(3);
    expect(gatewayGet).toHaveBeenCalledWith(
      `/v1/ptdh/grants/by-grantor/${ALICE}`,
      {
        signal: undefined,
        query: { at: "head", limit: PTDH_PAGE_SIZE, after: undefined },
      }
    );
  });

  it("follows full pages from the last index", async () => {
    gatewayGet
      .mockResolvedValueOnce(givenPage(0, PTDH_PAGE_SIZE))
      .mockResolvedValueOnce(givenPage(PTDH_PAGE_SIZE, 2));
    const grants = await ptdhGateway.grantsByGiver(ALICE);
    expect(grants).toHaveLength(PTDH_PAGE_SIZE + 2);
    expect(queryOf(gatewayGet.mock.calls[1])).toEqual(
      expect.objectContaining({ after: String(PTDH_PAGE_SIZE - 1) })
    );
  });

  it("refuses a grant made by someone else", async () => {
    gatewayGet.mockResolvedValueOnce([
      ...givenPage(0, 1),
      ...givenPage(1, 1, BOB),
    ]);
    await expect(ptdhGateway.grantsByGiver(ALICE)).rejects.toBeInstanceOf(
      PtdhAnswerError
    );
  });

  it("reads an empty list as no grants", async () => {
    gatewayGet.mockResolvedValueOnce([]);
    await expect(ptdhGateway.grantsByGiver(ALICE)).resolves.toEqual([]);
  });

  it.each([
    ["no JSON or no data", undefined],
    ["data null", null],
    ["an object", {}],
    ["a string", "[]"],
  ])("refuses a page of %s as no answer", async (_, answer) => {
    gatewayGet.mockResolvedValueOnce(answer);
    await expect(ptdhGateway.grantsByGiver(ALICE)).rejects.toThrow(
      new PtdhAnswerError("The 6529 Network sent no answer.")
    );
  });

  it("refuses a missing later page, not only the first", async () => {
    gatewayGet
      .mockResolvedValueOnce(givenPage(0, PTDH_PAGE_SIZE))
      .mockResolvedValueOnce(null);
    await expect(ptdhGateway.grantsByGiver(ALICE)).rejects.toThrow(
      new PtdhAnswerError("The 6529 Network sent no answer.")
    );
  });

  it("says a list is longer than it reads, after 20 full pages", async () => {
    gatewayGet.mockImplementation(
      async (_path: string, options: { query: { after?: string } }) => {
        const { after } = options.query;
        const from = after === undefined ? 0 : Number(after) + 1;
        return givenPage(from, PTDH_PAGE_SIZE);
      }
    );
    const read = ptdhGateway.grantsByGiver(ALICE);
    await expect(read).rejects.toBeInstanceOf(PtdhTooManyError);
    await expect(read).rejects.toBeInstanceOf(PtdhAnswerError);
    expect(gatewayGet).toHaveBeenCalledTimes(20);
  });

  const NOT_IN_FULL = new PtdhAnswerError(
    "The 6529 Network answered with a grant it didn't describe in full."
  );
  const withScope = (scope: unknown) =>
    grant({ scope: scope as PtdhGrant["scope"] });

  it.each([
    ["no scope", withScope(undefined)],
    ["an empty scope", withScope({})],
    ["waves that aren't a list", withScope({ ...SCOPE, waves: null })],
    ["a decision that isn't an id", withScope({ ...SCOPE, decisions: [7] })],
    ["no wave REP waves", withScope({ ...SCOPE, waveRepWaves: undefined })],
    [
      "a category with no id",
      withScope({ ...SCOPE, repCategories: [{ name: "Art" }] }),
    ],
    ["no families", withScope({ ...SCOPE, families: undefined })],
    [
      "a family that isn't true or false",
      withScope({ ...SCOPE, families: { ...SCOPE.families, rep: "yes" } }),
    ],
    [
      "a category name that isn't a string",
      withScope({ ...SCOPE, repCategories: [{ id: word(7), name: 7 }] }),
    ],
    ["no unlimited flag", withScope({ ...SCOPE, unlimited: undefined })],
    ["a flag that's the string false", withScope({ ...SCOPE, nic: "false" })],
    ["no all-decisions flag", withScope({ ...SCOPE, allDecisions: undefined })],
    ["an any-category flag of 0", withScope({ ...SCOPE, repAnyCategory: 0 })],
    ["no any-wave flag", withScope({ ...SCOPE, waveRepAnyWave: undefined })],
    ["no votes-ended flag", grant({ votesEnded: undefined as never })],
    ["a votes-ended flag of 'false'", grant({ votesEnded: "false" as never })],
    ["no grantee", grant({ grantee: null as never })],
    [
      "a grantee that's neither an identity nor a wallet",
      grant({
        grantee: { kind: "group", principalId: BOB, wallet: null } as never,
      }),
    ],
    [
      "a principal id that isn't a string",
      grant({
        grantee: { kind: "identity", principalId: 7, wallet: null } as never,
      }),
    ],
    [
      "a wallet that isn't a string",
      grant({
        grantee: { kind: "wallet", principalId: null, wallet: 7 } as never,
      }),
    ],
    ["an unknown status", grant({ status: "paused" as never })],
    ["an amount that isn't a string", grant({ amount: 100 as never })],
    ["no grantor", grant({ grantor: undefined as never })],
    ["a grant id that isn't a string", grant({ grantId: 1 as never })],
    ["an index that isn't a number", grant({ index: "0" as never })],
    ["an end day that isn't a number", grant({ endDay: null as never })],
    ["a row that isn't an object", "grant" as unknown as PtdhGrant],
  ])("refuses a grant with %s", async (_, row) => {
    gatewayGet.mockResolvedValueOnce([...givenPage(0, 1), row]);
    await expect(ptdhGateway.grantsByGiver(ALICE)).rejects.toThrow(NOT_IN_FULL);
  });
});

describe("ptdhGateway.grantsByHolder", () => {
  it("follows full pages from the last grant id", async () => {
    const first = givenPage(0, PTDH_PAGE_SIZE);
    gatewayGet
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(givenPage(PTDH_PAGE_SIZE, 1));
    const grants = await ptdhGateway.grantsByHolder(BOB);
    expect(grants).toHaveLength(PTDH_PAGE_SIZE + 1);
    expect(gatewayGet.mock.calls[0]?.[0]).toBe(
      `/v1/ptdh/grants/by-grantee/${BOB}`
    );
    expect(queryOf(gatewayGet.mock.calls[1])).toEqual(
      expect.objectContaining({ after: first.at(-1)?.grantId })
    );
  });

  it("reads a wallet's own grants and refuses one held by its identity", async () => {
    const toWallet = grant({
      grantee: { kind: "wallet", principalId: null, wallet: WALLET },
    });
    gatewayGet.mockResolvedValueOnce([toWallet]);
    await expect(ptdhGateway.grantsByHolder(WALLET)).resolves.toEqual([
      toWallet,
    ]);

    gatewayGet.mockResolvedValueOnce([grant({})]);
    await expect(ptdhGateway.grantsByHolder(WALLET)).rejects.toBeInstanceOf(
      PtdhAnswerError
    );
  });

  it("refuses a grant held by another identity", async () => {
    gatewayGet.mockResolvedValueOnce([grant({})]);
    await expect(ptdhGateway.grantsByHolder(ALICE)).rejects.toBeInstanceOf(
      PtdhAnswerError
    );
  });

  it("refuses a grant with no holder", async () => {
    gatewayGet.mockResolvedValueOnce([grant({ grantee: null as never })]);
    await expect(ptdhGateway.grantsByHolder(BOB)).rejects.toBeInstanceOf(
      PtdhAnswerError
    );
  });
});

describe("ptdhGateway.holder", () => {
  const summary = (holder: PtdhHolder["holder"]) =>
    ({ holder, gave: {}, holds: {}, checkedDay: 0 }) as unknown as PtdhHolder;

  it("returns the summary for the id asked for", async () => {
    const own = summary({ kind: "identity", principalId: ALICE, wallet: null });
    gatewayGet.mockResolvedValueOnce(own);
    await expect(ptdhGateway.holder(ALICE)).resolves.toBe(own);
    expect(gatewayGet).toHaveBeenCalledWith(`/v1/ptdh/holders/${ALICE}`, {
      signal: undefined,
      query: { at: "head" },
    });
  });

  it("refuses a summary for another identity", async () => {
    gatewayGet.mockResolvedValueOnce(
      summary({ kind: "identity", principalId: BOB, wallet: null })
    );
    await expect(ptdhGateway.holder(ALICE)).rejects.toBeInstanceOf(
      PtdhAnswerError
    );
  });

  it.each([
    ["no JSON or no data", undefined],
    ["data null", null],
    ["false", false],
    ["0", 0],
    ["an empty string", ""],
    ["a number", 42],
    ["an array", []],
    ["an empty object", {}],
    ["holder null", { holder: null }],
  ])("refuses an answer of %s", async (_, answer) => {
    gatewayGet.mockResolvedValueOnce(answer);
    await expect(ptdhGateway.holder(ALICE)).rejects.toThrow(
      new PtdhAnswerError("The 6529 Network sent no answer.")
    );
  });
});
