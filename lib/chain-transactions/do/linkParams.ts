import type { DoBody, DoContext, DoEntry, DoParams, DoSay } from "./entry";

/**
 * A link's values as a /transactions/do screen takes them: the names its
 * entry declares (`DoEntry.query`), each passed by its own check, and
 * nothing else. The screen reads the address's query and starts from
 * `entryStart`, so the link is checked before any read, and the entry's
 * reads, guard and preset see only what passed (`ctx.params`).
 */

/** The params a link gives, or why the screen stops before its reads. */
type LinkParams = { readonly params: DoParams } | { readonly refused: DoSay };

/**
 * The link's values for `entry`: each name it declares, with the value
 * its check passes. A name it doesn't declare is dropped, unread. A
 * declared name whose value its check refuses, or that the link gives
 * twice, refuses the whole link: the screen shows these words and runs no
 * read with any of it.
 */
export function linkParams(
  entry: Pick<DoEntry, "query">,
  query: Iterable<readonly [string, string]>
): LinkParams {
  const checks = entry.query ?? {};
  const passed = new Map<string, string>();
  for (const [name, value] of query) {
    const check = Object.hasOwn(checks, name) ? checks[name] : undefined;
    if (check === undefined) {
      continue;
    }
    if (passed.has(name) || !check(value)) {
      return {
        refused: { words: "transactions.doLink.refused", values: { name } },
      };
    }
    passed.set(name, value);
  }
  return { params: Object.freeze(Object.fromEntries(passed)) };
}

/**
 * What a screen starts from: its context with the link's params, the
 * entry's reads, and the form's first values (`prefill`'s, then
 * `preset`'s over them, which the screen reads as it reads what is
 * typed); or the link's refusal, with nothing read.
 */
type EntryStart =
  | { readonly refused: DoSay }
  | {
      readonly ctx: DoContext;
      readonly reads: unknown;
      readonly values: DoBody;
    };

/** The start of `entry`'s screen at an address whose query is `query`. */
export async function entryStart(
  entry: DoEntry,
  query: Iterable<readonly [string, string]>,
  base: Omit<DoContext, "params">
): Promise<EntryStart> {
  const link = linkParams(entry, query);
  if ("refused" in link) {
    return link;
  }
  const ctx: DoContext = { ...base, params: link.params };
  const reads = entry.reads === undefined ? undefined : await entry.reads(ctx);
  return {
    ctx,
    reads,
    values: { ...entry.prefill?.(reads, ctx), ...entry.preset?.(link.params) },
  };
}
