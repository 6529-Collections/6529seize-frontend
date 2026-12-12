/**
 * @jest-environment node
 */
import { DO_ENTRIES } from "@/lib/chain-transactions/do/entries";
import { doEntry, type DoEntry } from "@/lib/chain-transactions/do/entry";
import {
  SIGNED_OPS,
  type SignedOpName,
} from "@/lib/chain-transactions/signedOps";

/**
 * The /transactions/do screens' entries (lib/chain-transactions/do): each
 * signs an operation the page signs, has an address of its own, asks for a
 * lane its operation waits in, and names only fields its body has.
 */

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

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
    if (!lanes.includes(entry.lane ?? 0)) {
      problems.push(`${entry.slug}: lane ${entry.lane ?? 0}`);
    }
    const body = new Set(codec.body.fields.map(([name]) => name));
    for (const name of Object.keys(entry.fields ?? {})) {
      if (!body.has(name)) {
        problems.push(`${entry.slug}: no field ${name}`);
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
      ])
    ).toEqual([
      "not-signed: signs NOT_SIGNED, which the page doesn't",
      "release-handle: twice",
      "Release_Handle: isn't a slug",
      "release-in-lane-two: lane 2",
      "release-other-field: no field handle",
    ]);
  });
});
