/**
 * @jest-environment node
 */
// Made-up identities and wallets: test data only.
import type { Hex } from "viem";

import { WHO } from "@/__tests__/lib/chain-transactions/fixtures/walletVectors";
import VECTORS from "@/__tests__/lib/chain-transactions/fixtures/walletPolicyVectors.json";
import { t } from "@/i18n/messages";
import { decodeCe, hexBytes } from "@/lib/chain/codec/ce";
import { POLICY_SET_2 } from "@/lib/chain/codec/walletOps";
import { WALLET_ENTRIES } from "@/lib/chain-transactions/do/entries/wallet";
import { opSchemasOf } from "@/lib/chain-transactions/opSchema";
import {
  recordModel,
  type RecordModel,
} from "@/lib/chain-transactions/recordModel";
import type { RecordPart } from "@/lib/chain-transactions/records/types";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * The records of a wallet's own transactions say what was signed, in the
 * sentence the check before signing shows: the wallet a permission goes
 * to and its fee limit; the members of new rules, of a recovery and of a
 * shared wallet, each by its whole address, and who can stop a recovery
 * alone, by the member at that place in the new rules; whether a lock
 * locks or unlocks; and which waiting thing a cancel cancels.
 */

const SCHEMAS = opSchemasOf(CHAIN_OPS);
const CURRENCY: Hex = `0x${"cc".repeat(32)}`;
const ALICE: Hex = `0x${"a1".repeat(32)}`;
const SIGNER: Hex = `0x${"c3".repeat(20)}`;
const BOB: Hex = `0x${"b2".repeat(20)}`;

/** A wallet's address in a 32-byte word, as a body holds it. */
const word = (address: string): Hex => `0x${"0".repeat(24)}${address.slice(2)}`;

/** A body as the gateway's JSON and a draft give it: integers as text. */
const json = (value: unknown): Record<string, unknown> =>
  JSON.parse(
    JSON.stringify(value, (_name, v: unknown) =>
      typeof v === "bigint" ? v.toString() : v
    )
  ) as Record<string, unknown>;

/**
 * The validator's rules: by default P and B wallets and R a recovery
 * contact, no one to stop a recovery alone; two signers P and B, with P
 * to stop one alone.
 */
const DEFAULT = json(
  decodeCe(POLICY_SET_2.body, hexBytes(VECTORS.policy.default))
);
const TWO = json(
  decodeCe(POLICY_SET_2.body, hexBytes(VECTORS.policy.twoSigners))
);

/** A part of a sentence or a detail as plain en-US text. */
function textOf(part: RecordPart): string {
  if (typeof part === "string") {
    return part;
  }
  if ("account" in part) {
    return part.account;
  }
  return t(
    "en-US",
    part.words,
    Object.fromEntries(
      Object.entries(part.values ?? {}).map(([name, value]) => [
        name,
        textOf(value),
      ])
    )
  );
}

function model(
  op: string,
  opVersion: number,
  body: Record<string, unknown>,
  state: string | null = null
): RecordModel {
  return recordModel({
    source: {
      op,
      opType: null,
      opVersion,
      body,
      signer: SIGNER,
      principal: ALICE,
    },
    state,
    result: null,
    schemas: SCHEMAS,
    locale: "en-US",
    currency: CURRENCY,
  });
}

/**
 * The record as the check before signing reads it: from the draft's body
 * alone, with no field lists and no currency read, so only its sentence
 * shows.
 */
const review = (op: string, body: Record<string, unknown>): RecordModel =>
  recordModel({
    source: {
      op,
      opType: null,
      opVersion: null,
      body,
      signer: SIGNER,
      principal: ALICE,
    },
    state: null,
    schemas: [],
    locale: "en-US",
  });

/** What was asked, or done, after who did it. */
const sentence = (m: RecordModel): string =>
  textOf({ words: m.what.key, values: m.what.values });

/** Each detail shown, by its field, as text. */
const details = (m: RecordModel): Readonly<Record<string, string>> =>
  Object.fromEntries(
    m.details.map((d) => [
      d.name,
      d.value.kind === "id" ? d.value.id : textOf(d.value.part),
    ])
  );

describe("a permission given to a wallet", () => {
  // As the give-permission screen signs it: a key of the wallet type, the
  // wallet's address in a word, and a fee limit of 1 $fake6529.
  const grant = {
    granteeKind: 1,
    grantee: word(BOB),
    granteeKeyType: 1,
    granteePublicKey: "0x",
    ops: [0x0102],
    flags: 0,
    scopes: [],
    budgets: [{ kind: 4, assetId: CURRENCY, limit: "1000000000000000000" }],
    notBefore: "0",
    expiresAt: "1798761600000",
    acceptMode: 0,
  };

  const says = `let wallet ${BOB} sign one kind of transaction for it and spend up to 1.00 $fake6529 on fees, until Jan 1, 2027, 12:00 AM UTC`;

  it("says before signing the wallet's whole address and the fee limit", () => {
    expect(sentence(review("CAPABILITY_GRANT", grant))).toBe(says);
  });

  it("says them in the record, and shows the wallet as who it is given to", () => {
    const m = model("CAPABILITY_GRANT", 1, grant, "final");
    expect(sentence(m)).toBe(says);
    expect(details(m)["grantee"]).toBe(BOB);
    expect(details(m)["granteeKind"]).toBeUndefined();
    expect(details(m)["budgets"]).toBe("Up to 1.00 $fake6529 in fees");
  });

  it("names no fee limit in another asset, nor where there are two", () => {
    const other = { kind: 4, assetId: `0x${"dd".repeat(32)}`, limit: "1" };
    const plain = `let wallet ${BOB} sign one kind of transaction for it, until Jan 1, 2027, 12:00 AM UTC`;
    expect(
      sentence(model("CAPABILITY_GRANT", 1, { ...grant, budgets: [other] }))
    ).toBe(plain);
    expect(
      sentence(
        review("CAPABILITY_GRANT", {
          ...grant,
          budgets: [...grant.budgets, other],
        })
      )
    ).toBe(plain);
  });

  it("keeps an app or device for a key that is no wallet", () => {
    const m = model("CAPABILITY_GRANT", 1, {
      ...grant,
      granteeKeyType: 2,
      grantee: `0x${"d4".repeat(32)}`,
    });
    expect(sentence(m)).toMatch(/^let an app or device sign /);
    expect(details(m)["granteeKind"]).toBe("An app or device");
    expect(details(m)["grantee"]).toBeUndefined();
  });
});

describe("a wallet's new signing rules", () => {
  it("say before signing each member by its whole address, and who can stop a recovery alone", () => {
    expect(sentence(review("POLICY_SET", TWO))).toBe(
      `set new signing rules with these members: Wallet ${WHO.P} and Wallet ${WHO.B}. Wallet ${WHO.P} can stop a recovery alone`
    );
    expect(sentence(review("POLICY_SET", DEFAULT))).toBe(
      `set new signing rules with these members: Wallet ${WHO.P}, Wallet ${WHO.B}, and Recovery contact ${WHO.R}. No one can stop a recovery alone`
    );
  });

  it("name who can stop a recovery alone by the new member at that place", () => {
    // Member 1 replaced in place: the place names the new wallet.
    const members = TWO["members"] as readonly Record<string, unknown>[];
    const replaced = {
      ...TWO,
      members: [{ ...members[0], id: word(WHO.X) }, members[1]],
    };
    expect(sentence(review("POLICY_SET", replaced))).toBe(
      `set new signing rules with these members: Wallet ${WHO.X} and Wallet ${WHO.B}. Wallet ${WHO.X} can stop a recovery alone`
    );
    expect(details(model("POLICY_SET", 2, replaced))["soloStop"]).toBe(
      `Wallet ${WHO.X}`
    );
  });

  it("list the members in the record, and who can stop a recovery alone", () => {
    const m = model("POLICY_SET", 2, DEFAULT, "final");
    expect(sentence(m)).toBe(
      `set new signing rules with these members: Wallet ${WHO.P}, Wallet ${WHO.B}, and Recovery contact ${WHO.R}. No one can stop a recovery alone. A looser rule waits before it applies`
    );
    expect(details(m)).toMatchObject({
      members: `Wallet ${WHO.P}, Wallet ${WHO.B}, and Recovery contact ${WHO.R}`,
      soloStop: "No one",
      recoveryDelayDays: "7 days",
    });
  });

  it("keep the plain sentence where the place names no member, or for an identity's rules", () => {
    const nobody = { ...TWO, soloStop: 5 };
    expect(sentence(review("POLICY_SET", nobody))).toBe(
      "set new signing rules"
    );
    expect(details(model("POLICY_SET", 2, nobody))["soloStop"]).toBe(
      "Member 6"
    );
    const identityRules = {
      version: 1,
      members: TWO["members"],
      nodes: TWO["nodes"],
    };
    expect(sentence(review("POLICY_SET", identityRules))).toBe(
      "set new signing rules"
    );
  });
});

describe("a recovery of a wallet", () => {
  const recovery = { ...TWO, starters: 3 };

  it("says before signing which members control the wallet once it applies", () => {
    expect(sentence(review("RECOVERY_START", recovery))).toBe(
      `start a recovery. Once it applies, these members control the wallet: Wallet ${WHO.P} and Wallet ${WHO.B}. Wallet ${WHO.P} can stop a later recovery alone`
    );
  });

  it("lists them in the record", () => {
    const m = model("RECOVERY_START", 2, recovery, "final");
    expect(sentence(m)).toMatch(
      /^started a recovery, which waits before it applies\. Once it applies, /
    );
    expect(details(m)).toMatchObject({
      members: `Wallet ${WHO.P} and Wallet ${WHO.B}`,
      soloStop: `Wallet ${WHO.P}`,
    });
    expect(m.details.find((d) => d.name === "members")?.label).toBe(
      "transactions.records.RECOVERY_START.fields.members"
    );
  });
});

describe("a new shared wallet", () => {
  const shared = WALLET_ENTRIES.find((e) => e.slug === "create-shared-wallet");
  const nodes = shared?.fields?.["nodes"];
  /** The body as the shared-wallet screen signs it. */
  function body(...who: readonly string[]): Record<string, unknown> {
    const members = { members: who.map((w) => ({ kind: 1, id: word(w) })) };
    if (nodes?.kind !== "fixed") {
      throw new Error("the shared-wallet screen fixes its rules");
    }
    return json({
      version: 1,
      ...members,
      nodes: nodes.value(
        members,
        { creator: null },
        {
          wallet: WHO.P,
          identity: null,
          params: {},
          signal: new AbortController().signal,
        }
      ),
    });
  }

  it("says before signing each member by its whole address, and that every one approves", () => {
    expect(sentence(review("SHARED_CREATE", body(WHO.P, WHO.B)))).toBe(
      `create a shared wallet with these members: Wallet ${WHO.P} and Wallet ${WHO.B}. Every member approves each payment and each change to its rules`
    );
  });

  it("says only who its members are where its rules are others", () => {
    const two = body(WHO.P, WHO.B);
    const anyOne = {
      ...two,
      nodes: (two["nodes"] as readonly Record<string, unknown>[]).filter(
        (node) => node["op"] !== 2
      ),
    };
    expect(sentence(model("SHARED_CREATE", 1, anyOne, "final"))).toBe(
      `created a shared wallet with these members: Wallet ${WHO.P} and Wallet ${WHO.B}`
    );
    expect(details(model("SHARED_CREATE", 1, anyOne))["members"]).toBe(
      `Wallet ${WHO.P} and Wallet ${WHO.B}`
    );
  });
});

describe("a wallet's lock", () => {
  it("says before signing whether it locks or unlocks, and in the record", () => {
    expect(sentence(review("WALLET_LOCK", { action: 1 }))).toBe(
      "lock this wallet"
    );
    expect(sentence(review("WALLET_LOCK", { action: 2 }))).toBe(
      "unlock this wallet"
    );
    expect(sentence(model("WALLET_LOCK", 1, { action: 1 }, "final"))).toBe(
      "locked this wallet"
    );
    expect(sentence(model("WALLET_LOCK", 1, { action: 2 }, "final"))).toBe(
      "unlocked this wallet"
    );
  });

  it("keeps the plain sentence for an action it doesn't know", () => {
    expect(sentence(review("WALLET_LOCK", { action: 3 }))).toBe(
      "turn its wallet's lock on or off"
    );
  });
});

describe("a wallet's cancel of what waits", () => {
  const zero = `0x${"00".repeat(32)}`;

  it("says before signing which waiting thing it cancels, and in the record", () => {
    expect(
      sentence(review("POLICY_CANCEL", { kind: 1, proposalId: zero }))
    ).toBe("cancel the waiting change that loosens the rules");
    expect(
      sentence(review("POLICY_CANCEL", { kind: 2, proposalId: zero }))
    ).toBe("cancel the waiting recovery");
    expect(
      sentence(
        model("POLICY_CANCEL", 1, { kind: 1, proposalId: zero }, "final")
      )
    ).toBe("cancelled the waiting change that would have loosened the rules");
    expect(
      sentence(
        model("POLICY_CANCEL", 1, { kind: 2, proposalId: zero }, "final")
      )
    ).toBe("cancelled the waiting recovery");
  });

  it("keeps the plain sentence for a proposal or a change of control", () => {
    const proposal = `0x${"9a".repeat(32)}`;
    for (const kind of [3, 4]) {
      expect(
        sentence(review("POLICY_CANCEL", { kind, proposalId: proposal }))
      ).toBe("cancel a waiting change or proposal");
    }
  });

  it("shows a proposal it names, and no zero one", () => {
    const proposal = `0x${"9a".repeat(32)}`;
    expect(
      details(model("POLICY_CANCEL", 1, { kind: 3, proposalId: proposal }))
    ).toMatchObject({ proposalId: proposal });
    expect(
      details(model("POLICY_CANCEL", 1, { kind: 2, proposalId: zero }))
    ).not.toHaveProperty("proposalId");
  });
});
