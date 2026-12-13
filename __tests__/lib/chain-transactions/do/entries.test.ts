/**
 * @jest-environment node
 */
import type { CeType } from "@/lib/chain/codec/schema";
import { DO_ENTRIES } from "@/lib/chain-transactions/do/entries";
import {
  doEntry,
  type DoEntry,
  type DoField,
} from "@/lib/chain-transactions/do/entry";
import { offeredGroups, type RowWhere } from "@/lib/chain-transactions/rows";
import {
  SIGNED_OPS,
  type SignedOpName,
} from "@/lib/chain-transactions/signedOps";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * The /transactions/do screens' entries (lib/chain-transactions/do): each
 * signs an operation the page signs, has an address of its own, asks for a
 * lane its operation waits in, names only fields its body has, down to a
 * nested struct's, names only signature roles its operation takes, and
 * has a row on the Transactions page (rows.ts) that opens its address. A
 * lane a function gives, and the fields a pick sets, are checked when the
 * screen runs: neither can be read here.
 */

/** A row as entryProblems reads it: its operation, and where it leads. */
interface RowLink {
  readonly op: string;
  readonly where: RowWhere;
}

/** Every row of the Transactions page, for every operation it could list. */
const PAGE_ROWS: readonly RowLink[] = offeredGroups(
  new Set([
    ...CHAIN_OPS.map((op) => op.name),
    ...Object.values(SIGNED_OPS).map((op) => op.codec.name),
  ]),
  true
).flatMap((group) => group.rows);

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * The roles of the signatures after entry 0 an entry may name (chain-tx
 * header.rs), and the one operation each is for; null for any.
 */
const ROLES: Readonly<Record<number, SignedOpName | null>> = {
  2: null,
  4: "IDENTITY_JOIN",
  5: "IDENTITY_MERGE",
};

/** Problems with the field at `path`, filled as `field`, of codec `type`. */
function fieldProblems(
  slug: string,
  path: string,
  field: DoField,
  type: CeType
): string[] {
  const inner = type.kind === "optional" ? type.inner : type;
  if (field.kind === "struct") {
    if (inner.kind !== "struct") {
      return [`${slug}: ${path} isn't a struct`];
    }
    const types = new Map(inner.fields);
    return Object.entries(field.fields).flatMap(([name, f]) => {
      const t = types.get(name);
      return t === undefined
        ? [`${slug}: no field ${path}.${name}`]
        : fieldProblems(slug, `${path}.${name}`, f, t);
    });
  }
  if (field.kind === "list") {
    return inner.kind === "list" || inner.kind === "set"
      ? fieldProblems(slug, `${path}[]`, field.item, inner.item)
      : [`${slug}: ${path} isn't a list`];
  }
  return [];
}

function entryProblems(
  entries: readonly DoEntry[],
  rows: readonly RowLink[] = PAGE_ROWS
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!Object.hasOwn(SIGNED_OPS, entry.op)) {
      problems.push(`${entry.slug}: signs ${entry.op}, which the page doesn't`);
      continue;
    }
    const { codec, lanes } = SIGNED_OPS[entry.op];
    if (!SLUG.test(entry.slug)) {
      problems.push(`${entry.slug}: isn't a slug`);
    }
    if (seen.has(entry.slug)) {
      problems.push(`${entry.slug}: twice`);
    }
    seen.add(entry.slug);
    const lane = entry.lane ?? 0;
    if (typeof lane === "number" && !lanes.includes(lane)) {
      problems.push(`${entry.slug}: lane ${lane}`);
    }
    const body = new Map(codec.body.fields);
    for (const [name, field] of Object.entries(entry.fields ?? {})) {
      const type = body.get(name);
      problems.push(
        ...(type === undefined
          ? [`${entry.slug}: no field ${name}`]
          : fieldProblems(entry.slug, name, field, type))
      );
    }
    for (const { role } of entry.signers ?? []) {
      const op = ROLES[role];
      if (op === undefined || (op !== null && op !== entry.op)) {
        problems.push(`${entry.slug}: signer role ${role}`);
      }
    }
    const href = `/transactions/do/${entry.slug}`;
    const opens = rows.some(
      (row) =>
        row.op === codec.name &&
        row.where.kind === "screen" &&
        row.where.href === href
    );
    if (!opens) {
      problems.push(`${entry.slug}: no row of ${codec.name} opens ${href}`);
    }
  }
  return problems;
}

/** A row of each entry's operation that opens it, but for `but`'s. */
const rowsFor = (
  entries: readonly DoEntry[],
  but: readonly string[] = []
): RowLink[] =>
  entries
    .filter((e) => Object.hasOwn(SIGNED_OPS, e.op) && !but.includes(e.slug))
    .map(
      (e): RowLink => ({
        op: SIGNED_OPS[e.op].codec.name,
        where: { kind: "screen", href: `/transactions/do/${e.slug}` },
      })
    );

describe("the /transactions/do entries", () => {
  it("each sign an operation the page signs, at an address of its own", () => {
    expect(entryProblems(DO_ENTRIES)).toEqual([]);
  });

  it("are refused for each of those mistakes", () => {
    const release = (over: Partial<DoEntry>): DoEntry =>
      doEntry({
        op: "HANDLE_RELEASE",
        row: "release",
        slug: "release-handle",
        actor: "identity",
        ...over,
      });
    const entries = [
      release({}),
      release({ op: "NOT_SIGNED" as SignedOpName, slug: "not-signed" }),
      release({}),
      release({ slug: "Release_Handle" }),
      release({ slug: "release-in-lane-two", lane: 2 }),
      release({
        slug: "release-other-field",
        fields: { handle: { kind: "text" } },
      }),
      release({
        slug: "release-cosigned",
        signers: [
          { role: 2, words: "transactions.groups.money", wallets: () => [] },
        ],
      }),
      release({
        slug: "release-joined",
        signers: [
          { role: 4, words: "transactions.groups.money", wallets: () => [] },
        ],
      }),
      release({ slug: "release-linked-out" }),
      release({ slug: "release-other-row" }),
    ];
    const rows: RowLink[] = [
      ...rowsFor(entries, ["release-linked-out", "release-other-row"]),
      {
        op: "HANDLE_RELEASE",
        where: { kind: "link", href: "/transactions/do/release-linked-out" },
      },
      {
        op: "HANDLE_CLAIM",
        where: { kind: "screen", href: "/transactions/do/release-other-row" },
      },
    ];
    expect(entryProblems(entries, rows)).toEqual([
      "not-signed: signs NOT_SIGNED, which the page doesn't",
      "release-handle: twice",
      "Release_Handle: isn't a slug",
      "release-in-lane-two: lane 2",
      "release-other-field: no field handle",
      "release-joined: signer role 4",
      "release-linked-out: no row of HANDLE_RELEASE opens /transactions/do/release-linked-out",
      "release-other-row: no row of HANDLE_RELEASE opens /transactions/do/release-other-row",
    ]);
  });

  it("are checked down to a nested struct's fields, and a lane the body gives waits for the screen", () => {
    const grant = (over: Partial<DoEntry>): DoEntry =>
      doEntry({
        op: "PTDH_GRANT",
        row: "grant",
        slug: "grant",
        actor: "identity",
        lane: () => 7,
        ...over,
      });
    const scope = {
      kind: "struct",
      fields: {
        flags: { kind: "number" },
        categories: { kind: "list", item: { kind: "text" } },
      },
    } as const;
    const grantees = {
      kind: "list",
      item: {
        kind: "struct",
        fields: { kind: { kind: "number" }, id: { kind: "identity" } },
      },
    } as const;
    const entries = [
      grant({ fields: { scope, grantees } }),
      grant({
        slug: "grant-scope-extra",
        fields: {
          scope: { ...scope, fields: { extra: { kind: "text" } } },
        },
      }),
      grant({
        slug: "grant-grantee-extra",
        fields: {
          grantees: {
            kind: "list",
            item: { kind: "struct", fields: { who: { kind: "identity" } } },
          },
        },
      }),
      grant({ slug: "grant-day-struct", fields: { endDay: scope } }),
      grant({ slug: "grant-scope-list", fields: { scope: grantees } }),
      grant({
        slug: "grant-merged",
        signers: [
          { role: 5, words: "transactions.groups.money", wallets: () => [] },
        ],
      }),
    ];
    expect(entryProblems(entries, rowsFor(entries))).toEqual([
      "grant-scope-extra: no field scope.extra",
      "grant-grantee-extra: no field grantees[].who",
      "grant-day-struct: endDay isn't a struct",
      "grant-scope-list: scope isn't a list",
      "grant-merged: signer role 5",
    ]);
  });
});
