import "@/i18n/namespaces/transactions";

import type {
  DoBody,
  DoContext,
  DoEntry,
  DoField,
  DoParams,
  DoSay,
} from "./entry";
import { flagsTicked } from "./pickRules";

/**
 * A link's values as a /transactions/do screen takes them: the names its
 * entry declares (`DoEntry.query`), each passed by its own check, and
 * nothing else. The screen reads the address's query and starts from
 * `entryStart`, so the link is checked before any read, and the entry's
 * reads, guard and preset see only what passed (`ctx.params`).
 */

/** The params a link gives, or why the screen stops before its reads. */
type LinkParams = { readonly params: DoParams } | { readonly refused: DoSay };

/** The link's refusal: the screen's words, which name nothing from it. */
const REFUSED: { readonly refused: DoSay } = {
  refused: { words: "transactions.doLink.refused" },
};

/** Whether `check` passes `value`: true alone passes; a throw refuses. */
function passes(check: (value: string) => boolean, value: string): boolean {
  try {
    return check(value) === true;
  } catch {
    return false;
  }
}

/**
 * The link's values for `entry`: each name it declares, with the value
 * its check passes. A name it doesn't declare is dropped, unread. A
 * declared name whose value its check refuses or throws on, or that the
 * link gives twice, refuses the whole link: the screen shows these words
 * and runs no read with any of it.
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
    if (passed.has(name) || !passes(check, value)) {
      return REFUSED;
    }
    passed.set(name, value);
  }
  return { params: Object.freeze(Object.fromEntries(passed)) };
}

/**
 * What a screen starts from: its context with the link's params, the
 * entry's reads, and the form's first values (the entry's `prefill`'s,
 * the starting form's `prefill`'s over them, then `preset`'s over both,
 * which the screen reads as it reads what is typed); or the link's
 * refusal, with nothing read; or, with nothing read either, the entry's
 * own mistakes, which the screen shows as the entry's, never the
 * person's.
 */
type EntryStart =
  | { readonly refused: DoSay }
  | { readonly problems: readonly string[] }
  | {
      readonly ctx: DoContext;
      readonly reads: unknown;
      readonly values: DoBody;
    };

type Fields = Readonly<Record<string, DoField>>;

/**
 * The first field, at any depth of `fields`, whose value in `values` is a
 * flags value that ticks a bit the field doesn't offer, or isn't a whole
 * number (pickRules.ts `flagsTicked`); null where every one is good.
 */
function badFlags(fields: Fields, values: unknown): string | null {
  if (typeof values !== "object" || values === null) {
    return null;
  }
  for (const [name, field] of Object.entries(fields)) {
    if (Object.hasOwn(values, name)) {
      const bad = badFlag(field, (values as DoBody)[name]);
      if (bad !== null) {
        return bad === "" ? name : `${name}.${bad}`;
      }
    }
  }
  return null;
}

/** As badFlags, for one field's value: "" where the field itself is bad. */
function badFlag(field: DoField, value: unknown): string | null {
  if (field.kind === "flags") {
    return flagsTicked(field.bits, value) === null ? "" : null;
  }
  if (field.kind === "struct") {
    return badFlags(field.fields, value);
  }
  if (field.kind === "list" && Array.isArray(value)) {
    const { item } = field;
    return (
      value
        .map((one: unknown) => badFlag(item, one))
        .find((bad) => bad !== null) ?? null
    );
  }
  return null;
}

/**
 * The start of `entry`'s screen at an address whose query is `query`.
 * `preset` reads only the link's params, so it runs before the reads: a
 * flags value it gives that ticks a bit the field doesn't offer refuses
 * the link, as a value its check refuses does, and nothing is read. With
 * no params, the value came from the entry alone, so it is the entry's
 * mistake, never the link's.
 */
export async function entryStart(
  entry: DoEntry,
  query: Iterable<readonly [string, string]>,
  base: Omit<DoContext, "params">
): Promise<EntryStart> {
  const link = linkParams(entry, query);
  if ("refused" in link) {
    return link;
  }
  const preset = entry.preset?.(link.params) ?? {};
  const start = entry.forms?.find((form) => form.op === entry.op);
  const bad = badFlags({ ...entry.fields, ...start?.fields }, preset);
  if (bad !== null) {
    return Object.keys(link.params).length > 0
      ? REFUSED
      : {
          problems: [
            `preset gives ${bad} a flag it doesn't offer, or no whole number`,
          ],
        };
  }
  const ctx: DoContext = { ...base, params: link.params };
  const reads = entry.reads === undefined ? undefined : await entry.reads(ctx);
  return {
    ctx,
    reads,
    values: {
      ...entry.prefill?.(reads, ctx),
      ...start?.prefill?.(reads, ctx),
      ...preset,
    },
  };
}
