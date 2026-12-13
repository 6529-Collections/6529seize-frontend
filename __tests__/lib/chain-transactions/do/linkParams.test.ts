/**
 * @jest-environment node
 */
import {
  doEntry,
  type DoContext,
  type DoParams,
} from "@/lib/chain-transactions/do/entry";
import { entryStart, linkParams } from "@/lib/chain-transactions/do/linkParams";

/**
 * A screen opened on one object from a link (/transactions/do/
 * offer-version?work=0x…): only the names its entry declares reach the
 * screen, each checked before anything is read (lib/chain-transactions/do/
 * linkParams.ts). Made-up data: no chain has this work.
 */

const WORK = `0x${"12".repeat(32)}`;
const isWork = (value: string) => /^0x[0-9a-f]{64}$/.test(value);

/** What the entry's reads, guard and preset each saw of the link. */
interface Seen {
  reads?: DoParams;
  guard?: DoParams;
  preset?: DoParams;
}

/** An entry that takes ?work=, and notes what each of its parts sees. */
function offerEntry(seen: Seen) {
  return doEntry({
    op: "HANDLE_RELEASE",
    row: "release",
    slug: "offer-version",
    actor: "identity",
    query: { work: isWork },
    reads: (ctx: DoContext) => {
      seen.reads = ctx.params;
      return Promise.resolve({ title: "made-up work" });
    },
    prefill: () => ({ handle: "from the reads", note: "kept" }),
    preset: (params: DoParams) => {
      seen.preset = params;
      return { handle: params["work"] ?? "" };
    },
    guard: (_body, _reads, ctx) => {
      seen.guard = ctx.params;
      return null;
    },
  });
}

const BASE = {
  wallet: null,
  identity: null,
  signal: new AbortController().signal,
} as const;

describe("a link to a /transactions/do screen", () => {
  it("never brings a name the entry doesn't declare to its reads", async () => {
    const seen: Seen = {};
    const start = await entryStart(
      offerEntry(seen),
      new URLSearchParams(`work=${WORK}&handle=someone&admin=1`),
      BASE
    );
    expect(seen.reads).toEqual({ work: WORK });
    expect("ctx" in start && start.ctx.params).toEqual({ work: WORK });
  });

  it("with a value its check refuses, gives the screen's words and reads nothing", async () => {
    const seen: Seen = {};
    for (const query of [
      "work=0x12",
      `work=${WORK.toUpperCase()}`,
      `work=${WORK}&work=${WORK}`,
    ]) {
      await expect(
        entryStart(offerEntry(seen), new URLSearchParams(query), BASE)
      ).resolves.toEqual({
        refused: {
          words: "transactions.doLink.refused",
          values: { name: "work" },
        },
      });
    }
    expect(seen).toEqual({});
  });

  it("with a value its check passes, reaches the reads, the guard and the preset, over the prefill", async () => {
    const seen: Seen = {};
    const entry = offerEntry(seen);
    const start = await entryStart(
      entry,
      new URLSearchParams(`work=${WORK}`),
      BASE
    );
    if (!("ctx" in start)) {
      throw new Error("the link was refused");
    }
    expect(start.reads).toEqual({ title: "made-up work" });
    expect(start.values).toEqual({ handle: WORK, note: "kept" });
    expect(entry.guard?.(start.values, start.reads, start.ctx, {})).toBeNull();
    expect(seen).toEqual({
      reads: { work: WORK },
      guard: { work: WORK },
      preset: { work: WORK },
    });
  });

  it("gives empty params to an entry that declares no names, and to a link with none", () => {
    expect(linkParams({}, new URLSearchParams(`work=${WORK}`))).toEqual({
      params: {},
    });
    expect(linkParams({ query: { work: isWork } }, [])).toEqual({
      params: {},
    });
    const passed = linkParams(
      { query: { work: isWork } },
      new URLSearchParams(`work=${WORK}`)
    );
    expect("params" in passed && Object.isFrozen(passed.params)).toBe(true);
  });

  it("is refused, before anything is read, where its preset ticks a flag the field doesn't offer", async () => {
    const reads = jest.fn(() => Promise.resolve(null));
    const flags = {
      kind: "flags",
      bits: [
        { value: 1, words: "transactions.groups.assets" },
        { value: 2, words: "transactions.groups.assets" },
      ],
    } as const;
    const entry = doEntry({
      op: "PTDH_GRANT",
      row: "grant",
      slug: "grant",
      actor: "identity",
      query: { mode: (value: string) => /^\d{1,3}$/.test(value) },
      fields: { scope: { kind: "struct", fields: { flags } } },
      reads,
      preset: (params: DoParams) =>
        params["mode"] === undefined
          ? { scope: { flags: 8n } }
          : { scope: { flags: params["mode"] } },
    });
    const start = (query: string) =>
      entryStart(entry, new URLSearchParams(query), BASE);
    await expect(start("mode=3")).resolves.toMatchObject({
      values: { scope: { flags: "3" } },
    });
    expect(reads).toHaveBeenCalledTimes(1);
    for (const [query, name] of [
      ["mode=4", "mode"],
      ["mode=7", "mode"],
      ["", "scope.flags"],
    ]) {
      await expect(start(query ?? "")).resolves.toEqual({
        refused: { words: "transactions.doLink.refused", values: { name } },
      });
    }
    expect(reads).toHaveBeenCalledTimes(1);
  });
});
