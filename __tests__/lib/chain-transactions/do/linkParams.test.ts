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

const REFUSED = { words: "transactions.doLink.refused" };

describe("a link to a /transactions/do screen", () => {
  it("never brings a name the entry doesn't declare to its reads", async () => {
    const seen: Seen = {};
    // Names every object has by inheritance are no entry's own either.
    const start = await entryStart(
      offerEntry(seen),
      new URLSearchParams(
        `work=${WORK}&handle=someone&admin=1&toString=1&constructor=1&__proto__=1`
      ),
      BASE
    );
    expect(seen.reads).toEqual({ work: WORK });
    expect("ctx" in start && start.ctx.params).toEqual({ work: WORK });
  });

  it("with a value its check refuses, gives the screen's words, which repeat nothing from the link, and reads nothing", async () => {
    const seen: Seen = {};
    for (const query of [
      "work=0x12",
      `work=${WORK.toUpperCase()}`,
      `work=${WORK}&work=${WORK}`,
    ]) {
      await expect(
        entryStart(offerEntry(seen), new URLSearchParams(query), BASE)
      ).resolves.toEqual({ refused: REFUSED });
    }
    expect(seen).toEqual({});
  });

  it("is refused where its check throws, as where it refuses, or passes anything but true", () => {
    const throwing = {
      query: {
        work: (value: string): boolean => {
          throw new Error(`can't check ${value}`);
        },
      },
    };
    const loose = { query: { work: (value: string) => value as never } };
    for (const entry of [throwing, loose]) {
      expect(linkParams(entry, new URLSearchParams(`work=${WORK}`))).toEqual({
        refused: REFUSED,
      });
    }
    // A link without the name runs no check at all.
    expect(linkParams(throwing, new URLSearchParams("other=1"))).toEqual({
      params: {},
    });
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

  it("rejects a preset with a bad transaction code before any read", async () => {
    const reads = jest.fn(() => Promise.resolve(null));
    const entry = doEntry({
      op: "PTDH_GRANT",
      row: "grant",
      slug: "grant",
      actor: "identity",
      query: { code: () => true },
      fields: {
        rules: {
          kind: "list",
          item: { kind: "struct", fields: { codes: { kind: "ops" } } },
        },
      },
      reads,
      preset: (params: DoParams) => ({
        rules: [{ codes: [1, params["code"]] }],
      }),
    });
    for (const query of ["code=bad", "code=65536", "code=-1"]) {
      await expect(
        entryStart(entry, new URLSearchParams(query), BASE)
      ).resolves.toEqual({ refused: REFUSED });
    }
    expect(reads).not.toHaveBeenCalled();
    await expect(
      entryStart(entry, new URLSearchParams("code=65535"), BASE)
    ).resolves.toMatchObject({
      values: { rules: [{ codes: [1, "65535"] }] },
    });
    expect(reads).toHaveBeenCalledTimes(1);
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
    for (const query of ["mode=4", "mode=7"]) {
      await expect(start(query)).resolves.toEqual({ refused: REFUSED });
    }
    // With no params, the preset's value came from the entry alone: the
    // entry's mistake, never the link's.
    await expect(start("")).resolves.toEqual({
      problems: [
        "preset gives scope.flags a flag it doesn't offer, or no whole number",
      ],
    });
    expect(reads).toHaveBeenCalledTimes(1);
  });

  it("starts the form from the entry's prefill, its starting form's over it, and the link's preset over both", async () => {
    const entry = doEntry({
      op: "HANDLE_RELEASE",
      row: "release",
      slug: "offer-version",
      actor: "identity",
      query: { work: isWork },
      reads: () => Promise.resolve(null),
      prefill: () => ({ handle: "entry", note: "entry", kept: "entry" }),
      preset: (params: DoParams) => ({ handle: params["work"] ?? "" }),
      forms: [
        {
          op: "HANDLE_RELEASE",
          say: { words: "transactions.groups.assets" },
          prefill: () => ({ handle: "form", note: "form", extra: "form" }),
        },
        {
          op: "HANDLE_CLAIM",
          say: { words: "transactions.groups.assets" },
          prefill: () => ({ other: "not the starting form" }),
        },
      ],
    });
    const start = await entryStart(
      entry,
      new URLSearchParams(`work=${WORK}`),
      BASE
    );
    expect("values" in start && start.values).toEqual({
      handle: WORK,
      note: "form",
      kept: "entry",
      extra: "form",
    });
  });
});
