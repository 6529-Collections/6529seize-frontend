/**
 * @jest-environment node
 */
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { refusalWords } from "@/lib/chain-transactions/wallet/refusals";

/**
 * A refusal a wallet screen finds is said in its record's words, or, where
 * the record has none, in the page's own plain words: never read as
 * nothing to refuse.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;

describe("a refusal's words", () => {
  it("are the record's own, for the op or shared by all", () => {
    expect(refusalWords("POLICY_SET", "RECOVERY_PENDING")).toBe(
      "transactions.records.POLICY_SET.refused.RECOVERY_PENDING"
    );
    expect(refusalWords("CAPABILITY_REVOKE", "KEY_NOT_BOUND")).toBe(
      "transactions.records.refused.KEY_NOT_BOUND"
    );
  });

  it("are the page's own where the record has none", () => {
    for (const [op, name] of [
      ["POLICY_SET", "NOT_A_REFUSAL"],
      ["POLICY_CANCEL", "lowercase"],
      ["NOT_AN_OP", "RECOVERY_PENDING"],
    ] as const) {
      expect(refusalWords(op, name)).toBe("transactions.do.refused");
    }
    expect(messages["transactions.do.refused"]).toBeDefined();
  });
});
