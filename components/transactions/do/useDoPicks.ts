"use client";

import { useQueries } from "@tanstack/react-query";

import { publicEnv } from "@/config/env";
import type {
  DoBody,
  DoContext,
  DoFound,
  DoPickItem,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import { pickKey } from "@/lib/chain-transactions/do/picks";
import type { Form, FormField } from "@/lib/chain-transactions/do/form";
import { badBits } from "@/lib/chain-transactions/do/kinds";
import { pickItemsProblems } from "@/lib/chain-transactions/do/pickRules";

import { txKey } from "../useTxBase";

/** Every field of a form, a struct's and a list item's included. */
function allFields(fields: readonly FormField[]): FormField[] {
  return fields.flatMap((field) => [
    field,
    ...allFields(field.fields ?? []),
    ...(field.item === undefined ? [] : allFields([field.item])),
  ]);
}

/** In development, the console names an entry's mistake the field refuses. */
const devError = (text: string): void => {
  if (publicEnv.NODE_ENV !== "production") {
    console.error(text);
  }
};

export interface PickOffers {
  /**
   * The items each pick field offers, by its path ("grantees[].who"); null
   * where the entry's items are its own mistake, so the field offers none.
   */
  readonly items: ReadonlyMap<string, readonly DoPickItem[] | null>;
  /** Each pick's lines about its items as a whole, by its path. */
  readonly notes: ReadonlyMap<string, readonly DoSay[]>;
}

/**
 * What each pick field of an entry's forms offers, by its path; where two
 * forms have a pick at one path, the first form's. The items an entry's
 * read gives are held to pickRules.ts as soon as they are known: an item
 * with no key, a key two items share, or an item of a pick of several
 * that sets other fields is the entry's mistake. That pick offers nothing
 * and its field refuses (picks.ts pickedOf), and the console names
 * the entry, the field and the mistake; so it does for a flags field
 * whose bits aren't each one bit, once.
 */
export function pickOffers(
  slug: string,
  forms: readonly Form[],
  reads: unknown,
  ctx: DoContext
): PickOffers {
  const items = new Map<string, readonly DoPickItem[] | null>();
  const notes = new Map<string, readonly DoSay[]>();
  for (const field of forms.flatMap((form) => allFields(form.fields))) {
    const { how } = field;
    if (how.kind === "flags" && badBits(how.bits)) {
      devError(
        `/transactions/do/${slug}: the bits of "${field.path}" aren't one bit each, once`
      );
    }
    if (how.kind !== "pick" || items.has(field.path)) {
      continue;
    }
    const offered = how.items(reads, ctx);
    const problems = pickItemsProblems(offered, how.many);
    if (problems.length > 0) {
      devError(
        `/transactions/do/${slug}: the items of the pick "${field.path}" can't be offered: ${problems.join("; ")}`
      );
    }
    items.set(field.path, problems.length > 0 ? null : offered);
    notes.set(field.path, how.notes?.(reads, ctx) ?? []);
  }
  return { items, notes };
}

/** What the picks' own reads found, and whether each is in. */
export interface PickFound {
  readonly found: DoFound;
  /** Whether every read of an item picked is in. */
  readonly ready: boolean;
  /** Whether one failed; the form can't go on until it is read again. */
  readonly failed: boolean;
  readonly retry: () => void;
}

/**
 * The reads of the items picked (entry.ts pick `read`): one per pick at
 * the body's top level that picks one, run once it is picked and again
 * when the pick changes. What they find goes to the entry as `found`.
 */
export function usePickFound(
  slug: string,
  form: Form,
  body: DoBody,
  ctx: DoContext
): PickFound {
  const asked = form.fields.flatMap((field) => {
    const { how } = field;
    const value = body[field.name];
    return how.kind === "pick" &&
      how.read !== undefined &&
      how.many === undefined &&
      value !== undefined
      ? [{ name: field.name, value, read: how.read }]
      : [];
  });
  const results = useQueries({
    queries: asked.map(({ name, value, read }) => ({
      queryKey: txKey("do-found", slug, name, pickKey(value), ctx.wallet),
      queryFn: ({ signal }: { readonly signal: AbortSignal }) =>
        read(value, { ...ctx, signal }),
      staleTime: 15_000,
      retry: 1,
    })),
  });
  const found: Record<string, unknown> = {};
  asked.forEach(({ name }, i) => {
    const result = results[i];
    if (result?.isSuccess === true) {
      found[name] = result.data;
    }
  });
  return {
    found,
    ready: results.every((result) => result.isSuccess),
    failed: results.some((result) => result.isError),
    retry: () => {
      for (const result of results) {
        if (result.isError) {
          void result.refetch();
        }
      }
    },
  };
}
