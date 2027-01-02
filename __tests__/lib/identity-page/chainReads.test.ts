import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  readBlockTime,
  readChainSince,
  readChainIdentityOf,
  readIdentityControl,
  readIdentityValidators,
  readMade,
  readWaitingApprovals,
  type ChainIdentityRead,
} from "@/lib/identity-page/chainReads";
import { unitsToDecimal } from "@/lib/identity-page/chainValues";
import { readWalletHoldings } from "@/lib/identity-page/walletHoldings";
import { gatewayAnswer } from "../../../tests/support/identityPageGateway";
import { validatorAuthKey } from "@/lib/identity-page/validatorKeys";
import fixture from "../../../tests/support/identityPageFixture.json";

// The identity page's made-up gateway fixture answers every read here.
jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGatewayGet: jest.fn(),
  chainGateway: {
    getIdentityByWallet: jest.fn(),
    getIdentityByWalletFinalized: jest.fn(),
    getState: jest.fn(),
    getStateAtHead: jest.fn(),
    getIdentityControl: jest.fn(),
  },
}));

const get = jest.mocked(chainGatewayGet);
const byWallet = jest.mocked(chainGateway.getIdentityByWallet);
const getState = jest.mocked(chainGateway.getState);
jest.mock("@/lib/chain-identity/operation", () => ({
  expectedNetworkId: () => fixture.networkId,
}));

const getHeadState = jest.mocked(chainGateway.getStateAtHead);
const head = {
  at: "head",
  height: 10,
  headHeight: 10,
  finalizedHeight: 8,
  network: fixture.networkId,
  root: "0x" + "11".repeat(32),
};
const getControl = jest.mocked(chainGateway.getIdentityControl);
const north = fixture.northlight;
const quiet = fixture.quietharbor;
/** The shared wallet's payment in the fixture. */
const PROPOSAL_ID = `0x${"5a".repeat(32)}`;
/** The wallet with no identity that the shared wallet's payment goes to. */
const PAYEE = "0x51a7e3c09b2d4f6a8e1c3b5d7f9a2c4e6b8d0f13";

const readNorthApprovals = () =>
  readWaitingApprovals(north.primary as `0x${string}`);

/** The fixture's answers, with the payment's list row or own read changed. */
function withPayment(changes: {
  readonly row?: (row: Record<string, unknown>) => unknown;
  readonly proposal?: (proposal: Record<string, unknown>) => unknown;
}): void {
  const { row: changeRow, proposal: changeProposal } = changes;
  get.mockImplementation(async (path: string) => {
    const answer = gatewayAnswer(path);
    if (changeRow && path.endsWith("/proposals") && Array.isArray(answer)) {
      return answer.map((row: Record<string, unknown>) =>
        changeRow(row)
      ) as never;
    }
    if (changeProposal && path.startsWith("/v1/proposal/")) {
      return (changeProposal(answer as Record<string, unknown>) ??
        null) as never;
    }
    return (answer ?? null) as never;
  });
}

/** The fixture's answers, with the payment's action on its list row changed. */
function withAction(
  change: (action: Record<string, unknown>) => unknown
): void {
  get.mockImplementation(async (path: string) => {
    const answer = gatewayAnswer(path);
    if (path.endsWith("/proposals") && Array.isArray(answer)) {
      return answer.map((row: Record<string, unknown>) => ({
        ...row,
        action: change(row["action"] as Record<string, unknown>),
      })) as never;
    }
    return (answer ?? null) as never;
  });
}

/** When this file loaded, after the fixture, on the real clock. */
const LOADED_AT = Date.now();
/** "Now" in the fixture: Fri 11 Dec 2026, 13:00 UTC. */
const FIXTURE_NOW = Date.parse("2026-12-11T13:00:00Z");
const DAY = 86_400_000;

/** The fixture's answers, with each ValidatorAuth record changed. */
function withValidatorAuth(
  change: (fields: Record<string, unknown>) => Record<string, unknown>
): void {
  getState.mockImplementation(async (key) => {
    const answer = gatewayAnswer(`/v1/state/${key}`) as {
      valueFields: Record<string, unknown> | null;
    };
    return (
      key.startsWith("0x0c12") && answer.valueFields
        ? { ...answer, valueFields: change(answer.valueFields) }
        : answer
    ) as never;
  });
}

beforeEach(() => {
  getHeadState.mockClear();
  jest.spyOn(Date, "now").mockReturnValue(FIXTURE_NOW);
  get.mockImplementation(
    async (path: string) => (gatewayAnswer(path) ?? null) as never
  );
  byWallet.mockImplementation(
    async (wallet) =>
      (gatewayAnswer(`/v1/identities/by-wallet/${wallet}`) ?? null) as never
  );
  getState.mockImplementation(
    async (key) => gatewayAnswer(`/v1/state/${key}`) as never
  );
  getHeadState.mockImplementation(async (key) => ({
    read: head,
    data: await getState(key),
  }));
  getControl.mockResolvedValue({
    seniors: 2,
    wallets: [],
    pending: [],
  } as never);
});

const identityOf = async (wallet: string) =>
  (await readChainIdentityOf([wallet])) as ChainIdentityRead;

describe("the identity page's chain reads", () => {
  it("keeps finalized TDH reads separate from head reads, even for a missing wallet", async () => {
    const finalized = jest.mocked(chainGateway.getIdentityByWalletFinalized);
    finalized.mockResolvedValueOnce(null).mockResolvedValueOnce({
      data: { principalId: north.principalId } as never,
      read: { height: 42 },
    });
    const signal = new AbortController().signal;
    const found = await readChainIdentityOf(
      [north.madeWallet, north.primary],
      signal,
      "finalized"
    );
    expect(found?.principalId).toBe(north.principalId);
    expect(finalized).toHaveBeenNthCalledWith(
      2,
      north.primary.toLowerCase(),
      signal
    );
    expect(byWallet).not.toHaveBeenCalled();
  });

  it("finds the identity by its wallets, in order, and null for none", async () => {
    const found = await readChainIdentityOf([
      "0x0000000000000000000000000000000000000001",
      north.madeWallet,
    ]);
    expect(found?.principalId).toBe(north.principalId);
    expect(byWallet).toHaveBeenCalledTimes(2);
    expect(
      await readChainIdentityOf(["0x0000000000000000000000000000000000000002"])
    ).toBeNull();
  });

  it("takes when the identity came onto the chain from its own read first", async () => {
    const northlight = await identityOf(north.primary);
    // A time other than the block's, so the order shows.
    const own = north.createdMs + 60_000;
    expect(await readChainSince({ ...northlight, createdMs: own })).toBe(own);
    expect(get).not.toHaveBeenCalledWith(
      `/v1/blocks/${north.createdHeight}`,
      expect.anything()
    );
  });

  it("falls back to the creation block's time when the identity read has none", async () => {
    const northlight = await identityOf(north.primary);
    expect(await readChainSince({ ...northlight, createdMs: null })).toBe(
      north.createdMs
    );
    expect(get).toHaveBeenCalledWith(
      `/v1/blocks/${north.createdHeight}`,
      expect.anything()
    );
  });

  it("knows no time when neither gives one, as when the gateway no longer holds the block", async () => {
    const northlight = await identityOf(north.primary);
    expect(
      await readChainSince({ ...northlight, createdMs: null, createdHeight: 5 })
    ).toBeNull();
    // An identity read that carries no creation time at all.
    const withoutTime = Object.fromEntries(
      Object.entries({ ...northlight, createdHeight: null }).filter(
        ([key]) => key !== "createdMs"
      )
    ) as unknown as ChainIdentityRead;
    expect("createdMs" in withoutTime).toBe(false);
    expect(await readChainSince(withoutTime)).toBeNull();
  });

  it("reads a block's time, and null when the node doesn't hold it", async () => {
    expect(await readBlockTime(north.createdHeight)).toBe(north.createdMs);
    expect(await readBlockTime(5)).toBeNull();
  });

  it("reads each validator's code, share and first day, and who stands for it", async () => {
    const read = await readIdentityValidators(await identityOf(north.primary));
    expect(read.standsFor).toBe(north.validatorWallet);
    expect(read.validators).toEqual([
      {
        code: "9f3a2c71",
        wallet: north.validatorWallet,
        sharePercent: 50,
        sinceMs: Date.parse("2026-11-20T00:00:00Z"),
      },
      {
        code: "c7d2e9a4",
        wallet: north.validatorWallet,
        sharePercent: 50,
        sinceMs: Date.parse("2026-12-01T00:00:00Z"),
      },
    ]);
  });

  it("reads quietharbor's two validators, named on the day it came onto the chain", async () => {
    const read = await readIdentityValidators(
      await identityOf(quiet.wallets[0]!)
    );
    expect(read.standsFor).toBe(quiet.wallets[0]);
    expect(read.validators).toEqual([
      {
        code: "51c0e7a2",
        wallet: quiet.wallets[0],
        sharePercent: 60,
        sinceMs: Date.parse("2026-11-18T00:00:00Z"),
      },
      {
        code: "a4e9b310",
        wallet: quiet.wallets[0],
        sharePercent: 40,
        sinceMs: Date.parse("2026-11-18T00:00:00Z"),
      },
    ]);
  });

  it("reads no validators and no standing wallet for an identity with none", async () => {
    const quietharbor = await identityOf(quiet.wallets[0]!);
    // Only its second wallet, which runs none.
    const read = await readIdentityValidators({
      ...quietharbor,
      wallets: [quiet.wallets[1]! as `0x${string}`],
      validatorSeat: null,
      seatDefault: null,
    });
    expect(read).toEqual({ standsFor: null, validators: [] });
  });

  it.each([
    [
      "names no key",
      (fields: Record<string, unknown>) => ({ ...fields, keys: 0 }),
    ],
    [
      "is off the chain's candidate list",
      (fields: Record<string, unknown>) => ({ ...fields, candidateAt: "0" }),
    ],
    [
      "has no weight",
      (fields: Record<string, unknown>) => ({ ...fields, weight: "0" }),
    ],
    [
      "has had no counted vote or authorization for 7 days",
      (fields: Record<string, unknown>) => ({
        ...fields,
        authorizedMs: String(FIXTURE_NOW - 30 * DAY),
        lastVoteMs: String(FIXTURE_NOW - 7 * DAY),
      }),
    ],
  ])("counts no validator for a wallet that %s", async (_, change) => {
    withValidatorAuth(change);
    const read = await readIdentityValidators(await identityOf(north.primary));
    expect(read.validators).toEqual([]);
  });

  it("gives the fixture's validators a vote from the day it loads, so renders pass on any day", () => {
    for (const wallet of [north.validatorWallet, quiet.wallets[0]!]) {
      const auth = gatewayAnswer(`/v1/state/${validatorAuthKey(wallet)}`) as {
        valueFields: { lastVoteMs: string };
      };
      const lastVote = Number(auth.valueFields.lastVoteMs);
      expect(lastVote).toBeLessThanOrEqual(LOADED_AT);
      expect(LOADED_AT - lastVote).toBeLessThan(DAY);
    }
  });

  it("still counts a validator whose last vote is inside the 7 days", async () => {
    withValidatorAuth((fields) => ({
      ...fields,
      authorizedMs: String(FIXTURE_NOW - 30 * DAY),
      lastVoteMs: String(FIXTURE_NOW - 7 * DAY + 60_000),
    }));
    const read = await readIdentityValidators(await identityOf(north.primary));
    expect(read.validators.map((validator) => validator.code)).toEqual([
      "9f3a2c71",
      "c7d2e9a4",
    ]);
  });

  it("checks the lease at the time it is given", async () => {
    const northlight = await identityOf(north.primary);
    const later = Date.parse("2100-01-01T00:00:00Z");
    expect(
      (await readIdentityValidators(northlight, undefined, later)).validators
    ).toEqual([]);
  });

  it("leaves out a key that is dropped or barred", async () => {
    getState.mockImplementation(async (key) => {
      const answer = gatewayAnswer(`/v1/state/${key}`) as {
        valueFields: Record<string, unknown> | null;
      };
      return (
        key.startsWith("0x0c13") && answer.valueFields
          ? { ...answer, valueFields: { ...answer.valueFields, status: 2 } }
          : answer
      ) as never;
    });
    const read = await readIdentityValidators(await identityOf(north.primary));
    expect(read.validators).toEqual([]);
  });

  it.each([10, 11])(
    "restarts all keys after a rotation onto a different root at height %i",
    async (height) => {
      const identity = await identityOf(north.primary);
      const rotated = {
        ...head,
        height,
        headHeight: height,
        root: "0x" + "22".repeat(32),
      };
      let changed = false;
      getHeadState.mockImplementation(async (key) => {
        const data = await getState(key);
        if (key.startsWith("0x0c14")) changed = true;
        if (key.startsWith("0x0c13") && data.valueFields) {
          const fields = data.valueFields;
          return {
            read: rotated,
            data: {
              ...data,
              valueFields: {
                ...fields,
                status: String(fields["pubkey"]).endsWith("9f3a2c71") ? 2 : 1,
              },
            },
          };
        }
        return { read: changed ? rotated : head, data };
      });
      const result = await readIdentityValidators(identity);
      expect(result.validators.map((v) => v.code)).toEqual(["c7d2e9a4"]);
      expect(
        getHeadState.mock.calls.filter(([key]) => key.startsWith("0x0c12"))
      ).toHaveLength(identity.wallets.length * 2);
    }
  );

  it.each([
    { ...head, headHeight: 11 },
    { ...head, at: "finalized" },
    { ...head, network: "0x" + "33".repeat(32) },
    { ...head, root: null },
  ])("rejects a stale or invalid stamp %j", async (read) => {
    getHeadState.mockImplementation(async (key) => ({
      read,
      data: await getState(key),
    }));
    await expect(
      readIdentityValidators(await identityOf(north.primary))
    ).rejects.toThrow();
  });

  it("fails a continuously moving head after one full retry", async () => {
    const identity = await identityOf(north.primary);
    getHeadState.mockImplementation(async (key) => ({
      read: key.startsWith("0x0c12")
        ? head
        : { ...head, height: 11, headHeight: 11 },
      data: await getState(key),
    }));
    await expect(readIdentityValidators(identity)).rejects.toThrow(
      "Validator head changed"
    );
    expect(
      getHeadState.mock.calls.filter(([key]) => key.startsWith("0x0c12"))
    ).toHaveLength(identity.wallets.length * 2);
  });

  it("shares one head across wallets even if no wallet has keys", async () => {
    const identity = await identityOf(north.primary);
    getHeadState.mockImplementation(async (key) => ({
      read:
        key === validatorAuthKey(north.primary)
          ? head
          : { ...head, root: "0x" + "44".repeat(32) },
      data: { key, value: null, valueFields: null },
    }));
    await expect(readIdentityValidators(identity)).rejects.toThrow(
      "Validator head changed"
    );
  });

  it.each(["0x0c14", "0x0c13"])(
    "fails instead of removing a listed validator when %s is unavailable",
    async (family) => {
      getHeadState.mockImplementation(async (key) => ({
        read: head,
        data: key.startsWith(family)
          ? { key, value: null, valueFields: null }
          : await getState(key),
      }));
      await expect(
        readIdentityValidators(await identityOf(north.primary))
      ).rejects.toThrow("Missing");
    }
  );

  it("does not turn a failed head read into a revocation", async () => {
    getHeadState.mockRejectedValueOnce(new Error("Gateway unavailable"));
    await expect(
      readIdentityValidators(await identityOf(north.primary))
    ).rejects.toThrow("Gateway unavailable");
  });

  it("reads a wallet's $fake6529, other assets, pieces and what waits", async () => {
    expect(await readWalletHoldings(north.primary as `0x${string}`)).toEqual({
      wallet: north.primary,
      balance: "12480.5",
      assets: [
        { symbol: "GOLD", amount: "120" },
        { symbol: "POOL", amount: "4.5" },
      ],
      pieces: 8,
      works: 2,
      partial: false,
      waiting: "0",
    });
    const validatorWallet = await readWalletHoldings(
      north.validatorWallet as `0x${string}`
    );
    expect(validatorWallet.balance).toBe("3200");
    expect(validatorWallet.waiting).toBe("25");
  });

  describe("a wallet's holdings past one page", () => {
    /** A made-up holding row: one work, `quantity` pieces of it. */
    const row = (work: number, quantity = "1") => ({
      workId: `0x${work.toString(16).padStart(64, "0")}`,
      quantity,
    });
    /** The gateway's page while it reads on: `more` with a new `next`. */
    const page = (holdings: unknown[], next: string) => ({
      holdings,
      more: true,
      next,
    });
    /**
     * Answers the holdings read with `pages`, keyed by the `after` asked: a
     * page, an error to throw, or null for a page that answers nothing. A
     * page not listed is not found, as the gateway answers it: null where
     * the read takes a 404 as null, else the refusal.
     */
    function holdingsPages(
      pages: Record<
        string,
        { holdings: unknown[]; more: boolean; next: unknown } | Error | null
      >
    ) {
      get.mockImplementation(async (path: string, options) => {
        if (path.startsWith("/v1/holdings/by-wallet/")) {
          const after = (options?.query as { after?: string } | undefined)
            ?.after;
          const answer = pages[after ?? ""];
          if (answer instanceof Error) {
            throw answer;
          }
          if (answer === undefined) {
            if (options?.nullOn404 === true) {
              return null as never;
            }
            throw Object.assign(
              new Error("The gateway refused the request (404)."),
              { status: 404 }
            );
          }
          return answer as never;
        }
        return (gatewayAnswer(path) ?? null) as never;
      });
    }
    const holdingsCalls = () =>
      get.mock.calls
        .filter(([path]) => path.startsWith("/v1/holdings/by-wallet/"))
        .map(([, options]) => options);
    const holdingsAfters = () =>
      holdingsCalls().map((options) => options?.query);
    beforeEach(() => {
      get.mockClear();
    });

    it("follows each page's next and counts every row", async () => {
      // 1,000 works with one piece each, then one more piece of the first
      // work and one of a new work on the second page.
      const first = Array.from({ length: 1000 }, (_, i) => row(i + 1));
      holdingsPages({
        "": { holdings: first, more: true, next: "page-2" },
        "page-2": {
          holdings: [row(1, "2"), row(1001)],
          more: false,
          next: null,
        },
      });

      const read = await readWalletHoldings(north.primary as `0x${string}`);

      expect(read.pieces).toBe(1003);
      expect(read.works).toBe(1001);
      expect(read.partial).toBe(false);
      expect(holdingsAfters()).toEqual([
        { at: "head", limit: 1000, after: undefined },
        { at: "head", limit: 1000, after: "page-2" },
      ]);
      // Only the first page may be missing.
      expect(holdingsCalls().map((options) => options?.nullOn404)).toEqual([
        true,
        false,
      ]);
    });

    it("reads on past pages with no rows that still say there are more", async () => {
      // The gateway ends a page after 10,000 records read, so a page can
      // hold none of this wallet's rows.
      holdingsPages({
        "": page([], "page-2"),
        "page-2": page([], "page-3"),
        "page-3": { holdings: [row(7, "3")], more: false, next: null },
      });

      const read = await readWalletHoldings(north.primary as `0x${string}`);

      expect(read).toMatchObject({ pieces: 3, works: 1, partial: false });
      expect(holdingsAfters()).toHaveLength(3);
    });

    it("counts nothing, in full, for a wallet whose first page isn't found", async () => {
      holdingsPages({});

      const read = await readWalletHoldings(north.primary as `0x${string}`);

      expect(read).toMatchObject({ pieces: 0, works: 0, partial: false });
      expect(holdingsAfters()).toHaveLength(1);
    });

    it.each([
      ["isn't found", undefined, "The gateway refused the request (404)."],
      [
        "fails",
        new Error("The 6529 Network gateway did not answer."),
        "The 6529 Network gateway did not answer.",
      ],
      [
        "answers nothing",
        null,
        "The 6529 Network gave no answer for a later page of this wallet's NFTs.",
      ],
    ])(
      "fails rather than count part of the rows when a later page %s",
      async (_, second, error) => {
        holdingsPages({
          "": page([row(1)], "page-2"),
          ...(second === undefined ? {} : { "page-2": second }),
        });

        await expect(
          readWalletHoldings(north.primary as `0x${string}`)
        ).rejects.toThrow(error);
      }
    );

    it.each([
      ["gives no next page", null],
      ["gives the same next page again", "page-2"],
    ])(
      "fails rather than count part of the rows when it %s",
      async (_, next) => {
        holdingsPages({
          "": { holdings: [row(1)], more: true, next: "page-2" },
          "page-2": { holdings: [row(2)], more: true, next },
        });

        await expect(
          readWalletHoldings(north.primary as `0x${string}`)
        ).rejects.toThrow(
          "The 6529 Network said this wallet holds more NFTs but gave no next page."
        );
      }
    );

    /** 25 pages that each say there are more, with `rows` rows each. */
    const endlessPages = (rows: number) =>
      Object.fromEntries(
        Array.from({ length: 25 }, (_, i) => [
          i === 0 ? "" : String(i),
          page(
            Array.from({ length: rows }, () => row(i + 1)),
            String(i + 1)
          ),
        ])
      );

    it("stops at 20 pages and gives the rows read, marked partial", async () => {
      holdingsPages(endlessPages(1));

      const read = await readWalletHoldings(north.primary as `0x${string}`);

      expect(read).toMatchObject({ pieces: 20, works: 20, partial: true });
      expect(holdingsAfters()).toHaveLength(20);
    });

    it("marks the count partial at the cap though the pages read held no rows", async () => {
      holdingsPages(endlessPages(0));

      const read = await readWalletHoldings(north.primary as `0x${string}`);

      expect(read).toMatchObject({ pieces: 0, works: 0, partial: true });
      expect(holdingsAfters()).toHaveLength(20);
    });
  });

  it("reads a shared wallet's open payment waiting for approval", async () => {
    expect(await readNorthApprovals()).toEqual([
      {
        sharedWallet: north.sharedWallet,
        sharedHandle: null,
        proposalId: PROPOSAL_ID,
        approvedSoFar: 1,
        amount: "250",
        recipient: { kind: "wallet", wallet: PAYEE },
      },
    ]);
    expect(
      await readWaitingApprovals(quiet.wallets[0] as `0x${string}`)
    ).toEqual([]);
  });

  it("reads by-member as the chain answers it: the wallet's facts and its accounts", async () => {
    // The shape chain-api's own by-member tests expect.
    get.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/policy/by-member/")) {
        return {
          wallet: north.primary,
          proven: true,
          boundTo: north.principalId,
          accounts: [
            {
              account: north.sharedWallet,
              kind: "shared",
              handle: null,
              member: true,
              inWaitingChange: false,
              classes: ["money", "policy"],
            },
          ],
        } as never;
      }
      return (gatewayAnswer(path) ?? null) as never;
    });
    const rows = await readNorthApprovals();
    expect(rows.map((row) => row.proposalId)).toEqual([PROPOSAL_ID]);
  });

  it("names the shared wallet by its handle, and reads only shared accounts it is a member of", async () => {
    get.mockImplementation(async (path: string) => {
      const answer = gatewayAnswer(path) as {
        accounts?: Record<string, unknown>[];
      } | null;
      if (path.startsWith("/v1/policy/by-member/") && answer?.accounts) {
        return {
          ...answer,
          accounts: [
            ...answer.accounts.map((row) => ({ ...row, handle: "harborfund" })),
            // An identity it signs for, and a waiting change it is only
            // named in: neither has payments waiting for it.
            {
              account: north.principalId,
              kind: "identity",
              handle: "northlight",
              member: true,
            },
            {
              account: `0x${"3c".repeat(32)}`,
              kind: "shared",
              handle: null,
              member: false,
            },
          ],
        } as never;
      }
      return (answer ?? null) as never;
    });
    const rows = await readNorthApprovals();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.sharedHandle).toBe("harborfund");
    expect(get).not.toHaveBeenCalledWith(
      `/v1/shared/${north.principalId}/proposals`,
      expect.anything()
    );
  });

  it("leaves out a payment that no longer takes approvals", async () => {
    withPayment({
      row: (row) => ({ ...row, takesApprovals: false, closedWhy: "expired" }),
    });
    expect(await readNorthApprovals()).toEqual([]);
  });

  it("leaves out a payment one of your wallets has already approved", async () => {
    withPayment({
      proposal: (proposal) => ({
        ...proposal,
        members: [
          { address: north.primary, approved: false },
          { address: north.validatorWallet, approved: true },
        ],
      }),
    });
    expect(
      await readWaitingApprovals(north.primary as `0x${string}`, undefined, [
        north.primary,
        north.validatorWallet,
      ])
    ).toEqual([]);
    // Another member's approval alone: it still waits for you.
    expect(await readNorthApprovals()).toHaveLength(1);
  });

  it("leaves out a payment whose own read isn't found", async () => {
    withPayment({ proposal: () => null });
    expect(await readNorthApprovals()).toEqual([]);
  });

  it("leaves out a payment that closed after the list was read", async () => {
    withPayment({
      proposal: (proposal) => ({
        ...proposal,
        takesApprovals: false,
        closedWhy: "expired",
      }),
    });
    expect(await readNorthApprovals()).toEqual([]);
  });

  it("takes how many have approved so far from the payment's own read, the read its approvals come from", async () => {
    // Another member approved between the list and the payment's read.
    withPayment({
      proposal: (proposal) => ({ ...proposal, memberApprovals: 2 }),
    });
    expect((await readNorthApprovals())[0]?.approvedSoFar).toBe(2);
    // A payment read without the count: the list row's.
    withPayment({
      row: (row) => ({ ...row, memberApprovals: 0 }),
      proposal: ({ memberApprovals: _count, ...proposal }) => proposal,
    });
    expect((await readNorthApprovals())[0]?.approvedSoFar).toBe(0);
  });

  it("shows the wallet from the payment's to, never its padded recipient word", async () => {
    const [row] = await readNorthApprovals();
    expect(row?.recipient).toEqual({ kind: "wallet", wallet: PAYEE });
    expect(JSON.stringify(row)).not.toContain("0x000000000000000000000000");
  });

  it("names an identity as the recipient when the payment goes to an account", async () => {
    const account = `0x${"7a".repeat(32)}`;
    withAction((action) => ({
      ...action,
      recipientKind: 1,
      recipient: account,
      to: { kind: "account", account },
    }));
    const [row] = await readNorthApprovals();
    expect(row?.recipient).toEqual({ kind: "identity" });
    expect(row?.amount).toBe("250");
  });

  it("leaves the amount out for an asset other than $fake6529", async () => {
    withAction((action) => ({ ...action, assetId: `0x${"ab".repeat(32)}` }));
    const [row] = await readNorthApprovals();
    expect(row?.amount).toBeNull();
    expect(row?.recipient).toEqual({ kind: "wallet", wallet: PAYEE });
  });

  it("keeps the payment without amount and recipient when its action isn't usable", async () => {
    withAction((action) => ({ ...action, to: { kind: "other" } }));
    expect((await readNorthApprovals())[0]?.recipient).toBeNull();
    withAction(() => undefined);
    expect(await readNorthApprovals()).toEqual([
      {
        sharedWallet: north.sharedWallet,
        sharedHandle: null,
        proposalId: PROPOSAL_ID,
        approvedSoFar: 1,
        amount: null,
        recipient: null,
      },
    ]);
  });

  it.each([
    [
      "at least 2 of 3",
      [
        {
          class: "money",
          tree: {
            op: "atLeast",
            k: 2,
            of: [0, 1, 2].map((m) => ({ op: "member", member: m })),
          },
        },
        {
          class: "policy",
          tree: {
            op: "atLeast",
            k: 2,
            of: [0, 1, 2].map((m) => ({ op: "member", member: m })),
          },
        },
      ],
      { kind: "atLeast", k: 2, n: 3 },
    ],
    [
      "all of 2",
      [
        {
          class: "money",
          tree: {
            op: "all",
            of: [0, 1].map((m) => ({ op: "member", member: m })),
          },
        },
      ],
      { kind: "all", n: 2 },
    ],
    [
      "money and policy that differ",
      [
        {
          class: "money",
          tree: {
            op: "any",
            of: [0, 1].map((m) => ({ op: "member", member: m })),
          },
        },
        {
          class: "policy",
          tree: {
            op: "all",
            of: [0, 1].map((m) => ({ op: "member", member: m })),
          },
        },
      ],
      { kind: "other" },
    ],
    [
      "money and policy each one wallet, but not the same one",
      [
        { class: "money", tree: { op: "member", member: 0 } },
        { class: "policy", tree: { op: "member", member: 1 } },
      ],
      { kind: "other" },
    ],
    [
      "money and policy 2 of 3, of different wallets",
      [
        {
          class: "money",
          tree: {
            op: "atLeast",
            k: 2,
            of: [0, 1, 2].map((m) => ({ op: "member", member: m })),
          },
        },
        {
          class: "policy",
          tree: {
            op: "atLeast",
            k: 2,
            of: [0, 1, 3].map((m) => ({ op: "member", member: m })),
          },
        },
      ],
      { kind: "other" },
    ],
    [
      "money and policy the same wallets, named in another order",
      [
        {
          class: "money",
          tree: {
            op: "all",
            of: [0, 1].map((m) => ({ op: "member", member: m })),
          },
        },
        {
          class: "policy",
          tree: {
            op: "all",
            of: [1, 0].map((m) => ({ op: "member", member: m })),
          },
        },
      ],
      { kind: "all", n: 2 },
    ],
    [
      "a rule with a waiting time",
      [
        {
          class: "money",
          tree: {
            op: "all",
            of: [
              { op: "member", member: 0 },
              { op: "delay", hours: 48 },
            ],
          },
        },
      ],
      { kind: "other" },
    ],
    ["no rule for money or policy", [], { kind: "other" }],
  ])(
    "words the signing rule from the policy's rules: %s",
    async (_, rules, signing) => {
      get.mockImplementation(async (path: string) => {
        const answer = gatewayAnswer(path) as { policy?: object } | null;
        if (path === `/v1/policy/${north.principalId}` && answer?.policy) {
          return { ...answer, policy: { ...answer.policy, rules } } as never;
        }
        return (answer ?? null) as never;
      });
      const read = await readIdentityControl(
        north.principalId as `0x${string}`
      );
      expect(read.rules?.signing).toEqual(signing);
    }
  );

  it("reads control: signing rules, recovery, devices and Auto-approve", async () => {
    const read = await readIdentityControl(north.principalId as `0x${string}`);
    expect(read.rules).toEqual({
      signing: { kind: "any", n: 2 },
      recovery: true,
    });
    expect(read.devices).toBe(2);
    expect(read.autoApprove).toBe(1);
    expect(read.control?.seniors).toBe(2);
    expect(read.joinsAlone).toEqual([
      north.primary.toLowerCase(),
      north.validatorWallet.toLowerCase(),
    ]);
    const none = await readIdentityControl(quiet.principalId as `0x${string}`);
    expect(none.rules).toBeNull();
    expect(none.devices).toBe(0);
    expect(none.joinsAlone).toEqual([]);
    expect(read.policyMembers).toEqual([
      { address: north.primary.toLowerCase(), bound: true },
      { address: north.validatorWallet.toLowerCase(), bound: true },
    ]);
    expect(read.waitingNames).toEqual([]);
    expect(none.policyMembers).toEqual([]);
    expect(read.rulesInForce).toBe(true);
    expect(none.rulesInForce).toBe(false);
  });

  it("keeps the signing rules when only the devices read fails, and says the devices are unread", async () => {
    get.mockImplementation(async (path: string) => {
      if (path === `/v1/identities/${north.principalId}/keys`) {
        throw new Error("down");
      }
      return (gatewayAnswer(path) ?? null) as never;
    });
    const read = await readIdentityControl(north.principalId as `0x${string}`);
    expect(read.devices).toBeNull();
    expect(read.autoApprove).toBeNull();
    expect(read.rulesInForce).toBe(true);
    expect(read.rules?.signing).toEqual({ kind: "any", n: 2 });
    expect(read.control?.seniors).toBe(2);
  });

  // The chain answers the policy route with a 404 only for an id with no
  // identity: unread, never "no rules".
  it("fails when the policy route finds no identity, rather than reading no rules", async () => {
    get.mockImplementation(async (path: string) => {
      if (path === `/v1/policy/${north.principalId}`) {
        return null as never;
      }
      return (gatewayAnswer(path) ?? null) as never;
    });
    await expect(
      readIdentityControl(north.principalId as `0x${string}`)
    ).rejects.toThrow("The policy read found no identity.");
  });

  it("fails as a whole when the policy read fails", async () => {
    get.mockImplementation(async (path: string) => {
      if (path === `/v1/policy/${north.principalId}`) {
        throw new Error("down");
      }
      return (gatewayAnswer(path) ?? null) as never;
    });
    await expect(
      readIdentityControl(north.principalId as `0x${string}`)
    ).rejects.toThrow("down");
  });

  it("reads the members a waiting change to the policy names", async () => {
    const waiting = `0x${"d4".repeat(20)}`;
    get.mockImplementation(async (path: string) => {
      const answer = gatewayAnswer(path) as { policy?: object } | null;
      if (path === `/v1/policy/${north.principalId}` && answer?.policy) {
        return {
          ...answer,
          pending: {
            kind: "weakening",
            appliesAtMs: "1797600000000",
            policy: {
              ...answer.policy,
              members: [{ index: 0, address: waiting, bound: true }],
            },
          },
        } as never;
      }
      return (answer ?? null) as never;
    });
    const read = await readIdentityControl(north.principalId as `0x${string}`);
    expect(read.waitingNames).toEqual([waiting]);
  });

  // Made-up members: one bound, one not, one named only by the money rule.
  const MEMBER_A = `0x${"a1".repeat(20)}`;
  const MEMBER_B = `0x${"b2".repeat(20)}`;
  const MEMBER_C = `0x${"c3".repeat(20)}`;
  it.each([
    ["the bound members the policy rule names alone", true, [MEMBER_A]],
    ["none while the policy rule doesn't sign directly", false, []],
  ])(
    "reads which wallets approve a new wallet alone: %s",
    async (_, direct, joinsAlone) => {
      get.mockImplementation(async (path: string) => {
        const answer = gatewayAnswer(path) as { policy?: object } | null;
        if (path === `/v1/policy/${north.principalId}` && answer?.policy) {
          return {
            ...answer,
            policy: {
              ...answer.policy,
              members: [
                { index: 0, address: MEMBER_A, bound: true },
                { index: 1, address: MEMBER_B, bound: false },
                { index: 2, address: MEMBER_C, bound: true },
              ],
              rules: [
                { class: "money", tree: null, direct: true, alone: [2] },
                { class: "policy", tree: null, direct, alone: [0, 1] },
              ],
            },
          } as never;
        }
        return (answer ?? null) as never;
      });
      const read = await readIdentityControl(
        north.principalId as `0x${string}`
      );
      expect(read.joinsAlone).toEqual(joinsAlone);
    }
  );

  it("counts what the identity made", async () => {
    expect(await readMade(north.principalId as `0x${string}`)).toEqual({
      works: 1,
      collections: 1,
    });
    expect(await readMade(quiet.principalId as `0x${string}`)).toEqual({
      works: 0,
      collections: 0,
    });
  });

  it("reads every value at the head", async () => {
    get.mockClear();
    await readWalletHoldings(north.primary as `0x${string}`);
    for (const [, options] of get.mock.calls) {
      expect(options?.query).toMatchObject({ at: "head" });
    }
  });
});

describe("unitsToDecimal", () => {
  it("places the decimals and trims zeros", () => {
    expect(unitsToDecimal("12480500000000000000000", 18)).toBe("12480.5");
    expect(unitsToDecimal("1", 18)).toBe("0.000000000000000001");
    expect(unitsToDecimal("45", 1)).toBe("4.5");
    expect(unitsToDecimal("007", 0)).toBe("7");
    expect(unitsToDecimal("-1", 18)).toBe("0");
    expect(unitsToDecimal(undefined, 18)).toBe("0");
  });
});
