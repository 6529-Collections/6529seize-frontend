/**
 * @jest-environment node
 */
import {
  typedForChoice,
  typedForSwitch,
} from "@/components/transactions/do/doFormParts";
import type { MessageKey } from "@/i18n/messages";
import { list, struct, u32 } from "@/lib/chain/codec/schema";
import type { DoField } from "@/lib/chain-transactions/do/entry";
import type { FormField } from "@/lib/chain-transactions/do/form";

/**
 * What stays typed when the form changes (doFormParts.ts): a form the
 * person chooses keeps no pick or file field of the form left, shared or
 * not; a form the chain switches to drops only the picks of fields
 * neither it nor the form first read has.
 */

const field = (
  name: string,
  how: DoField,
  more: Partial<FormField> = {}
): FormField => ({
  name,
  path: name,
  type: u32,
  how,
  label: `transactions.fields.${name}` as MessageKey,
  optional: false,
  ...more,
});

const PICK: DoField = { kind: "pick", items: () => [] };
const FILE: DoField = { kind: "file", read: () => [] };
const TEXT: DoField = { kind: "text" };

const who = field("who", PICK);
const grants = field("grants", FILE);
const note = field("note", TEXT);
const scope = field(
  "scope",
  { kind: "struct", fields: { who: PICK, note: TEXT } },
  {
    type: struct("Scope", [
      ["who", u32],
      ["note", u32],
    ]),
    fields: [field("who", PICK), field("note", TEXT)],
  }
);
const rows = field(
  "rows",
  { kind: "list", item: PICK },
  { type: list(u32, 4), item: field("rows[]", PICK) }
);

describe("typedForChoice", () => {
  it("drops the form's own picks and file fields, and keeps what else is typed", () => {
    expect(
      typedForChoice([who, grants, note], {
        who: "first",
        grants: null,
        note: "hello",
        other: "kept",
      })
    ).toEqual({ note: "hello", other: "kept" });
  });

  it("empties a pick inside a struct or a list row, and keeps the rest of it", () => {
    expect(
      typedForChoice([scope, rows], {
        scope: { who: "first", note: "hello" },
        rows: ["a", "b"],
      })
    ).toEqual({ scope: { who: null, note: "hello" }, rows: [null, null] });
  });
});

describe("typedForSwitch", () => {
  it("clears just the picks inside fields the new form lacks", () => {
    expect(
      typedForSwitch([scope, rows], [[], []], {
        scope: { who: "first", note: "kept" },
        rows: ["first", "second"],
      })
    ).toEqual({ scope: { who: null, note: "kept" }, rows: [null, null] });
  });

  it("drops a pick neither the form now signing nor the form first read has", () => {
    const typed = { who: "first", grants: null, note: "hello" };
    expect(
      typedForSwitch([who, grants, note], [[note], [note]], typed)
    ).toEqual({ note: "hello" });
  });

  it("keeps a pick either form still has, as the one that decided the switch", () => {
    const typed = { who: "first", grants: null, note: "hello" };
    expect(
      typedForSwitch([who, grants, note], [[who], [grants]], typed)
    ).toEqual(typed);
  });
});
