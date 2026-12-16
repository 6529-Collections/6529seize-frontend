/**
 * @jest-environment node
 */
import { DO_ENTRIES } from "@/lib/chain-transactions/do/entries";
import { doEntry, type DoEntry } from "@/lib/chain-transactions/do/entry";
import { doHref, entryBySlug } from "@/lib/chain-transactions/do/entryBySlug";
import {
  offeredGroups,
  type RowWhere,
  type TxRow,
} from "@/lib/chain-transactions/rows";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * Which /transactions/do screen an address opens: the entry that declares
 * the slug, where a row of its operation on the Transactions page opens
 * that address, and none otherwise.
 */

/** Every row of the Transactions page, for every operation it could list. */
const PAGE_ROWS: readonly TxRow[] = offeredGroups(
  new Set([
    ...CHAIN_OPS.map((op) => op.name),
    ...Object.values(SIGNED_OPS).map((op) => op.codec.name),
  ]),
  true
).flatMap((group) => group.rows);

/** The page's row `id` of operation `op`, leading `where`. */
function pageRow(op: string, id: string, where: RowWhere): TxRow {
  const row = PAGE_ROWS.find((item) => item.op === op && item.id === id);
  if (row === undefined) {
    throw new Error(`no row ${id} of ${op}`);
  }
  return { ...row, where };
}

const opens = (slug: string): RowWhere => ({
  kind: "screen",
  href: doHref(slug),
});

const END_DATE = doEntry({
  op: "PTDH_END_SET",
  row: "endDate",
  slug: "change-end-date",
  actor: "identity",
});
const RELEASE = doEntry({
  op: "HANDLE_RELEASE",
  row: "release",
  slug: "release-handle",
  actor: "identity",
});
const ENTRIES: readonly DoEntry[] = [END_DATE, RELEASE];
const END_DATE_ROW = pageRow(
  "PTDH_END_SET",
  "endDate",
  opens("change-end-date")
);

describe("entryBySlug", () => {
  it("finds the entry that declares the slug, with the row that opens it", () => {
    expect(entryBySlug("change-end-date", ENTRIES, [END_DATE_ROW])).toEqual({
      entry: END_DATE,
      row: END_DATE_ROW,
    });
    expect(doHref("change-end-date")).toBe("/transactions/do/change-end-date");
  });

  it("takes only the slug the entry declares, never one made from its row", () => {
    for (const slug of [
      "endDate",
      "end-date",
      "enddate",
      "CHANGE-END-DATE",
      "change-end-date/",
      "change_end_date",
      "",
    ]) {
      expect(entryBySlug(slug, ENTRIES, [END_DATE_ROW])).toBeNull();
    }
  });

  it("finds nothing for a slug no entry declares, an object's own key included", () => {
    for (const slug of ["unknown", "toString", "constructor", "__proto__"]) {
      expect(entryBySlug(slug, ENTRIES, [END_DATE_ROW])).toBeNull();
    }
  });

  it("finds nothing where no row of the entry's operation opens its address", () => {
    const release = (where: RowWhere): TxRow =>
      pageRow("HANDLE_RELEASE", "release", where);
    for (const rows of [
      [],
      [release({ kind: "notYet" })],
      [release({ kind: "validatorApp" })],
      [release({ kind: "link", href: doHref("release-handle") })],
      [release(opens("release-the-handle"))],
      [pageRow("HANDLE_CLAIM", "handle", opens("release-handle"))],
    ]) {
      expect(entryBySlug("release-handle", ENTRIES, rows)).toBeNull();
    }
    expect(
      entryBySlug("release-handle", ENTRIES, [release(opens("release-handle"))])
    ).toEqual({
      entry: RELEASE,
      row: release(opens("release-handle")),
    });
  });

  it("opens every entry the site holds at its own address", () => {
    for (const entry of DO_ENTRIES) {
      expect(entryBySlug(entry.slug)?.entry).toBe(entry);
    }
  });

  it("leaves no row of the Transactions page opening an address with no screen", () => {
    const dead = PAGE_ROWS.flatMap(({ where }) =>
      where.kind === "screen" &&
      where.href.startsWith(doHref("")) &&
      entryBySlug(where.href.slice(doHref("").length)) === null
        ? [where.href]
        : []
    );
    expect(dead).toEqual([]);
  });
});
