/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { doEntry, type DoField } from "@/lib/chain-transactions/do/entry";
import { bodyOf } from "@/lib/chain-transactions/do/fieldValues";
import { formOf } from "@/lib/chain-transactions/do/form";
import * as recordFields from "@/lib/chain-transactions/records/fields";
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

const CURRENCY: Hex = `0x${"0e".repeat(32)}`;
const TOKEN: Hex = `0x${"0f".repeat(32)}`;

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
    });
    expect(kinds(MERGE_TEST_ENTRY)).toEqual({
      from: "identity",
      keepHandle: "yesNo",
      maxUnits: "number",
    });
    // The token picked sets its expiry, so the form never shows it.
    const form = formOf(DELEGATION_TEST_ENTRY);
    expect(form.unfilled).toEqual([]);
    expect(form.fromPick).toEqual(["expiry"]);
  });

  it("never leaves out a bytes field its record shows as text, even one it may leave out", () => {
    // No record shows a bytes field as text yet: the memo, an optional
    // 32 bytes its record hides, is shown as text here.
    const entry = doEntry({
      op: "BALANCE_TRANSFER",
      row: "send",
      slug: "memo-text",
      actor: "wallet",
    });
    expect(formOf(entry).left).toContain("memo");
    const real = recordFields.fieldSpec;
    const spec = jest
      .spyOn(recordFields, "fieldSpec")
      .mockImplementation((field, own) =>
        field.name === "memo" ? { show: "text" } : real(field, own)
      );
    try {
      const form = formOf(entry);
      expect(form.left).not.toContain("memo");
      expect(form.unfilled).toContain("memo");
      expect(form.fields.map((f) => f.name)).not.toContain("memo");
    } finally {
      spec.mockRestore();
    }
  });

  it("takes only $fake6529 in a money field its record builds, as no asset's places are read", () => {
    const send = (fields: Readonly<Record<string, DoField>>) =>
      formOf(
        doEntry({
          op: "BALANCE_TRANSFER",
          row: "send",
          slug: "money-asset",
          actor: "wallet",
          fields: { assetId: { kind: "word" }, ...fields },
        })
      ).fields;
    const fields = send({});
    const amount = fields.find((f) => f.name === "amount");
    expect(amount?.how).toEqual({
      kind: "amount",
      asset: "assetId",
      decimals: { places: 0 },
    });
    expect(amount?.recordMoney).toBe(true);
    const ctx = {
      currency: CURRENCY,
      lookup: () => undefined,
      picks: () => [],
    };
    // $fake6529 keeps its 18 places wherever the asset is the currency.
    expect(
      bodyOf(fields, { assetId: CURRENCY, amount: "2.5" }, ctx).body["amount"]
    ).toBe("2500000000000000000");
    // Another asset's 5 isn't read as 5 base units: the field refuses.
    const other = bodyOf(fields, { assetId: TOKEN, amount: "5" }, ctx);
    expect(other.body["amount"]).toBeUndefined();
    expect(other.problems.get("amount")).toEqual({
      words: "transactions.doScreen.cantFill",
    });
    // An entry that gives the field itself gives its places.
    const own = send({
      amount: { kind: "amount", asset: "assetId", decimals: { places: 6 } },
    });
    expect(own.find((f) => f.name === "amount")?.recordMoney).toBeUndefined();
    expect(
      bodyOf(own, { assetId: TOKEN, amount: "5" }, ctx).body["amount"]
    ).toBe("5000000");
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
    const merge = (slug: string, fields?: Readonly<Record<string, DoField>>) =>
      doEntry({
        op: "IDENTITY_MERGE",
        row: "merge",
        slug,
        actor: "identity",
        ...(fields === undefined ? {} : { fields }),
      });
    expect(formOf(merge("no-pick")).unfilled).toContain("maxUnits");
    // A pick whose items fill nothing leaves the field unfilled.
    const pickOnly = merge("pick-only", {
      from: { kind: "pick", items: () => [] },
    });
    expect(formOf(pickOnly).unfilled).toContain("maxUnits");
    expect(formOf(pickOnly).fromPick).toEqual([]);
    const form = formOf(
      merge("with-fills", {
        from: { kind: "pick", items: () => [], fills: ["maxUnits"] },
      })
    );
    expect(form.unfilled).toEqual([]);
    expect(form.fromPick).toEqual(["maxUnits"]);
    expect(form.fields.map((f) => f.name)).not.toContain("maxUnits");
  });

  it("never shows a field a pick fills, even one its record shows", () => {
    const form = formOf(
      doEntry({
        op: "IDENTITY_MERGE",
        row: "merge",
        slug: "fills-shown",
        actor: "identity",
        fields: {
          from: { kind: "pick", items: () => [], fills: ["keepHandle"] },
        },
      })
    );
    expect(form.fields.map((f) => f.name)).not.toContain("keepHandle");
    expect(form.fromPick).toEqual(["keepHandle"]);
  });

  it("refuses a field a pick fills that the entry fills too, or that sits in a struct", () => {
    const both = formOf(
      doEntry({
        op: "IDENTITY_MERGE",
        row: "merge",
        slug: "fills-both",
        actor: "identity",
        fields: {
          from: { kind: "pick", items: () => [], fills: ["keepHandle"] },
          keepHandle: { kind: "yesNo" },
        },
      })
    );
    expect(both.unfilled).toContain("keepHandle");
    expect(both.fromPick).toEqual([]);
    const nested = formOf(
      doEntry({
        op: "PTDH_GRANT",
        row: "grant",
        slug: "fills-nested",
        actor: "identity",
        fields: {
          scope: {
            kind: "struct",
            fields: {
              flags: { kind: "pick", items: () => [], fills: ["categories"] },
            },
          },
        },
      })
    );
    expect(nested.unfilled).toContain("scope.categories");
  });

  it("can't fill an amount whose asset or places the screen sets itself, or reads after it", () => {
    const send = (slug: string, fields: Readonly<Record<string, DoField>>) =>
      formOf(
        doEntry({
          op: "BALANCE_TRANSFER",
          row: "send",
          slug,
          actor: "wallet",
          fields,
        })
      ).unfilled;
    // An asset typed in is read before the amount.
    expect(send("typed", { assetId: { kind: "word" } })).not.toContain(
      "amount"
    );
    // Fixed, set by the item picked, or shown only when the body says: the
    // body never holds the asset when the amount is read.
    expect(
      send("fixed", { assetId: { kind: "fixed", value: () => TOKEN } })
    ).toContain("amount");
    expect(
      send("picked", {
        recipient: { kind: "pick", items: () => [], fills: ["assetId"] },
      })
    ).toContain("amount");
    expect(
      send("later", {
        assetId: { kind: "word", when: () => true, otherwise: () => TOKEN },
      })
    ).toContain("amount");
    const places = (how: DoField) =>
      send("places", {
        assetId: { kind: "word" },
        amount: {
          kind: "amount",
          asset: "assetId",
          decimals: { field: "recipientKind" },
        },
        recipientKind: how,
      });
    expect(places({ kind: "number" })).not.toContain("amount");
    expect(places({ kind: "fixed", value: () => 2 })).toContain("amount");
  });
});
