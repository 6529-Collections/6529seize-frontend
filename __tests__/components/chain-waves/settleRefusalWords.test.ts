import { settleRefusalWords } from "@/components/chain-waves/settleRefusalWords";
import { t } from "@/i18n/messages";
import {
  COUNT_PENDING,
  COUNT_REFUSALS,
} from "@/lib/chain-waves/settlementWriter";

describe("a count's refusal words", () => {
  it.each(Object.entries(COUNT_REFUSALS))(
    "words this site's %s refusal from its message, as the writer says it",
    (name, sentence) => {
      expect(settleRefusalWords("en-US")(name)).toBe(sentence);
    }
  );

  it("words the 6529 Network's refusals of a count", () => {
    const words = settleRefusalWords("en-US");
    expect([
      words("NOT_FOUND"),
      words("DECISION_NOT_OPEN"),
      words("RESULT_NOT_DUE"),
    ]).toEqual([
      "This decision isn't on the 6529 Network.",
      "This decision has no result waiting any more. It was counted or closed before your count arrived.",
      "Someone else counted this result first.",
    ]);
  });

  it("leaves any other name to the shared sentences", () => {
    expect(settleRefusalWords("en-US")("STALE_VERSION")).toBeUndefined();
  });

  it("words a count no block took yet from its message, as the writer says it", () => {
    expect(t("en-US", "chainIdentity.waves.settle.own.pending")).toBe(
      COUNT_PENDING
    );
  });
});
