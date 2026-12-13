/**
 * @jest-environment node
 */
import { doEntry } from "@/lib/chain-transactions/do/entry";
import { formOf } from "@/lib/chain-transactions/do/form";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";
import {
  DELEGATION_TEST_ENTRY,
  MERGE_TEST_ENTRY,
} from "@/tests/support/doScreenEntries";

/**
 * A /transactions/do form, from its entry (form.ts): each body field filled
 * as the entry says, else as its record shows it where that fits its type;
 * the rest left out as optional, filled by a pick, or named as fields the
 * screen can't fill.
 */

const kinds = (entry: Parameters<typeof formOf>[0]) =>
  Object.fromEntries(
    formOf(entry).fields.map((field) => [field.name, field.how.kind])
  );

describe("formOf", () => {
  it("fills each field as the entry says, else by its record's display kind", () => {
    expect(kinds(DELEGATION_TEST_ENTRY)).toEqual({
      collection: "wallet",
      delegate: "wallet",
      useCase: "choice",
      allTokens: "yesNo",
      tokenId: "pick",
      expiry: "timeS",
    });
    expect(kinds(MERGE_TEST_ENTRY)).toEqual({
      from: "identity",
      keepHandle: "yesNo",
      maxUnits: "number",
    });
    const form = formOf(DELEGATION_TEST_ENTRY);
    expect(form.unfilled).toEqual([]);
    expect(form.fromPick).toEqual([]);
  });

  it("labels a field with its record's word", () => {
    const from = formOf(MERGE_TEST_ENTRY).fields.find((f) => f.name === "from");
    expect(from?.label).toBe("transactions.records.IDENTITY_MERGE.fields.from");
  });

  it("never fills a struct or a list by a display kind meant for one value", () => {
    // PTDH_GRANT's record shows its scope as text and counts its grantees:
    // neither says how to type them.
    const bare = doEntry({
      op: "PTDH_GRANT",
      row: "grant",
      slug: "bare",
      actor: "identity",
    });
    const form = formOf(bare);
    expect(form.fields.map((f) => f.name)).not.toContain("scope");
    expect(form.unfilled).toEqual(
      expect.arrayContaining(["scope", "grantees", "amounts"])
    );
  });

  it("resolves a struct's fields and a list's item, at most the codec's rows", () => {
    const entry = doEntry({
      op: "PTDH_GRANT",
      row: "grant",
      slug: "grant",
      actor: "identity",
      fields: {
        scope: {
          kind: "struct",
          fields: {
            flags: { kind: "number" },
            categories: { kind: "list", item: { kind: "account" } },
            repWaves: { kind: "list", item: { kind: "account" } },
            waves: { kind: "list", item: { kind: "account" } },
            decisions: { kind: "list", item: { kind: "account" } },
          },
        },
        endDay: { kind: "day" },
        grantees: {
          kind: "list",
          maxItems: 10_000,
          item: {
            kind: "struct",
            fields: { kind: { kind: "number" }, id: { kind: "account" } },
          },
        },
        amounts: { kind: "list", item: { kind: "number" } },
      },
    });
    const form = formOf(entry);
    expect(form.unfilled).toEqual([]);
    const grantees = form.fields.find((f) => f.name === "grantees");
    const codecGrantees = SIGNED_OPS.PTDH_GRANT.codec.body.fields.find(
      ([name]) => name === "grantees"
    )?.[1];
    expect(codecGrantees?.kind).toBe("list");
    expect(grantees?.maxItems).toBe(
      codecGrantees?.kind === "list" ? codecGrantees.max : -1
    );
    expect(grantees?.item?.path).toBe("grantees[]");
    expect(grantees?.item?.fields?.map((f) => f.path)).toEqual([
      "grantees[].kind",
      "grantees[].id",
    ]);
  });

  it("names a field nothing fills, and leaves a field only a pick fills to the pick", () => {
    const noPick = doEntry({
      op: "IDENTITY_MERGE",
      row: "merge",
      slug: "no-pick",
      actor: "identity",
    });
    expect(formOf(noPick).unfilled).toContain("maxUnits");
    const withPick = doEntry({
      op: "IDENTITY_MERGE",
      row: "merge",
      slug: "with-pick",
      actor: "identity",
      fields: { from: { kind: "pick", items: () => [] } },
    });
    const form = formOf(withPick);
    expect(form.unfilled).toEqual([]);
    expect(form.fromPick).toContain("maxUnits");
  });
});
