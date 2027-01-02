/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import type {
  Cover,
  HeldFacts,
  WalletRulesFacts,
} from "@/lib/chain-transactions/reads";
import {
  addressFacts,
  checkAmount,
  checkRecipient,
  checksumOk,
  earlierWaits,
  fullAddress,
  handleOf,
  holdOf,
  mostToSend,
  noteSaysBalance,
  parseAmount,
  plainAmount,
  sendingWallets,
  signWhy,
  transferAsk,
  walletCheck,
  walletRulesLine,
  type FeeQuote,
} from "@/lib/chain-transactions/send";

/**
 * Send's checks (the validator app's send.js sendModel and held.js holdOf),
 * each with the refusal it shows: items 1 to 8 of the parity list.
 */

const UNIT = 10n ** 18n;
const FROM = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
// EIP-55: the mixed-case form of 0x52908400098527886e0f7030069857d2e4169ee7.
const CHECKSUMMED = "0x52908400098527886E0F7030069857D2E4169EE7";
const date = (ms: number) => `day ${ms}`;

const identity = (wallets: string[], source?: string): ChainIdentity =>
  ({
    principalId: `0x${"52".repeat(32)}`,
    kind: "identity",
    status: "active",
    handle: "northlight",
    anchor: wallets[0],
    primary: wallets[0],
    wallets,
    profile: null,
    ...(source === undefined ? {} : { primarySource: source }),
  }) as unknown as ChainIdentity;

const held = (over: Partial<HeldFacts> = {}): HeldFacts => ({
  address: OTHER as Hex,
  usedChain: false,
  holdsNow: true,
  waitingForYou: [],
  yourWaitingSends: [],
  counts: { asSender: 0, asRecipient: 0, limit: 64, recipientLimit: 64 },
  complete: true,
  minPending: UNIT,
  expiryMs: 30 * 86_400_000,
  claimMax: 16,
  ...over,
});

describe("1 and 6: the amount", () => {
  it.each([
    ["", "transactions.send.amount.enter"],
    ["abc", "transactions.send.amount.digits"],
    ["1.2.3", "transactions.send.amount.digits"],
    ["1,00", "transactions.send.amount.digits"],
    ["0.1234567890123456789", "transactions.send.amount.places"],
    ["0", "transactions.send.amount.zero"],
    ["0.000", "transactions.send.amount.zero"],
  ])("refuses %j", (typed, problem) => {
    expect(parseAmount(typed)).toEqual({ problem });
  });

  it.each([
    ["1", UNIT],
    ["1,000.5", 1000n * UNIT + UNIT / 2n],
    [".5", UNIT / 2n],
    ["0.000000000000000001", 1n],
  ])("reads %j", (typed, units) => {
    expect(parseAmount(typed)).toEqual({ units });
  });

  const quote: FeeQuote = {
    about: UNIT / 100n,
    most: UNIT / 10n,
    maxWork: 60_000n,
    cover: null,
  };

  it("refuses an amount that, with the fee at its most, is more than the wallet holds", () => {
    const result = checkAmount({ typed: "10", balance: 10n * UNIT, quote });
    expect(result.units).toBeNull();
    expect(result.note).toEqual({
      tone: "bad",
      key: "transactions.send.amount.over",
      values: { holds: "10", needs: "10.1" },
    });
  });

  it("takes an amount that fits with the fee at its most", () => {
    expect(
      checkAmount({ typed: "9.9", balance: 10n * UNIT, quote }).units
    ).toBe(99n * (UNIT / 10n));
  });

  it("waits for the balance and the fee before weighing", () => {
    expect(checkAmount({ typed: "1", balance: null, quote })).toEqual({
      units: UNIT,
      note: null,
      wait: true,
    });
  });

  it("needs no fee room where a sponsorship pays even a failure", () => {
    const cover = { paysFailures: true } as Cover;
    expect(
      checkAmount({
        typed: "10",
        balance: 10n * UNIT,
        quote: { ...quote, cover },
      }).units
    ).toBe(10n * UNIT);
    expect(mostToSend(10n * UNIT, { ...quote, cover })).toBe(10n * UNIT);
  });

  it("keeps fee room where the sponsorship doesn't pay a failure", () => {
    const cover = { paysFailures: false } as Cover;
    expect(
      checkAmount({
        typed: "10",
        balance: 10n * UNIT,
        quote: { ...quote, cover },
      }).note?.key
    ).toBe("transactions.send.amount.overIfFails");
  });

  it("gives the most to send as the balance less the fee at its most", () => {
    expect(mostToSend(10n * UNIT, quote)).toBe(10n * UNIT - UNIT / 10n);
    expect(mostToSend(UNIT / 20n, quote)).toBe(0n);
    expect(mostToSend(null, quote)).toBeNull();
  });

  it("writes amounts in full in sentences", () => {
    expect(plainAmount(1234n * UNIT + 5n)).toBe("1,234.000000000000000005");
    expect(plainAmount(UNIT)).toBe("1");
  });

  it("says under a grey Sign what is still to fill in (signWhy)", () => {
    const why = (to: string, amount: string, networkKnown = true) =>
      signWhy({ to, amount, networkKnown })?.key ?? null;
    expect(why("", "")).toBe("transactions.send.why.both");
    expect(why("  ", "1")).toBe("transactions.send.why.to");
    expect(why("@quietharbor", "")).toBe("transactions.send.why.amount");
    expect(why("@quietharbor", "1", false)).toBe(
      "transactions.send.why.network"
    );
    // Both filled in: the line beside what holds Sign says why.
    expect(why("@quietharbor", "1")).toBeNull();
  });

  it("offers the wallets holding $fake6529, and counts the ones it leaves out", () => {
    const a = FROM as Hex;
    const b = OTHER as Hex;
    const c = "0x3333333333333333333333333333333333333333" as Hex;
    const balances = new Map<Hex, bigint>([
      [a, UNIT],
      [b, 0n],
    ]);
    expect(sendingWallets([a, b, c], balances)).toEqual({
      holding: [a],
      left: 2,
    });
    expect(sendingWallets([a], balances)).toEqual({ holding: [a], left: 0 });
  });

  it('says what the wallet holds once: an over-balance note takes the place of the "In this wallet" line', () => {
    const over = (cover: Cover | null) =>
      checkAmount({
        typed: "10",
        balance: 10n * UNIT,
        quote: { ...quote, cover },
      }).note;
    expect(noteSaysBalance(over(null))).toBe(true);
    expect(noteSaysBalance(over({ paysFailures: false } as Cover))).toBe(true);
    expect(
      noteSaysBalance(
        checkAmount({
          typed: "11",
          balance: 10n * UNIT,
          quote: { ...quote, cover: { paysFailures: true } as Cover },
        }).note
      )
    ).toBe(true);
    // Under the balance, or not yet a number: the line stays.
    expect(
      noteSaysBalance(
        checkAmount({ typed: "1", balance: 10n * UNIT, quote }).note
      )
    ).toBe(false);
    expect(
      noteSaysBalance(
        checkAmount({ typed: "abc", balance: 10n * UNIT, quote }).note
      )
    ).toBe(false);
  });
});

describe("2: to a handle", () => {
  it("reads a handle with or without its @", () => {
    expect(handleOf("@NorthLight")).toBe("northlight");
    expect(handleOf("  @T-North_L1  ")).toBe("t-north_l1");
    expect(handleOf("t-1234567890123")).toBe("t-1234567890123");
    expect(handleOf("T-1234567")).toBeNull();
    expect(handleOf("T-12345678901234")).toBeNull();
    expect(handleOf("T-North-Light")).toBeNull();
    expect(handleOf("ab")).toBeNull();
    expect(handleOf("way_too_long_handle")).toBeNull();
  });

  it("keeps the T- owner separate from the ordinary handle", () => {
    const ordinary = identity([OTHER]);
    const testOwner: ChainIdentity = {
      ...identity([CHECKSUMMED]),
      principalId: `0x${"53".repeat(32)}`,
      handle: "t-northlight",
    };
    const standard = checkRecipient("@NorthLight", FROM, { handle: ordinary });
    const prefixed = checkRecipient("@T-NorthLight", FROM, {
      handle: testOwner,
    });
    expect(standard).toMatchObject({
      ok: true,
      to: OTHER,
      via: { handle: "northlight", identity: ordinary },
    });
    expect(prefixed).toMatchObject({
      ok: true,
      to: CHECKSUMMED.toLowerCase(),
      via: { handle: "t-northlight", identity: testOwner },
      note: { values: { handle: "T-northlight" } },
    });
    for (const result of [
      checkRecipient("T-northlight", FROM, { handle: ordinary }),
      checkRecipient("northlight", FROM, { handle: testOwner }),
      checkRecipient("T-northlight", FROM, {
        handle: { ...testOwner, handle: null },
      }),
    ]) {
      expect(result).toMatchObject({
        ok: false,
        via: null,
        note: { key: "transactions.send.to.handleUnanswered" },
      });
    }
  });

  it("is checking while the node hasn't answered", () => {
    expect(checkRecipient("northlight", FROM, {}).note?.key).toBe(
      "transactions.send.to.checking"
    );
  });

  it("says no identity has an unknown handle", () => {
    const r = checkRecipient("@ghost", FROM, { handle: null });
    expect(r.ok).toBe(false);
    expect(r.note).toEqual({
      tone: "bad",
      key: "transactions.send.to.noHandle",
      values: { handle: "ghost" },
    });
  });

  it("has its own sentence when the node didn't say", () => {
    expect(checkRecipient("ghost", FROM, { handle: "unknown" }).note?.key).toBe(
      "transactions.send.to.handleUnanswered"
    );
  });

  it("goes to the identity's primary wallet, saying why when it has several", () => {
    const one = checkRecipient("northlight", FROM, {
      handle: identity([OTHER]),
    });
    expect(one.ok).toBe(true);
    expect(one.to).toBe(OTHER);
    expect(one.note?.key).toBe("transactions.send.to.handleOne");
    const anchor = checkRecipient("northlight", FROM, {
      handle: identity([OTHER, FROM], "anchor"),
    });
    expect(anchor.note).toEqual({
      tone: "ok",
      key: "transactions.send.to.handleAnchor",
      values: { address: OTHER, handle: "northlight", count: 2 },
    });
    const delegated = checkRecipient("northlight", FROM, {
      handle: identity([OTHER, FROM], "delegation"),
    });
    expect(delegated.note?.key).toBe("transactions.send.to.handleDelegation");
  });

  it("refuses a handle whose primary wallet is the sender", () => {
    expect(
      checkRecipient("northlight", FROM, { handle: identity([FROM]) }).note?.key
    ).toBe("transactions.send.to.self");
  });
});

describe("3: to an address", () => {
  it.each([
    ["0x123", "transactions.send.to.recipientFormat"],
    ["0x" + "g".repeat(40), "transactions.send.to.recipientFormat"],
    ["a b", "transactions.send.to.recipientFormat"],
    [
      "0x52908400098527886E0F7030069857D2E4169Ee7",
      "transactions.send.to.checksum",
    ],
    ["0x" + "0".repeat(40), "transactions.send.to.zero"],
    [FROM.toUpperCase().replace("0X", "0x"), "transactions.send.to.self"],
  ])("refuses %s", (typed, key) => {
    const r = checkRecipient(typed, FROM, {});
    expect(r.ok).toBe(false);
    expect(r.note?.key).toBe(key);
  });

  it.each([
    ["identity", "transactions.send.to.intoIdentity"],
    ["shared", "transactions.send.to.intoShared"],
    [null, "transactions.send.to.intoAccount"],
  ] as const)("never sends to a 64-digit account (%s)", (kind, key) => {
    const r = checkRecipient(`0x${"52".repeat(32)}`, FROM, {
      accountKind: kind,
    });
    expect(r.ok).toBe(false);
    expect(r.note?.key).toBe(key);
  });

  it("takes a checksummed address and shows the lowercase form the chain keeps", () => {
    expect(checksumOk(CHECKSUMMED)).toBe(true);
    const r = checkRecipient(CHECKSUMMED, FROM, {});
    expect(r.ok).toBe(true);
    expect(r.to).toBe(CHECKSUMMED.toLowerCase());
    expect(r.lowerForm).toBe(CHECKSUMMED.toLowerCase());
  });

  it("takes an all-lowercase address with no lowercase line", () => {
    const r = checkRecipient(OTHER, FROM, {});
    expect(r.ok).toBe(true);
    expect(r.lowerForm).toBeNull();
  });
});

describe("4: what the address is", () => {
  it("asks about every address outside the identity's own wallets, in full", () => {
    expect(addressFacts(OTHER, [FROM], held({ usedChain: true }))).toEqual({
      note: null,
      confirm: true,
    });
    expect(fullAddress(OTHER)).toBe(
      "0x 2222 2222 2222 2222 2222 2222 2222 2222 2222 2222"
    );
  });

  it("gives the contract-wallet sentence to an address that never signed", () => {
    expect(addressFacts(OTHER, [FROM], held()).note?.key).toBe(
      "transactions.send.to.neverSigned"
    );
  });

  it("doesn't ask about the identity's own other wallet", () => {
    expect(addressFacts(OTHER, [FROM, OTHER], held())).toEqual({
      note: { tone: "ok", key: "transactions.send.to.ownWallet" },
      confirm: false,
    });
  });
});

describe("5: held transfers", () => {
  const base = {
    amount: 5n * UNIT,
    claimRuns: true,
    to: OTHER,
    now: 1_000,
    date,
  };

  it("holds Sign while either read is asked", () => {
    expect(holdOf({ ...base, toHeld: undefined, fromHeld: held() }).block).toBe(
      true
    );
    expect(holdOf({ ...base, toHeld: held(), fromHeld: undefined }).state).toBe(
      "asking"
    );
  });

  it("holds Sign where the chain runs claims and the gateway has no held read (404)", () => {
    const hold = holdOf({ ...base, toHeld: null, fromHeld: null });
    expect(hold.state).toBe("unknown");
    expect(hold.block).toBe(true);
    expect(hold.note?.key).toBe("transactions.send.hold.unknownTo");
  });

  it("is off where the chain runs no claims and has no held read, or holds nothing", () => {
    expect(
      holdOf({ ...base, claimRuns: false, toHeld: null, fromHeld: null }).state
    ).toBe("off");
    expect(
      holdOf({ ...base, toHeld: held({ holdsNow: false }), fromHeld: held() })
        .state
    ).toBe("off");
  });

  it("arrives at once at an address that used the chain", () => {
    const h = holdOf({
      ...base,
      toHeld: held({ usedChain: true }),
      fromHeld: held(),
    });
    expect(h).toMatchObject({ state: "at_once", block: false });
  });

  it("arrives at once under the read's minPendingAmount", () => {
    const h = holdOf({
      ...base,
      amount: UNIT - 1n,
      toHeld: held(),
      fromHeld: held(),
    });
    expect(h.state).toBe("small");
    expect(h.note?.values).toEqual({ least: "1" });
  });

  it("waits, with the date from the read's expiry, at a new address", () => {
    const h = holdOf({
      ...base,
      toHeld: held({ expiryMs: 2_000 }),
      fromHeld: held(),
    });
    expect(h).toMatchObject({ state: "waits", block: false, until: 3_000 });
    expect(h.note?.values).toEqual({ amount: "5", date: "day 3000" });
  });

  it("refuses at the recipient's limit from the read", () => {
    const h = holdOf({
      ...base,
      toHeld: held({
        counts: { asSender: 0, asRecipient: 7, limit: 64, recipientLimit: 7 },
      }),
      fromHeld: held(),
    });
    expect(h).toMatchObject({ state: "full", block: true });
    expect(h.note?.values).toEqual({ address: "0x222222…222222", limit: 7 });
  });

  it("refuses at the sender's limit from the read", () => {
    const h = holdOf({
      ...base,
      toHeld: held(),
      fromHeld: held({
        counts: { asSender: 64, asRecipient: 0, limit: 64, recipientLimit: 64 },
      }),
    });
    expect(h).toMatchObject({ state: "full", block: true });
    expect(h.note?.key).toBe("transactions.send.hold.fullFrom");
  });

  it("holds Sign when a read didn't answer", () => {
    expect(holdOf({ ...base, toHeld: "unknown", fromHeld: held() }).block).toBe(
      true
    );
    expect(holdOf({ ...base, toHeld: held(), fromHeld: "unknown" }).block).toBe(
      true
    );
    expect(
      holdOf({ ...base, toHeld: held({ expiryMs: null }), fromHeld: held() })
        .block
    ).toBe(true);
  });
});

describe("8: the wallet's rules, on the chain's own path (wallet_rules.rs judge)", () => {
  // The wallet's key alone meets EVERYDAY, not MONEY: the two-signer
  // policy, with a daily limit.
  const rules = (over: Partial<WalletRulesFacts> = {}): WalletRulesFacts => ({
    locked: false,
    moneyAlone: false,
    everydayAlone: true,
    dailyLeft: 3n * UNIT,
    waiting: false,
    members: [FROM, OTHER],
    ...over,
  });
  const line = (over: Partial<WalletRulesFacts>, amount = UNIT) =>
    walletRulesLine({ rules: rules(over), identityKind: "identity", amount });

  it("has nothing to say for a wallet without rules", () => {
    expect(
      walletRulesLine({ rules: null, identityKind: "identity", amount: UNIT })
    ).toBeNull();
  });

  it("lets a key that alone meets MONEY pay any amount, locked or not, with no daily limit", () => {
    expect(line({ moneyAlone: true }, 1_000n * UNIT)).toBeNull();
    expect(line({ moneyAlone: true, locked: true, dailyLeft: 0n })).toBeNull();
  });

  it("sends a wallet whose key alone meets neither rule to its other signers", () => {
    expect(line({ everydayAlone: false })?.key).toBe(
      "transactions.send.rules.cosign"
    );
  });

  it("refuses EVERYDAY's payment while the wallet is locked", () => {
    expect(line({ locked: true })?.key).toBe("transactions.send.rules.locked");
  });

  it("points above what is left of the daily limit to the validator app", () => {
    expect(line({}, 4n * UNIT)).toEqual({
      tone: "bad",
      key: "transactions.send.rules.daily",
      values: { left: "3" },
    });
    expect(line({}, 3n * UNIT)).toBeNull();
  });

  it("holds Sign when the read gave no daily figure", () => {
    expect(line({ dailyLeft: null })?.key).toBe(
      "transactions.send.rules.unread"
    );
  });

  it("says where a shared wallet sends", () => {
    expect(
      walletRulesLine({ rules: null, identityKind: "shared", amount: UNIT })
        ?.key
    ).toBe("transactions.send.rules.shared");
  });

  it("holds Sign when the rules couldn't be read", () => {
    expect(
      walletRulesLine({
        rules: "unknown",
        identityKind: "identity",
        amount: UNIT,
      })?.key
    ).toBe("transactions.send.rules.unread");
  });
});

describe("the transfer asked for", () => {
  it("is from the wallet itself to an address, as the validator app asks it", () => {
    const asset = `0x${"ab".repeat(32)}` as Hex;
    expect(
      transferAsk({
        from: FROM,
        to: OTHER,
        amount: UNIT,
        currencyAsset: asset,
        cover: null,
      })
    ).toEqual({
      opType: "BALANCE_TRANSFER",
      opVersion: 1,
      principal: null,
      keyType: 1,
      signer: FROM,
      nonceLane: 0,
      body: {
        assetId: asset,
        amount: UNIT.toString(),
        recipientKind: 2,
        recipient: `0x${"00".repeat(12)}${OTHER.slice(2)}`,
        memo: null,
      },
    });
  });

  it("names the allowance in fee mode 1 when a sponsorship pays", () => {
    const cover = { allowanceId: `0x${"5a".repeat(32)}` } as Cover;
    const ask = transferAsk({
      from: FROM,
      to: OTHER,
      amount: UNIT,
      currencyAsset: `0x${"ab".repeat(32)}`,
      cover,
    });
    expect(ask.feeMode).toBe(1);
    expect(ask.sponsorRef).toBe(cover.allowanceId);
  });
});

describe("the check card before the draft is back", () => {
  it("names the amount raw and plain, and the recipient's end, with no fee limit yet", () => {
    expect(
      walletCheck({ amount: 12n * UNIT + 5n, to: OTHER, cover: null })
    ).toEqual({
      amountRaw: "12000000000000000005",
      amount: "12.000000000000000005",
      recipientEnd: "22222222",
      sponsor: null,
      maxFeeRaw: null,
      maxFee: null,
    });
  });

  it("names the sponsor and the end of the allowance a sponsored prompt shows", () => {
    const cover = {
      allowanceId: `0x${"5a".repeat(30)}7E41`,
      sponsor: "0x2D6A9F3B8E1C7D5A4F0E9B2C6D8A1F3E5B7C9D04",
    } as unknown as Cover;
    expect(walletCheck({ amount: UNIT, to: OTHER, cover }).sponsor).toEqual({
      address: "0x2d6a9f3b8e1c7d5a4f0e9b2c6d8a1f3e5b7c9d04",
      refEnd: "7e41",
    });
  });
});

describe("9: a transaction this browser sent from the wallet that no block holds yet", () => {
  it("holds Sign while one waits, since the next would take the same number", () => {
    expect(earlierWaits(["final", "waiting"])).toEqual({
      tone: "bad",
      key: "transactions.send.earlier.waiting",
    });
  });

  it("says it is checking while a state is read", () => {
    expect(earlierWaits(["final", undefined])?.key).toBe(
      "transactions.send.earlier.checking"
    );
  });

  it("has nothing to say once each is in a block, settled or gone", () => {
    expect(earlierWaits([])).toBeNull();
    expect(
      earlierWaits(["in_block", "final", "failed", "dropped", "expired"])
    ).toBeNull();
  });
});
