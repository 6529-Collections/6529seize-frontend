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
import {
  SIGNED_OPS,
  type SignedOpName,
} from "@/lib/chain-transactions/signedOps";

/**
 * The /transactions/do screens' entries (lib/chain-transactions/do): each
 * signs an operation the page signs, has an address of its own, asks for a
 * lane its operation waits in, names only fields its body has, down to a
 * nested struct's, and names only signature roles its operation takes. A
 * lane a function gives, and the fields a pick sets, are checked when the
 * screen runs: neither can be read here.
 */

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

function entryProblems(entries: readonly DoEntry[]): string[] {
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
  }
  return problems;
}

describe("the /transactions/do entries", () => {
  it("each sign an operation the page signs, at an address of its own", () => {
    expect(entryProblems(DO_ENTRIES)).toEqual([]);
  });

  it("are refused for each of those mistakes", () => {
    const release = (over: Partial<DoEntry>): DoEntry =>
      doEntry({
        op: "HANDLE_RELEASE",
        slug: "release-handle",
        actor: "identity",
        ...over,
      });
    expect(
      entryProblems([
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
      ])
    ).toEqual([
      "not-signed: signs NOT_SIGNED, which the page doesn't",
      "release-handle: twice",
      "Release_Handle: isn't a slug",
      "release-in-lane-two: lane 2",
      "release-other-field: no field handle",
      "release-joined: signer role 4",
    ]);
  });

  it("are checked down to a nested struct's fields, and a lane the body gives waits for the screen", () => {
    const grant = (over: Partial<DoEntry>): DoEntry =>
      doEntry({
        op: "PTDH_GRANT",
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
    expect(
      entryProblems([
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
      ])
    ).toEqual([
      "grant-scope-extra: no field scope.extra",
      "grant-grantee-extra: no field grantees[].who",
      "grant-day-struct: endDay isn't a struct",
      "grant-scope-list: scope isn't a list",
      "grant-merged: signer role 5",
    ]);
  });
});
