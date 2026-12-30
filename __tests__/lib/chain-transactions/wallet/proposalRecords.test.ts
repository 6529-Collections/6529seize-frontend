/**
 * @jest-environment node
 */
// Made-up identities, wallets and proposals: test data only.
import type { Hex } from "viem";

import { t } from "@/i18n/messages";
import { opSchemasOf } from "@/lib/chain-transactions/opSchema";
import { recordModel } from "@/lib/chain-transactions/recordModel";
import type { RecordSource } from "@/lib/chain-transactions/recordModel";
import { MONEY_RECORDS } from "@/lib/chain-transactions/records/money";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * A shared wallet's proposal, and its carrying out, said by the kind of
 * action it carries: a payment, new signing rules, a recovery, or a
 * cancel of a waiting change. An action the page doesn't know, and a
 * body that doesn't read, keep the plain sentence.
 */

const SCHEMAS = opSchemasOf(CHAIN_OPS);
const ALICE: Hex = `0x${"a1".repeat(32)}`;
const WALLET: Hex = `0x${"c3".repeat(20)}`;
const ACCOUNT: Hex = `0x${"5a".repeat(32)}`;
const PROPOSAL: Hex = `0x${"9a".repeat(32)}`;

/** The sentence of a record, in en-US words. */
function sentence(
  op: string,
  opVersion: number,
  body: Record<string, unknown> | null,
  state = "final"
): string {
  const source: RecordSource = {
    op,
    opType: null,
    opVersion,
    body,
    signer: WALLET,
    principal: ALICE,
  };
  const { what } = recordModel({
    source,
    state,
    result: null,
    schemas: SCHEMAS,
    locale: "en-US",
    currency: `0x${"cc".repeat(32)}`,
  });
  return t("en-US", what.key, {});
}

const proposal = (opType: number) => ({
  account: ACCOUNT,
  expiresAt: "1798761600000",
  opType,
  opVersion: 1,
  action: {},
  creatorIndices: [],
});

const carryOut = (opType: number) => ({
  proposalId: PROPOSAL,
  opType,
  opVersion: 1,
});

const KINDS: ReadonlyArray<readonly [number, string, string]> = [
  [
    0x0901,
    "proposed a payment from a shared wallet",
    "carried out a proposed payment",
  ],
  [
    0x0105,
    "proposed new signing rules for a shared wallet",
    "carried out proposed new signing rules",
  ],
  [
    0x0106,
    "proposed a recovery of a shared wallet",
    "carried out a proposed recovery",
  ],
  [
    0x010b,
    "proposed to cancel a shared wallet's waiting change or proposal",
    "carried out a proposal to cancel a waiting change or proposal",
  ],
];

describe("a proposal's record, by the action it carries", () => {
  it.each(KINDS)("opType %i: %s", (opType, proposed, carried) => {
    expect(sentence("PROPOSAL_CREATE", 2, proposal(opType))).toBe(proposed);
    expect(sentence("PROPOSAL_EXECUTE", 3, carryOut(opType))).toBe(carried);
  });

  it("says a payment only where the proposal carries one", () => {
    const said = [0x0901, 0x0105, 0x0106, 0x010b, 0x0701].flatMap((opType) => [
      sentence("PROPOSAL_CREATE", 2, proposal(opType)),
      sentence("PROPOSAL_EXECUTE", 3, carryOut(opType)),
    ]);
    expect(said.filter((s) => s.includes("payment"))).toEqual([
      "proposed a payment from a shared wallet",
      "carried out a proposed payment",
    ]);
  });

  it("says a payment for the first forms, which proposed payments alone", () => {
    expect(sentence("PROPOSAL_CREATE", 1, proposal(0x0901))).toBe(
      "proposed a payment from a shared wallet"
    );
    expect(
      sentence("PROPOSAL_EXECUTE", 1, { proposalId: PROPOSAL, repReads: [] })
    ).toBe("carried out a proposed payment");
  });

  it("keeps the plain sentence for an action it doesn't know, or no body", () => {
    expect(sentence("PROPOSAL_CREATE", 2, proposal(0x0701))).toBe(
      "made a proposal for a shared wallet"
    );
    expect(sentence("PROPOSAL_EXECUTE", 3, carryOut(0x0701))).toBe(
      "carried out a proposal"
    );
    expect(sentence("PROPOSAL_CREATE", 2, null)).toBe(
      "made a proposal for a shared wallet"
    );
    expect(sentence("PROPOSAL_EXECUTE", 1, { proposalId: PROPOSAL })).toBe(
      "carried out a proposal"
    );
  });

  it("lists every kind as a variant of both", () => {
    for (const op of ["PROPOSAL_CREATE", "PROPOSAL_EXECUTE"]) {
      expect(MONEY_RECORDS[op]?.variants).toEqual([
        "payment",
        "rules",
        "recovery",
        "cancel",
      ]);
    }
  });
});
