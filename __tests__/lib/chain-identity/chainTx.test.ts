/**
 * @jest-environment node
 */
import { draftExpiresAt } from "@/lib/chain-identity/chainTx";
import type { ChainDraft } from "@/lib/chain-identity/gateway";
import { ratingDraft } from "./chainDraftFixture";

const draftWith = (typedData: unknown) =>
  ({ ...ratingDraft(), typedData }) as unknown as ChainDraft;

describe("draftExpiresAt", () => {
  it("reads the expiresAt in the draft's header", () => {
    expect(draftExpiresAt(ratingDraft())).toBe(1_764_003_600_000);
  });

  it.each([
    ["no typedData", undefined],
    ["typedData that isn't an object", "typed data"],
    ["no message", { primaryType: "RatingSet" }],
    ["no header", { primaryType: "RatingSet", message: {} }],
    ["a header with no expiresAt", { message: { header: {} } }],
    [
      "an expiresAt that isn't a time",
      { message: { header: { expiresAt: "soon" } } },
    ],
  ])("gives null, never a throw, for a draft with %s", (_name, typedData) => {
    expect(draftExpiresAt(draftWith(typedData))).toBeNull();
  });

  it("gives null for a draft that is only a txId", () => {
    const draft = { txId: ratingDraft().txId } as unknown as ChainDraft;
    expect(draftExpiresAt(draft)).toBeNull();
  });
});
