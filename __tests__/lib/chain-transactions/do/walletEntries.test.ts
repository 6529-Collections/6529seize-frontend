/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { WHO } from "@/__tests__/lib/chain-transactions/fixtures/walletVectors";
import VECTORS from "@/__tests__/lib/chain-transactions/fixtures/walletPolicyVectors.json";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { decodeCe, hexBytes } from "@/lib/chain/codec/ce";
import { ZERO32 } from "@/lib/chain/codec/envelope";
import type { PolicyNode, PolicySet2Body } from "@/lib/chain/codec/walletOps";
import {
  CANCEL_KIND,
  LOCK_ACTION,
  POLICY_SET_2,
} from "@/lib/chain/codec/walletOps";
import { WALLET_ENTRIES } from "@/lib/chain-transactions/do/entries/wallet";
import type {
  DoBody,
  DoContext,
  DoEntry,
  DoFound,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { refusalKey } from "@/lib/chain-transactions/records";
import {
  type GrantRead,
  type IdentityKeysRead,
  readGrantOffer,
  readIdentityKeys,
} from "@/lib/chain-transactions/wallet/grants";
import { shortAddress } from "@/lib/chain-transactions/wallet/members";
import { SOLO_STOP_LANE } from "@/lib/chain-transactions/wallet/policyChange";
import {
  policyReadOf,
  wordAddress,
} from "@/lib/chain-transactions/wallet/policyCheck";
import {
  type ProposalRead,
  type ProposalRow,
  readNamedByIdentity,
  readWalletFacts,
} from "@/lib/chain-transactions/wallet/shared";
import {
  readWalletRulesOf,
  type WalletPending,
  type WalletRulesRead,
} from "@/lib/chain-transactions/wallet/walletRules";

jest.mock("@/lib/chain-transactions/wallet/shared", () => ({
  ...jest.requireActual("@/lib/chain-transactions/wallet/shared"),
  readWalletFacts: jest.fn(),
  readNamedByIdentity: jest.fn(),
}));
jest.mock("@/lib/chain-transactions/wallet/walletRules", () => ({
  ...jest.requireActual("@/lib/chain-transactions/wallet/walletRules"),
  readWalletRulesOf: jest.fn(),
}));
jest.mock("@/lib/chain-transactions/wallet/grants", () => ({
  ...jest.requireActual("@/lib/chain-transactions/wallet/grants"),
  readGrantOffer: jest.fn(),
  readIdentityKeys: jest.fn(),
}));

/**
 * The wallet group's /transactions/do screens (entries/wallet.ts), as
 * each reads a wallet's rules, a shared wallet's proposals or an
 * identity's permissions, and says before any draft what the chain would
 * refuse; against the validator's vectors for the default rules (P an
 * everyday wallet, B a recovery wallet, R a recovery contact) and the
 * two-signer rules of P and B, with P named to stop a recovery alone.
 */

const T = 1_800_000_000_000;
const DAY = 86_400_000;

const word = (address: string): Hex =>
  `0x${"00".repeat(12)}${address.slice(2)}`;
const time = (ms: number) => ({ kind: "time", ms }) as const;

const policyOf = (bytes: string): PolicySet2Body =>
  decodeCe(POLICY_SET_2.body, hexBytes(bytes));

const DEFAULT = policyOf(VECTORS.policy.default);
const TWO = policyOf(VECTORS.policy.twoSigners);

/** The wallet's rules as GET /v1/wallets/{wallet} serves them. */
function rulesOf(
  policy: PolicySet2Body,
  more: {
    readonly pending?: { kind: WalletPending["kind"]; appliesAtMs: number };
    readonly lastSoloStopMs?: number;
    readonly lock?: WalletRulesRead["lock"];
    readonly cooldown?: WalletRulesRead["cooldown"];
  } = {}
): WalletRulesRead {
  const read = policyReadOf(policy);
  return {
    wallet: WHO.P,
    timeMs: T,
    balance: 0n,
    policy: read,
    lock: more.lock ?? null,
    cooldown: more.cooldown ?? [],
    pending:
      more.pending === undefined ? null : { ...more.pending, policy: read },
    lastSoloStopMs: more.lastSoloStopMs ?? 0,
    soloStopAgainAtMs: null,
  };
}

function entry(slug: string): DoEntry {
  const found = WALLET_ENTRIES.find((e) => e.slug === slug);
  if (found === undefined) {
    throw new Error(`no entry ${slug}`);
  }
  return found;
}

const ctx = (
  wallet: string | null,
  params: Readonly<Record<string, string>> = {}
): DoContext => ({
  wallet: wallet as Hex | null,
  identity: null,
  params,
  signal: new AbortController().signal,
});

const guard = (
  slug: string,
  body: DoBody,
  reads: unknown,
  found: DoFound = {}
): DoSay | null => entry(slug).guard?.(body, reads, ctx(WHO.P), found) ?? null;

const notes = (
  slug: string,
  body: DoBody,
  reads: unknown,
  found: DoFound = {}
): readonly DoSay[] =>
  entry(slug).notes?.(body, reads, ctx(WHO.P), found) ?? [];

/** What a fixed field is set to before the draft. */
function fixed(slug: string, name: string, body: DoBody, reads: unknown) {
  const field = entry(slug).fields?.[name];
  if (field?.kind !== "fixed") {
    throw new Error(`${slug}: ${name} isn't fixed`);
  }
  return field.value(body, reads, ctx(WHO.P));
}

/** A pick field's items, and its lines about the list. */
function pick(slug: string, name: string, reads: unknown) {
  const field = entry(slug).fields?.[name];
  if (field?.kind !== "pick") {
    throw new Error(`${slug}: ${name} isn't a pick`);
  }
  return {
    items: field.items(reads, ctx(WHO.P)),
    notes: field.notes?.(reads, ctx(WHO.P)) ?? [],
  };
}

beforeAll(() => {
  jest.useFakeTimers({ now: T });
});

afterAll(() => {
  jest.useRealTimers();
});

describe("the screens of a wallet's own rules", () => {
  const unread = { rules: "unknown", wallet: WHO.P, policyDelayMs: null };

  it.each([
    "lock-wallet",
    "set-signing-rules",
    "cancel-waiting-change",
    "start-recovery",
  ])("%s says the rules didn't read, so it can't check", (slug) => {
    expect(guard(slug, { action: LOCK_ACTION.LOCK, kind: 1 }, unread)).toEqual({
      words: "transactions.do.member.unread",
    });
  });

  it("lets one member lock at once, and refuses a wallet that isn't one", () => {
    const reads = {
      rules: rulesOf(DEFAULT),
      wallet: WHO.P,
      policyDelayMs: DAY,
    };
    const lock = { action: LOCK_ACTION.LOCK };
    expect(guard("lock-wallet", lock, reads)).toBeNull();
    expect(guard("lock-wallet", lock, { ...reads, wallet: WHO.X })).toEqual({
      words: "transactions.records.refused.KEY_NOT_BOUND",
    });
    expect(guard("lock-wallet", lock, { ...reads, rules: null })).toEqual({
      words: "transactions.do.lock.noRules",
    });
  });

  it("starts on confirming a lock one member holds, and says who locked it and until when", () => {
    const lock = {
      locker: WHO.P,
      confirmed: false,
      sinceMs: T - DAY,
      lapseAtMs: T + 6 * DAY,
    };
    const rules = rulesOf(DEFAULT, { lock });
    const reads = { rules, wallet: WHO.P, policyDelayMs: DAY };
    expect(entry("lock-wallet").prefill?.(reads, ctx(WHO.P))).toEqual({
      action: LOCK_ACTION.LOCK,
    });
    // Only a confirmed lock starts on unlocking.
    const confirmed = {
      ...reads,
      rules: rulesOf(DEFAULT, {
        lock: { ...lock, confirmed: true, lapseAtMs: null },
      }),
    };
    expect(entry("lock-wallet").prefill?.(confirmed, ctx(WHO.P))).toEqual({
      action: LOCK_ACTION.UNLOCK,
    });
    expect(notes("lock-wallet", {}, reads)).toEqual([
      {
        words: "transactions.do.lock.state.one",
        values: {
          member: shortAddress(WHO.P),
          since: time(T - DAY),
          lapse: time(T + 6 * DAY),
        },
      },
    ]);
  });

  it("says who waits to lock alone again, soonest first", () => {
    const lock = {
      locker: WHO.R,
      confirmed: false,
      sinceMs: T - DAY,
      lapseAtMs: T + 6 * DAY,
    };
    const rules = rulesOf(DEFAULT, {
      lock,
      cooldown: [
        { member: WHO.P, untilMs: T + 5 * DAY },
        { member: WHO.B, untilMs: T + 2 * DAY },
        // A wait already over isn't said.
        { member: WHO.X, untilMs: T },
      ],
    });
    expect(
      notes("lock-wallet", {}, { rules, wallet: WHO.P, policyDelayMs: DAY })
    ).toEqual([
      {
        words: "transactions.do.lock.state.one",
        values: {
          member: shortAddress(WHO.R),
          since: time(T - DAY),
          lapse: time(T + 6 * DAY),
        },
      },
      {
        words: "transactions.do.lock.waits",
        values: { member: shortAddress(WHO.B), time: time(T + 2 * DAY) },
      },
      {
        words: "transactions.do.lock.waits",
        values: { member: shortAddress(WHO.P), time: time(T + 5 * DAY) },
      },
    ]);
  });

  it("says a waiting recovery holds a lock past its end, and a confirmed lock stays", () => {
    const lock = {
      locker: WHO.R,
      confirmed: false,
      sinceMs: T - 8 * DAY,
      lapseAtMs: T - DAY,
    };
    const lines = (rules: WalletRulesRead | null) =>
      notes("lock-wallet", {}, { rules, wallet: WHO.P, policyDelayMs: DAY });
    const recovery = { kind: "recovery" as const, appliesAtMs: T + DAY };
    expect(lines(rulesOf(DEFAULT, { lock, pending: recovery }))).toEqual([
      {
        words: "transactions.do.lock.state.held",
        values: { member: shortAddress(WHO.R), since: time(T - 8 * DAY) },
      },
    ]);
    // With no recovery waiting it has ended, and its locker waits 7 days
    // from its end.
    expect(lines(rulesOf(DEFAULT, { lock }))).toEqual([
      { words: "transactions.do.lock.state.none" },
      {
        words: "transactions.do.lock.waits",
        values: { member: shortAddress(WHO.R), time: time(T + 6 * DAY) },
      },
    ]);
    const firm = { ...lock, confirmed: true, lapseAtMs: null };
    expect(lines(rulesOf(DEFAULT, { lock: firm }))).toEqual([
      {
        words: "transactions.do.lock.state.confirmed",
        values: { since: time(T - 8 * DAY) },
      },
    ]);
    expect(lines(rulesOf(DEFAULT))).toEqual([
      { words: "transactions.do.lock.state.none" },
    ]);
    expect(lines(null)).toEqual([]);
  });

  it("says when a change of rules applies, and what it does to one that waits", () => {
    const own = (rules: WalletRulesRead, wallet: string = WHO.P) => ({
      rules,
      wallet,
      policyDelayMs: 2 * DAY,
      ruleVersion: 17,
    });
    const withLimit = (
      by: (limit: bigint) => bigint,
      r: ReturnType<typeof own>
    ) => {
      const now = entry("set-signing-rules").prefill?.(r, ctx(WHO.P)) ?? {};
      const body = { ...now, dailyLimit: by(now["dailyLimit"] as bigint) };
      return notes("set-signing-rules", body, r);
    };
    const lower = (limit: bigint) => limit / 2n;
    const higher = (limit: bigint) => limit * 2n;
    const weakening = rulesOf(DEFAULT, {
      pending: { kind: "weakening", appliesAtMs: T + DAY },
    });
    const waits = {
      words: "transactions.do.rules.waits",
      values: { time: time(T + 2 * DAY) },
    };
    expect(withLimit(lower, own(rulesOf(DEFAULT)))).toEqual([
      { words: "transactions.do.rules.atOnce" },
    ]);
    expect(withLimit(lower, own(weakening))).toEqual([
      { words: "transactions.do.rules.atOnce" },
      { words: "transactions.do.rules.drops" },
    ]);
    expect(withLimit(higher, own(rulesOf(DEFAULT)))).toEqual([waits]);
    expect(withLimit(higher, own(weakening))).toEqual([
      waits,
      { words: "transactions.do.rules.replaces" },
    ]);
    // A recovery contact's change waits, though it only makes the rules
    // stricter.
    expect(withLimit(lower, own(rulesOf(DEFAULT), WHO.R))).toEqual([
      { ...waits, words: "transactions.do.rules.waits.helper" },
    ]);
  });

  it("says when a recovery applies, by who starts it, and what it takes the place of", () => {
    const lines = (rules: WalletRulesRead, wallet: string) =>
      notes("start-recovery", {}, { rules, wallet, policyDelayMs: 2 * DAY });
    const normal = {
      words: "transactions.do.recovery.normal",
      values: { time: time(T + 7 * DAY) },
    };
    expect(lines(rulesOf(DEFAULT), WHO.B)).toEqual([normal]);
    // A recovery contact alone waits twice the rules' days.
    expect(lines(rulesOf(DEFAULT), WHO.R)).toEqual([
      {
        words: "transactions.do.recovery.helpers",
        values: { time: time(T + 14 * DAY) },
      },
    ]);
    for (const kind of ["recovery", "weakening"] as const) {
      const rules = rulesOf(DEFAULT, {
        pending: { kind, appliesAtMs: T + DAY },
      });
      expect(lines(rules, WHO.B)).toEqual([
        normal,
        { words: `transactions.do.recovery.replaces.${kind}` },
      ]);
    }
    // P isn't named in the recovery rule: the screen refuses it, by name,
    // and says no wait.
    expect(lines(rulesOf(DEFAULT), WHO.P)).toEqual([]);
    const reads = {
      rules: rulesOf(DEFAULT),
      wallet: WHO.P,
      policyDelayMs: DAY,
    };
    const body = entry("start-recovery").prefill?.(reads, ctx(WHO.P)) ?? {};
    expect(guard("start-recovery", body, reads)).toEqual({
      words: "transactions.do.recovery.notNamed",
      values: { member: shortAddress(WHO.P) },
    });
    expect(
      guard("start-recovery", body, { ...reads, wallet: WHO.B })
    ).toBeNull();
  });

  it("starts a wallet with no rules on rules it signs alone, in force at once", () => {
    const none = { rules: null, wallet: WHO.P, policyDelayMs: DAY };
    const first = entry("set-signing-rules").prefill?.(none, ctx(WHO.P)) ?? {};
    expect(first).toEqual({
      version: 2,
      members: [{ kind: 1, id: word(WHO.P) }],
      nodes: [
        { class: 1, op: 1, inputs: [], arg: "0x00" },
        { class: 2, op: 1, inputs: [], arg: "0x00" },
      ],
      dailyLimit: 0n,
      recoveryDelayDays: 7,
      soloStop: 255,
    });
    expect(guard("set-signing-rules", first, none)).toBeNull();
    expect(notes("set-signing-rules", first, none)).toEqual([
      { words: "transactions.do.rules.first" },
    ]);
  });

  it("keeps the wallet as member 1 of its first rules, which sign its payments", () => {
    const none = { rules: null, wallet: WHO.P, policyDelayMs: DAY };
    const first = entry("set-signing-rules").prefill?.(none, ctx(WHO.P)) ?? {};
    const keep = { words: "transactions.do.rules.firstKeep" };
    const withFirst = (member: unknown, ...more: unknown[]) => ({
      ...first,
      members: [member, ...more],
    });
    // Replaced, or made a recovery contact, it would sign itself out.
    expect(
      guard("set-signing-rules", withFirst({ kind: 1, id: word(WHO.B) }), none)
    ).toEqual(keep);
    expect(
      guard("set-signing-rules", withFirst({ kind: 3, id: word(WHO.P) }), none)
    ).toEqual(keep);
    expect(
      guard(
        "set-signing-rules",
        withFirst({ kind: 1, id: word(WHO.B) }, { kind: 1, id: word(WHO.P) }),
        none
      )
    ).toEqual(keep);
    // Its id in capitals is the same wallet.
    expect(
      guard(
        "set-signing-rules",
        withFirst({
          kind: 1,
          id: word(WHO.P).toUpperCase().replace("0X", "0x"),
        }),
        none
      )
    ).toBeNull();
  });

  it("names the wallet alone in its first rules, which a member added after it wouldn't sign", () => {
    const none = { rules: null, wallet: WHO.P, policyDelayMs: DAY };
    const first = entry("set-signing-rules").prefill?.(none, ctx(WHO.P)) ?? {};
    const members = first["members"] as readonly unknown[];
    expect(members).toHaveLength(1);
    const alone = { words: "transactions.do.rules.firstMembers" };
    // Its own words: transactions.do.rules.firstAlone is the signers' line
    // that the wallet signs its first rules alone.
    expect(EN_US_MESSAGES["transactions.do.rules.firstMembers"]).toContain(
      "can't add members"
    );
    expect(EN_US_MESSAGES["transactions.do.rules.firstAlone"]).toBe(
      "A wallet sets its first signing rules alone, so no other member signs."
    );
    // Kept as member 1, with B added after it as a wallet or a recovery
    // contact: the first rules name member 1 alone, so B would sign nothing.
    for (const kind of [1, 3]) {
      const added = {
        ...first,
        members: [...members, { kind, id: word(WHO.B) }],
      };
      expect(guard("set-signing-rules", added, none)).toEqual(alone);
    }
    // The wallet alone, as the screen starts, is no refusal.
    expect(guard("set-signing-rules", first, none)).toBeNull();
  });

  it.each(["set-signing-rules", "start-recovery"])(
    "%s keeps the rules' members in their places",
    (slug) => {
      const reads = {
        rules: rulesOf(DEFAULT),
        wallet: WHO.P,
        policyDelayMs: DAY,
      };
      const now = entry(slug).prefill?.(reads, ctx(WHO.P)) ?? {};
      const members = now["members"] as readonly unknown[];
      expect(members.length).toBeGreaterThan(1);
      expect(guard(slug, { ...now, members: members.slice(1) }, reads)).toEqual(
        {
          words: "transactions.do.rules.sameCount",
          values: { count: members.length },
        }
      );
    }
  );

  it.each(["set-signing-rules", "start-recovery"])(
    "%s keeps a one-member wallet's one member, in words for one",
    (slug) => {
      // A wallet whose first rules are in force: P alone.
      const ONE: PolicySet2Body = {
        version: 2,
        members: [{ kind: 1, id: word(WHO.P) }],
        nodes: [
          { class: 1, op: 1, inputs: [], arg: "0x00" },
          { class: 2, op: 1, inputs: [], arg: "0x00" },
        ],
        dailyLimit: 0n,
        recoveryDelayDays: 7,
        soloStop: 255,
      };
      const reads = { rules: rulesOf(ONE), wallet: WHO.P, policyDelayMs: DAY };
      const now = entry(slug).prefill?.(reads, ctx(WHO.P)) ?? {};
      const members = now["members"] as readonly unknown[];
      expect(members).toHaveLength(1);
      const added = [...members, { kind: 1, id: word(WHO.B) }];
      expect(guard(slug, { ...now, members: added }, reads)).toEqual({
        words: "transactions.do.rules.sameCount.one",
      });
      expect(EN_US_MESSAGES["transactions.do.rules.sameCount.one"]).toContain(
        "its one member"
      );
    }
  );

  describe("from rule version 17, a change of who can cancel", () => {
    // Rules that treat P and B alike, so swapping them only strengthens;
    // but the rule that cancels a change now names B first, and from rule
    // version 17 that waits for a wallet with an EVERYDAY rule. Either
    // member meets POLICY alone, so P signs the change alone.
    const ALL = 2;
    const ANY = 3;
    const both = (ruleClass: number, op: number): PolicyNode[] => [
      { class: ruleClass, op: 1, inputs: [], arg: "0x00" },
      { class: ruleClass, op: 1, inputs: [], arg: "0x01" },
      { class: ruleClass, op, inputs: [0, 1], arg: "0x" },
    ];
    const ALIKE: PolicySet2Body = {
      ...TWO,
      soloStop: 255,
      nodes: [
        ...both(1, ALL),
        ...both(2, ANY),
        ...both(3, ANY),
        ...both(4, ANY),
        ...both(5, ALL),
      ],
    };
    const reads = (ruleVersion: number | null) => ({
      rules: rulesOf(ALIKE),
      wallet: WHO.P,
      policyDelayMs: DAY,
      ruleVersion,
    });
    const swapped = (r: ReturnType<typeof reads>): DoBody => {
      const now = entry("set-signing-rules").prefill?.(r, ctx(WHO.P)) ?? {};
      const [p, b] = now["members"] as readonly unknown[];
      return { ...now, members: [b, p] };
    };
    const timingLines = (ruleVersion: number | null) => {
      const r = reads(ruleVersion);
      return notes("set-signing-rules", swapped(r), r).map((l) => l.words);
    };

    it("says it applies at once at rule version 16, and waits at 17", () => {
      expect(timingLines(16)).toEqual(["transactions.do.rules.atOnce"]);
      expect(timingLines(17)).toEqual(["transactions.do.rules.waits.stop"]);
      // A rule version that didn't read is taken as the later rules.
      expect(timingLines(null)).toEqual(["transactions.do.rules.waits.stop"]);
    });

    it("is refused while a recovery waits only from rule version 17", () => {
      const waiting = (ruleVersion: number) => ({
        ...reads(ruleVersion),
        rules: rulesOf(ALIKE, {
          pending: { kind: "recovery", appliesAtMs: T + 30 * DAY },
        }),
      });
      const body = swapped(reads(17));
      expect(guard("set-signing-rules", body, waiting(16))).toBeNull();
      expect(guard("set-signing-rules", body, waiting(17))).toEqual({
        words: "transactions.records.POLICY_SET.refused.RECOVERY_PENDING",
      });
    });

    it("reads the rule version with how long a change waits", async () => {
      const own = jest.mocked(readWalletRulesOf).mockResolvedValue(null);
      const ops = jest.spyOn(chainGateway, "getOps").mockResolvedValue({
        ruleVersion: 17,
        policyDelayMs: `${DAY}`,
      } as never);
      const read = () => entry("set-signing-rules").reads?.(ctx(WHO.P));
      try {
        await expect(read()).resolves.toEqual({
          rules: null,
          wallet: WHO.P,
          policyDelayMs: DAY,
          ruleVersion: 17,
        });
        ops.mockRejectedValue(new Error("offline"));
        await expect(read()).resolves.toMatchObject({
          policyDelayMs: null,
          ruleVersion: null,
        });
      } finally {
        own.mockReset();
        ops.mockRestore();
      }
    });
  });

  it.each(["set-signing-rules", "start-recovery"])(
    "%s changes nothing while how long a change waits is unread",
    async (slug) => {
      const reads = { rules: rulesOf(TWO), wallet: WHO.P, policyDelayMs: DAY };
      const body = entry(slug).prefill?.(reads, ctx(WHO.P)) ?? {};
      const blind = { ...reads, policyDelayMs: null };
      const delayUnread = { words: "transactions.do.rules.delayUnread" };
      expect(guard(slug, body, blind)).toEqual(delayUnread);
      expect(notes(slug, body, blind)).toEqual([]);
      await expect(
        entry(slug).check?.(body, blind, ctx(WHO.P), {})
      ).resolves.toEqual(delayUnread);
      // With the wait read, the same change is said and checked.
      expect(guard(slug, body, reads)).not.toEqual(delayUnread);
      // First rules apply at once, so they don't wait on the read.
      const none = { rules: null, wallet: WHO.P, policyDelayMs: null };
      const first = entry(slug).prefill?.(none, ctx(WHO.P)) ?? {};
      expect(guard(slug, first, none)).not.toEqual(delayUnread);
    }
  );

  it.each(["set-signing-rules", "start-recovery"])(
    "%s changes nothing when the rules name a member the page can't show",
    async (slug) => {
      // An id that holds no address: the page can't name that member.
      const odd: PolicySet2Body = {
        ...TWO,
        members: [
          ...TWO.members.slice(0, 1),
          { kind: 2, id: `0x${"11".repeat(32)}` },
        ],
      };
      const reads = { rules: rulesOf(odd), wallet: WHO.P, policyDelayMs: DAY };
      // No start from first rules: a wallet that has rules keeps them.
      expect(entry(slug).prefill?.(reads, ctx(WHO.P))).toEqual({});
      const none = { rules: null, wallet: WHO.P, policyDelayMs: DAY };
      const first = entry(slug).prefill?.(none, ctx(WHO.P)) ?? {};
      const unshown = { words: "transactions.do.rules.unshown" };
      expect(guard(slug, first, reads)).toEqual(unshown);
      expect(guard(slug, {}, reads)).toEqual(unshown);
      expect(notes(slug, first, reads)).toEqual([]);
      await expect(
        entry(slug).check?.(first, reads, ctx(WHO.P), {})
      ).resolves.toEqual(unshown);
    }
  );

  it.each(["set-signing-rules", "start-recovery"])(
    "%s asks for a new pick when the member picked to stop a recovery alone is replaced",
    (slug) => {
      const reads = { rules: rulesOf(TWO), wallet: WHO.P, policyDelayMs: DAY };
      const now = entry(slug).prefill?.(reads, ctx(WHO.P)) ?? {};
      expect(now["soloStop"]).toBe(0);
      const members = now["members"] as readonly Record<string, unknown>[];
      const at = (place: number, wallet: string) =>
        members.map((m, i) => (i === place ? { ...m, id: word(wallet) } : m));
      // P, picked at place 1, is replaced by X: the pick would name X.
      expect(guard(slug, { ...now, members: at(0, WHO.X) }, reads)).toEqual({
        words: "transactions.do.rules.soloStopMoved",
        values: { number: 1 },
      });
      // Another member replaced, or no one picked: the pick stands.
      for (const body of [
        { ...now, members: at(1, WHO.X) },
        { ...now, members: at(0, WHO.X), soloStop: 255 },
      ]) {
        expect(guard(slug, body, reads)?.words).not.toBe(
          "transactions.do.rules.soloStopMoved"
        );
      }
    }
  );

  describe("at review, what the chain reads of the members", () => {
    const facts = jest.mocked(readWalletFacts);
    const named = jest.mocked(readNamedByIdentity);
    const IDENTITY = `0x${"11".repeat(32)}`;
    const check = (slug: string, body: DoBody, reads: unknown) =>
      entry(slug).check?.(body, reads, ctx(WHO.P), {});
    /** Each wallet's facts: proven unless listed, in no identity. */
    const factsOf =
      (unproven: readonly string[] = [], identity: string | null = null) =>
      async (wallet: string) => ({
        wallet: wallet.toLowerCase(),
        proven: !unproven.includes(wallet.toLowerCase()),
        identity,
      });

    beforeEach(() => {
      facts.mockReset();
      named.mockReset();
    });

    it.each([
      ["set-signing-rules", "POLICY_SET"],
      ["start-recovery", "RECOVERY_START"],
    ])(
      "%s reads only a new member, and refuses one that has never signed",
      async (slug, op) => {
        const reads = {
          rules: rulesOf(TWO),
          wallet: WHO.P,
          policyDelayMs: DAY,
        };
        const now = entry(slug).prefill?.(reads, ctx(WHO.P)) ?? {};
        const members = now["members"] as readonly Record<string, unknown>[];
        const body = {
          ...now,
          members: [members[0], { ...members[1], id: word(WHO.X) }],
        };
        facts.mockImplementation(factsOf());
        await expect(check(slug, body, reads)).resolves.toBeNull();
        expect(facts.mock.calls.map(([w]) => w)).toEqual([WHO.X]);
        facts.mockImplementation(factsOf([WHO.X]));
        await expect(check(slug, body, reads)).resolves.toEqual({
          words: `transactions.records.${op}.refused.MEMBER_UNPROVEN`,
        });
        facts.mockResolvedValue("unknown");
        await expect(check(slug, body, reads)).resolves.toEqual({
          words: "transactions.do.rules.unreadMembers",
        });
      }
    );

    it("refuses a new recovery contact, which has to sign as well", async () => {
      const reads = { rules: rulesOf(TWO), wallet: WHO.P, policyDelayMs: DAY };
      const now = entry("set-signing-rules").prefill?.(reads, ctx(WHO.P)) ?? {};
      const members = now["members"] as readonly Record<string, unknown>[];
      type Member = Readonly<Record<string, unknown>>;
      // B kept as a wallet but made a recovery contact counts as new too.
      const cases: readonly (readonly [Member, string])[] = [
        [{ kind: 3, id: word(WHO.X) }, WHO.X],
        [{ ...members[1], kind: 3 }, WHO.B],
      ];
      for (const [member, who] of cases) {
        expect(wordAddress(String(member["id"]))).toBe(who);
        facts.mockImplementation(factsOf());
        await expect(
          check(
            "set-signing-rules",
            { ...now, members: [members[0], member] },
            reads
          )
        ).resolves.toEqual({
          words: "transactions.do.rules.newHelper",
          values: { member: shortAddress(who) },
        });
      }
    });

    it("refuses a wallet's first rules while its identity's rules name it", async () => {
      const none = { rules: null, wallet: WHO.P, policyDelayMs: DAY };
      const first =
        entry("set-signing-rules").prefill?.(none, ctx(WHO.P)) ?? {};
      facts.mockImplementation(factsOf());
      await expect(check("set-signing-rules", first, none)).resolves.toBeNull();
      expect(named).not.toHaveBeenCalled();
      facts.mockImplementation(factsOf([], IDENTITY));
      named.mockResolvedValue(false);
      await expect(check("set-signing-rules", first, none)).resolves.toBeNull();
      expect(named).toHaveBeenCalledWith(IDENTITY, WHO.P, expect.anything());
      named.mockResolvedValue(true);
      await expect(check("set-signing-rules", first, none)).resolves.toEqual({
        words: "transactions.records.POLICY_SET.refused.POLICY_ON_MEMBER",
      });
      named.mockResolvedValue("unknown");
      await expect(check("set-signing-rules", first, none)).resolves.toEqual({
        words: "transactions.do.rules.unreadMembers",
      });
      facts.mockResolvedValue("unknown");
      await expect(check("set-signing-rules", first, none)).resolves.toEqual({
        words: "transactions.do.rules.unreadMembers",
      });
    });
  });

  it("stops a recovery by the member named for it on that member's own nonce lane", () => {
    const reads = {
      rules: rulesOf(TWO, {
        pending: { kind: "recovery", appliesAtMs: T + 7 * DAY },
      }),
      wallet: WHO.P,
      policyDelayMs: DAY,
    };
    const nonce = entry("cancel-waiting-change").lane;
    const nonceOf = (r: object) =>
      typeof nonce === "function" ? nonce({ kind: 2 }, r) : nonce;
    expect(nonceOf(reads)).toBe(SOLO_STOP_LANE);
    expect(nonceOf({ ...reads, wallet: WHO.B })).toBe(8);
    expect(entry("cancel-waiting-change").prefill?.(reads, ctx(WHO.P))).toEqual(
      { kind: CANCEL_KIND.RECOVERY, proposalId: ZERO32 }
    );
    expect(notes("cancel-waiting-change", {}, reads)).toEqual([
      {
        words: "transactions.do.stop.recovery",
        values: { time: time(T + 7 * DAY) },
      },
      {
        words: "transactions.do.stop.solo",
        values: { member: shortAddress(WHO.P) },
      },
    ]);
    expect(
      guard("cancel-waiting-change", { kind: CANCEL_KIND.RECOVERY }, reads)
    ).toBeNull();
  });

  it("says when the member named for it can stop a recovery alone again", () => {
    const reads = {
      rules: rulesOf(TWO, {
        pending: { kind: "recovery", appliesAtMs: T + 7 * DAY },
        lastSoloStopMs: T - DAY,
      }),
      wallet: WHO.P,
      policyDelayMs: DAY,
    };
    expect(
      guard("cancel-waiting-change", { kind: CANCEL_KIND.RECOVERY }, reads)
    ).toEqual({
      words: "transactions.do.stop.soloWait",
      values: { member: shortAddress(WHO.P), time: time(T + 29 * DAY) },
    });
    expect(notes("cancel-waiting-change", {}, reads)).toEqual([
      {
        words: "transactions.do.stop.recovery",
        values: { time: time(T + 7 * DAY) },
      },
      {
        words: "transactions.do.stop.soloAgain",
        values: { member: shortAddress(WHO.P), time: time(T + 29 * DAY) },
      },
    ]);
  });

  it("says each stop the chain would refuse, and what waits or that nothing does", () => {
    // The default rules' stop rule is B, or P and R together.
    const reads = (rules: WalletRulesRead | null, wallet: string = WHO.B) => ({
      rules,
      wallet,
      policyDelayMs: DAY,
    });
    const stop = (kind: number, r: ReturnType<typeof reads>) =>
      guard("cancel-waiting-change", { kind }, r);
    const recovery = rulesOf(DEFAULT, {
      pending: { kind: "recovery", appliesAtMs: T + 7 * DAY },
    });
    const notFound = {
      words: "transactions.records.POLICY_CANCEL.refused.NOT_FOUND",
    };
    expect(stop(CANCEL_KIND.RECOVERY, reads(recovery))).toBeNull();
    expect(stop(CANCEL_KIND.CONTROL, reads(recovery))).toEqual({
      words: "transactions.do.stop.kind",
    });
    // B meets the default rules' stop rule alone, but no looser change
    // waits; and a wallet with no rules has nothing waiting.
    expect(stop(CANCEL_KIND.WEAKENING, reads(recovery))).toEqual(notFound);
    expect(stop(CANCEL_KIND.WEAKENING, reads(null))).toEqual(notFound);
    expect(stop(CANCEL_KIND.RECOVERY, reads(recovery, WHO.X))).toEqual({
      words: "transactions.records.refused.KEY_NOT_BOUND",
    });
    // P alone doesn't meet the stop rule, and isn't named to stop alone.
    expect(stop(CANCEL_KIND.RECOVERY, reads(recovery, WHO.P))).toEqual({
      words: "transactions.records.refused.SIGNER_THRESHOLD",
    });
    const weakening = rulesOf(DEFAULT, {
      pending: { kind: "weakening", appliesAtMs: T + 2 * DAY },
    });
    expect(notes("cancel-waiting-change", {}, reads(weakening))).toEqual([
      {
        words: "transactions.do.stop.weakening",
        values: { time: time(T + 2 * DAY) },
      },
    ]);
    expect(notes("cancel-waiting-change", {}, reads(rulesOf(DEFAULT)))).toEqual(
      [{ words: "transactions.do.stop.none" }]
    );
  });

  it.each([
    "lock-wallet",
    "set-signing-rules",
    "cancel-waiting-change",
    "start-recovery",
  ])("%s reads the time once for its checks and once for its lines", (slug) => {
    // Each answer judges a lock's end and a recovery's wait at one time,
    // so it reads the clock once.
    const reads = {
      rules: rulesOf(DEFAULT, {
        lock: {
          locker: WHO.B,
          confirmed: false,
          sinceMs: T - DAY,
          lapseAtMs: T + 1,
        },
        pending: { kind: "recovery", appliesAtMs: T + 7 * DAY },
      }),
      wallet: WHO.B,
      policyDelayMs: DAY,
      ruleVersion: 17,
    };
    const body = entry(slug).prefill?.(reads, ctx(WHO.B)) ?? {};
    const now = jest.spyOn(Date, "now");
    try {
      guard(slug, body, reads);
      expect(now).toHaveBeenCalledTimes(1);
      now.mockClear();
      notes(slug, body, reads);
      expect(now).toHaveBeenCalledTimes(1);
    } finally {
      now.mockRestore();
    }
  });
});

describe("the screen that makes a shared wallet", () => {
  const facts = jest.mocked(readWalletFacts);
  const creator = {
    wallet: WHO.P,
    proven: true,
    identity: `0x${"11".repeat(32)}`,
  };
  const members = (...who: readonly string[]) => ({
    members: who.map((w) => ({ kind: 1, id: word(w) })),
  });

  it("gives every member a say in its payments and its rules", () => {
    expect(
      fixed("create-shared-wallet", "nodes", members(WHO.P), { creator })
    ).toEqual([
      { class: 1, op: 1, inputs: [], arg: "0x00" },
      { class: 2, op: 1, inputs: [], arg: "0x00" },
    ]);
    expect(
      fixed("create-shared-wallet", "nodes", members(WHO.P, WHO.B), {
        creator,
      })
    ).toEqual([
      { class: 1, op: 1, inputs: [], arg: "0x00" },
      { class: 1, op: 1, inputs: [], arg: "0x01" },
      { class: 1, op: 2, inputs: [0, 1], arg: "0x" },
      { class: 2, op: 1, inputs: [], arg: "0x00" },
      { class: 2, op: 1, inputs: [], arg: "0x01" },
      { class: 2, op: 2, inputs: [0, 1], arg: "0x" },
    ]);
  });

  it("refuses a member twice, and a wallet in no identity", () => {
    const shared = members(WHO.P, WHO.B);
    expect(guard("create-shared-wallet", shared, { creator })).toBeNull();
    expect(
      guard("create-shared-wallet", members(WHO.P, WHO.P), { creator })
    ).toEqual({
      words: "transactions.do.shared.refused.members",
      values: { count: 16 },
    });
    expect(
      guard("create-shared-wallet", shared, {
        creator: { ...creator, identity: null },
      })
    ).toEqual({ words: "transactions.do.shared.noIdentity" });
  });

  it("names a member that has never signed, at review", async () => {
    const shared = members(WHO.P, WHO.B);
    const check = entry("create-shared-wallet").check;
    facts.mockImplementation(async (wallet) => ({
      wallet: wallet.toLowerCase(),
      proven: wallet.toLowerCase() !== WHO.B,
      identity: null,
    }));
    await expect(check?.(shared, { creator }, ctx(WHO.P), {})).resolves.toEqual(
      {
        words: "transactions.do.shared.unproven",
        values: { member: shortAddress(WHO.B) },
      }
    );
    facts.mockResolvedValue("unknown");
    await expect(check?.(shared, { creator }, ctx(WHO.P), {})).resolves.toEqual(
      { words: "transactions.do.shared.unread" }
    );
  });
});

describe("the screen that carries out a proposal", () => {
  const row: ProposalRow = {
    proposalId: `0x${"ab".repeat(32)}`,
    schemaVersion: 2,
    account: `0x${"cd".repeat(32)}`,
    closed: null,
    pair: { opType: 0x0105, opVersion: 1, kind: "changeRules" },
    creator: WHO.P,
    createdMs: T - DAY,
    expiresMs: T + DAY,
    queuedMs: 0,
    memberApprovals: 2,
    actionHash: null,
    payment: null,
  };
  const ended = {
    ...row,
    proposalId: `0x${"ef".repeat(32)}`,
    closed: "cancelled" as const,
  };
  const currency: Hex = `0x${"0c".repeat(32)}`;
  const reads = {
    account: row.account,
    proposals: [row, ended],
    currencyAsset: currency,
  };
  const found = (execute: ProposalRead["execute"]): DoFound => ({
    proposalId: { ...row, members: [], execute, action: null },
  });

  it("offers the shared wallet's proposals, a closed one as closed", () => {
    const { items } = pick("carry-out-proposal", "proposalId", reads);
    expect(items.map((i) => [i.key, i.unavailable?.words ?? null])).toEqual([
      [row.proposalId, null],
      [ended.proposalId, "transactions.do.approve.pick.closed.cancelled"],
    ]);
    expect(
      pick("carry-out-proposal", "proposalId", {
        account: null,
        proposals: null,
        currencyAsset: currency,
      }).notes
    ).toEqual([{ words: "transactions.do.execute.noShared" }]);
  });

  it("says what each proposal does, who made it, and since or until when", () => {
    const pay: ProposalRow = {
      ...row,
      proposalId: `0x${"12".repeat(32)}`,
      pair: { opType: 0x0901, opVersion: 1, kind: "payment" },
      creator: null,
      queuedMs: T - DAY,
      memberApprovals: 1,
      payment: { assetId: currency, amount: 5n * 10n ** 18n, to: WHO.B },
    };
    const other: ProposalRow = {
      ...pay,
      proposalId: `0x${"34".repeat(32)}`,
      queuedMs: 0,
      memberApprovals: 0,
      payment: { assetId: `0x${"0d".repeat(32)}`, amount: 1n, to: WHO.B },
    };
    const { items } = pick("carry-out-proposal", "proposalId", {
      ...reads,
      proposals: [row, pay, other],
    });
    expect(items.map((i) => [i.say, i.lines])).toEqual([
      [
        { words: "transactions.do.approve.pick.kind.changeRules" },
        [
          {
            words: "transactions.do.approve.pick.by",
            values: { wallet: shortAddress(WHO.P) },
          },
          {
            words: "transactions.do.approve.pick.approvals",
            values: { count: 2 },
          },
          {
            words: "transactions.do.approve.pick.ends",
            values: { time: time(T + DAY) },
          },
        ],
      ],
      [
        {
          words: "transactions.do.approve.pick.pay.amountTo",
          values: {
            amount: { kind: "amount", units: 5n * 10n ** 18n },
            to: shortAddress(WHO.B),
          },
        },
        [
          { words: "transactions.do.approve.pick.approvals.one" },
          {
            words: "transactions.do.approve.pick.waiting",
            values: { time: time(T - DAY) },
          },
        ],
      ],
      [
        {
          words: "transactions.do.approve.pick.pay.assetTo",
          values: { to: shortAddress(WHO.B) },
        },
        [
          { words: "transactions.do.approve.pick.approvals.none" },
          {
            words: "transactions.do.approve.pick.ends",
            values: { time: time(T + DAY) },
          },
        ],
      ],
    ]);
  });

  it("names the action of the proposal picked", () => {
    const body = { proposalId: row.proposalId };
    expect(fixed("carry-out-proposal", "opType", body, reads)).toBe(0x0105);
    expect(fixed("carry-out-proposal", "opVersion", body, reads)).toBe(1);
  });

  it("refuses one whose rules aren't met, and says what carrying one out does", () => {
    const body = { proposalId: row.proposalId };
    expect(guard("carry-out-proposal", body, reads, found("notYet"))).toEqual({
      words: "transactions.do.execute.notYet",
    });
    expect(
      guard("carry-out-proposal", body, reads, found("carriesOut"))
    ).toBeNull();
    expect(
      notes("carry-out-proposal", body, reads, found("carriesOut"))
    ).toEqual([{ words: "transactions.do.execute.carriesOut" }]);
    expect(
      guard("carry-out-proposal", body, reads, { proposalId: "unknown" })
    ).toEqual({ words: "transactions.do.execute.unread" });
  });

  it("refuses an id the 6529 chain has no proposal for", () => {
    const body = { proposalId: `0x${"77".repeat(32)}` };
    expect(
      guard("carry-out-proposal", body, reads, { proposalId: null })
    ).toEqual({ words: "transactions.do.execute.notFound" });
    // Nothing picked yet: nothing to refuse.
    expect(guard("carry-out-proposal", {}, reads, {})).toBeNull();
  });
});

describe("the screens of an identity's permissions", () => {
  const principal: Hex = `0x${"11".repeat(32)}`;
  const currency: Hex = `0x${"0c".repeat(32)}`;
  const grant: GrantRead = {
    grantId: `0x${"33".repeat(32)}`,
    version: 4,
    grantor: principal,
    granteeKind: 1,
    grantee: word(WHO.B),
    ops: [0x0102],
    flags: 0,
    budgets: [],
    notBefore: 0,
    expiresAt: T + DAY,
    status: "active",
    live: true,
    createdHeight: 10,
  };
  const keysWith = (grants: readonly GrantRead[]): IdentityKeysRead => ({
    principalId: principal,
    timeMs: T,
    keys: grants.map((g) => ({
      keyId: g.grantee,
      keyType: 1,
      status: "active" as const,
      grant: g,
    })),
    more: false,
  });

  it("gives a wallet a permission with a fee limit, and refuses what the chain would", () => {
    const reads = {
      keys: keysWith([]),
      wallets: [WHO.P],
      currencyAsset: currency,
    };
    const body = {
      grantee: word(WHO.B),
      ops: [0x0102],
      expiresAt: BigInt(T + 30 * DAY),
    };
    expect(fixed("give-permission", "notBefore", body, reads)).toBe("0");
    expect(fixed("give-permission", "budgets", body, reads)).toEqual([
      { kind: 4, assetId: currency, limit: "1000000000000000000" },
    ]);
    expect(guard("give-permission", body, reads)).toBeNull();
    expect(guard("give-permission", { ...body, ops: [0x0701] }, reads)).toEqual(
      { words: "transactions.do.permit.refused.ratingLimit" }
    );
    const bound = refusalKey("CAPABILITY_GRANT", { name: "ADDRESS_BOUND" });
    expect(bound).not.toBeNull();
    expect(
      guard("give-permission", { ...body, grantee: word(WHO.P) }, reads)
    ).toEqual({ words: bound });
    expect(
      guard("give-permission", body, { ...reads, currencyAsset: null })
    ).toEqual({ words: "transactions.do.permit.unread" });
  });

  it("gives no permission when the identity's wallets didn't read", async () => {
    const keys = jest.mocked(readIdentityKeys).mockResolvedValue(keysWith([]));
    const ops = jest
      .spyOn(chainGateway, "getOps")
      .mockResolvedValue({ currencyAsset: currency } as never);
    const found = jest
      .spyOn(chainGateway, "getIdentity")
      .mockResolvedValue({ wallets: [WHO.P.toUpperCase()] } as never);
    const inIdentity: DoContext = {
      ...ctx(WHO.P),
      identity: { id: principal, handle: null },
    };
    const read = () => entry("give-permission").reads?.(inIdentity);
    try {
      await expect(read()).resolves.toEqual({
        keys: keysWith([]),
        wallets: [WHO.P],
        currencyAsset: currency,
      });
      found.mockRejectedValue(new Error("offline"));
      const reads = await read();
      expect(reads).toMatchObject({ wallets: "unknown" });
      // Not a list of none: the grantee could be one of the identity's own.
      expect(
        guard(
          "give-permission",
          { grantee: word(WHO.P), ops: [0x0102], expiresAt: BigInt(T + DAY) },
          reads
        )
      ).toEqual({ words: "transactions.do.permit.unread" });
    } finally {
      keys.mockReset();
      ops.mockRestore();
      found.mockRestore();
    }
  });

  it("accepts the permission a link names, at the version read", () => {
    const grantId: Hex = `0x${"22".repeat(32)}`;
    const held = {
      version: 3,
      grantor: principal,
      ops: [0x0102],
      notBefore: 0,
      expiresAt: T + DAY,
    };
    const reads = { grantId, grant: held, listedOps: [] };
    expect(fixed("accept-permission", "expectedVersion", {}, reads)).toBe(3);
    expect(guard("accept-permission", {}, reads)).toEqual({
      words: "transactions.do.permitAccept.notYet",
    });
    expect(
      guard(
        "accept-permission",
        {},
        { ...reads, listedOps: ["CAPABILITY_ACCEPT"] }
      )
    ).toBeNull();
    expect(guard("accept-permission", {}, { ...reads, grant: null })).toEqual({
      words: "transactions.do.permitAccept.noGrant",
    });
  });

  it("shows who gave the permission, each kind it covers, and when it ends", async () => {
    const grantId: Hex = `0x${"22".repeat(32)}`;
    const offer = {
      version: 3,
      grantor: principal,
      ops: [0x0102, 0x0999],
      notBefore: Date.now() + DAY,
      expiresAt: Date.now() + 30 * DAY,
    };
    const offered = jest.mocked(readGrantOffer).mockResolvedValue(offer);
    const ops = jest.spyOn(chainGateway, "getOps").mockResolvedValue({
      ops: [{ opType: 0x0102, name: "HANDLE_CLAIM" }],
    } as never);
    const found = jest
      .spyOn(chainGateway, "getIdentity")
      .mockResolvedValue({ handle: "giver" } as never);
    const link = ctx(WHO.P, { grant: grantId });
    try {
      const reads = await entry("accept-permission").reads?.(link);
      expect(offered).toHaveBeenCalledWith(grantId, link.signal);
      expect(found).toHaveBeenCalledWith(principal, link.signal);
      expect(notes("accept-permission", {}, reads)).toEqual([
        {
          words: "transactions.do.permitAccept.from",
          values: { identity: "giver" },
        },
        { words: "transactions.do.permitAccept.kinds", values: { count: 2 } },
        { words: "transactions.records.HANDLE_CLAIM.label" },
        // A kind the page can't name is said in plain words, not by its code.
        { words: "transactions.do.permitAccept.kind.other" },
        {
          words: "transactions.do.permitAccept.starts",
          values: { time: time(offer.notBefore) },
        },
        {
          words: "transactions.do.permitAccept.ends",
          values: { time: time(offer.expiresAt) },
        },
      ]);
      // With no handle the identity's whole id names it; no end says so.
      found.mockRejectedValue(new Error("offline"));
      offered.mockResolvedValue({
        ...offer,
        ops: [0x0102],
        notBefore: 0,
        expiresAt: 0,
      });
      const plain = await entry("accept-permission").reads?.(link);
      expect(notes("accept-permission", {}, plain)).toEqual([
        {
          words: "transactions.do.permitAccept.from",
          values: { identity: principal },
        },
        { words: "transactions.do.permitAccept.kinds.one" },
        { words: "transactions.records.HANDLE_CLAIM.label" },
        { words: "transactions.do.permitAccept.noEnd" },
      ]);
      // A grant that didn't read shows nothing, and the guard says why.
      offered.mockResolvedValue("unknown");
      const unread = await entry("accept-permission").reads?.(link);
      expect(notes("accept-permission", {}, unread)).toEqual([]);
      expect(guard("accept-permission", {}, unread)).toEqual({
        words: "transactions.do.permit.unread",
      });
    } finally {
      offered.mockReset();
      ops.mockRestore();
      found.mockRestore();
    }
  });

  it("says the kinds it can't name in one line, with their count", async () => {
    const grantId: Hex = `0x${"22".repeat(32)}`;
    const offer = {
      version: 3,
      grantor: principal,
      ops: [0x0102, 0x0998, 0x0999],
      notBefore: 0,
      expiresAt: 0,
    };
    const offered = jest.mocked(readGrantOffer).mockResolvedValue(offer);
    const ops = jest.spyOn(chainGateway, "getOps").mockResolvedValue({
      ops: [{ opType: 0x0102, name: "HANDLE_CLAIM" }],
    } as never);
    const found = jest
      .spyOn(chainGateway, "getIdentity")
      .mockResolvedValue({ handle: "giver" } as never);
    const link = ctx(WHO.P, { grant: grantId });
    const unnamed = (lines: readonly DoSay[]) =>
      lines.filter((line) =>
        line.words.startsWith("transactions.do.permitAccept.kind.")
      );
    try {
      const reads = await entry("accept-permission").reads?.(link);
      const said = notes("accept-permission", {}, reads);
      expect(said).toEqual([
        {
          words: "transactions.do.permitAccept.from",
          values: { identity: "giver" },
        },
        { words: "transactions.do.permitAccept.kinds", values: { count: 3 } },
        { words: "transactions.records.HANDLE_CLAIM.label" },
        {
          words: "transactions.do.permitAccept.kind.others",
          values: { count: 2 },
        },
        { words: "transactions.do.permitAccept.noEnd" },
      ]);
      // Two kinds it can't name are one line, not the same line twice.
      expect(unnamed(said)).toHaveLength(1);
      // With none it can name, all of them are still one line.
      offered.mockResolvedValue({ ...offer, ops: [0x0997, 0x0998, 0x0999] });
      const none = await entry("accept-permission").reads?.(link);
      expect(unnamed(notes("accept-permission", {}, none))).toEqual([
        {
          words: "transactions.do.permitAccept.kind.others",
          values: { count: 3 },
        },
      ]);
    } finally {
      offered.mockReset();
      ops.mockRestore();
      found.mockRestore();
    }
  });

  it("ends a permission it gave, at the version read", () => {
    const reads = {
      keys: keysWith([grant]),
      wallets: [],
      currencyAsset: null,
    };
    const { items } = pick("end-permission", "grantId", reads);
    expect(items).toEqual([
      {
        key: grant.grantId,
        value: grant.grantId,
        say: {
          words: "transactions.do.permitEnd.pick.wallet",
          values: { wallet: shortAddress(WHO.B) },
        },
        lines: [
          { words: "transactions.records.words.kinds.one" },
          {
            words: "transactions.do.permitEnd.pick.ends",
            values: { time: time(T + DAY) },
          },
        ],
      },
    ]);
    const body = { grantId: grant.grantId };
    expect(fixed("end-permission", "expectedVersion", body, reads)).toBe(4);
    expect(guard("end-permission", body, reads)).toBeNull();
    expect(
      pick("end-permission", "grantId", { ...reads, keys: keysWith([]) }).notes
    ).toEqual([{ words: "transactions.do.permitEnd.pick.empty" }]);
  });

  it("says when a permission starts and what is left of its fee limit", () => {
    const later: GrantRead = {
      ...grant,
      ops: [0x0102, 0x0103],
      notBefore: T + DAY,
      expiresAt: T + 2 * DAY,
      budgets: [
        {
          kind: 4,
          assetId: `0x${"0d".repeat(32)}`,
          limit: 9n,
          spent: 0n,
          left: 9n,
        },
        {
          kind: 4,
          assetId: currency,
          limit: 10n ** 18n,
          spent: 3n,
          left: 10n ** 18n - 3n,
        },
      ],
    };
    const reads = {
      keys: keysWith([later]),
      wallets: [],
      currencyAsset: currency,
    };
    expect(pick("end-permission", "grantId", reads).items[0]?.lines).toEqual([
      { words: "transactions.records.words.kinds", values: { count: 2 } },
      {
        words: "transactions.do.permitEnd.pick.starts",
        values: { time: time(T + DAY) },
      },
      {
        words: "transactions.do.permitEnd.pick.ends",
        values: { time: time(T + 2 * DAY) },
      },
      {
        words: "transactions.do.permitEnd.pick.fees",
        values: {
          left: { kind: "amount", units: 10n ** 18n - 3n },
          limit: { kind: "amount", units: 10n ** 18n },
        },
      },
    ]);
    const past = { ...later, notBefore: 0, expiresAt: T - DAY };
    expect(
      pick("end-permission", "grantId", { ...reads, keys: keysWith([past]) })
        .items[0]?.lines?.[1]
    ).toEqual({
      words: "transactions.do.permitEnd.pick.ended",
      values: { time: time(T - DAY) },
    });
  });
});

describe("what each screen's opening words promise", () => {
  const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;

  it("gives a permission only to a wallet, with fees up to 1 $fake6529", () => {
    // The Transactions page's row says the same as the screen it opens.
    expect(messages["transactions.rows.wallet.permit.name"]).toBe(
      "Let another wallet act for you"
    );
    expect(messages["transactions.rows.wallet.permit.line"]).toBe(
      "Lets another wallet sign some kinds of transaction for your identity. A wallet in your identity signs."
    );
    const lede = messages["transactions.do.permit.lede"];
    expect(lede).toContain("another wallet");
    expect(lede).toContain("up to 1 $fake6529 on fees");
    expect(lede).not.toMatch(/app|device|limits you set/);
    // The screen fixes both: a wallet's own key, and one fee limit of 1.
    const reads = { keys: null, wallets: [], currencyAsset: ZERO32 };
    expect(fixed("give-permission", "granteeKeyType", {}, reads)).toBe(1);
    expect(fixed("give-permission", "budgets", {}, reads)).toEqual([
      { kind: 4, assetId: ZERO32, limit: "1000000000000000000" },
    ]);
    // Nothing on the screen adds a rating limit, so none is asked for.
    expect(messages["transactions.do.permit.refused.ratingLimit"]).not.toMatch(
      /limit/
    );
  });

  it("changes a wallet's members and figures, and keeps which members sign what", () => {
    expect(messages["transactions.do.rules.lede"]).toContain(
      "Which members sign what stays as it is."
    );
    const reads = { rules: rulesOf(TWO), wallet: WHO.P, policyDelayMs: DAY };
    expect(fixed("set-signing-rules", "nodes", {}, reads)).toEqual(
      policyReadOf(TWO).nodes
    );
  });

  it("names when a stricter change still waits, as the screen's own line does", () => {
    // From rule version 17 a stricter change that changes who can cancel
    // waits (`transactions.do.rules.waits.stop`), so the opening words
    // can't promise every stricter change applies at once.
    expect(messages["transactions.do.rules.lede"]).toContain(
      "A change that only makes the rules stricter applies at once, unless it changes who can cancel a waiting change."
    );
    expect(messages["transactions.do.rules.waits.stop"]).toContain(
      "it changes who can cancel a waiting change"
    );
  });

  it("makes a shared wallet whose every member approves", () => {
    expect(messages["transactions.do.shared.lede"]).toContain(
      "Every member approves each payment and each change to its rules."
    );
  });

  it("says when a change applies without naming blocks", () => {
    for (const key of [
      "transactions.do.permitEnd.lede",
      "transactions.do.rules.first",
      "transactions.do.rules.atOnce",
    ]) {
      expect(messages[key]).toMatch(/\b[Oo]nce the 6529 Network takes\b/);
      expect(messages[key]).not.toMatch(/block/i);
    }
  });

  it("names the 6529 Network, never the 6529 chain", () => {
    const chain = Object.entries(messages).filter(
      ([key, text]) =>
        key.startsWith("transactions.") && /6529 chain/i.test(text)
    );
    expect(chain).toEqual([]);
    expect(messages["transactions.do.refused"]).toMatch(/^The 6529 Network /);
  });

  it("says a kind of transaction it can't name in plain words, with no code", () => {
    const other = messages["transactions.do.permitAccept.kind.other"];
    expect(other).toBe("A kind of transaction this page can't name yet");
    expect(other).not.toMatch(/0x|\{|type/i);
    // Two or more in one line, by their count alone.
    const others = messages["transactions.do.permitAccept.kind.others"];
    expect(others).toBe(
      "{count} kinds of transaction this page can't name yet"
    );
    expect(others).not.toMatch(/0x|type/i);
  });
});
