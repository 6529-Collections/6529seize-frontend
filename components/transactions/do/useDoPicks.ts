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
import type { Form, FormField } from "@/lib/chain-transactions/do/form";
import {
  flagsProblems,
  flagsTicked,
  pickItemsProblems,
  takesFound,
} from "@/lib/chain-transactions/do/pickRules";
import { pickKey } from "@/lib/chain-transactions/do/picks";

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

/**
 * In development, the console names the entry's mistakes in the items a
 * field would offer (pickRules.ts pickItemsProblems): the entry, the
 * field and each mistake. Nothing where there are none.
 */
function devItemsProblems(
  slug: string,
  field: string,
  problems: readonly string[]
): void {
  if (problems.length > 0) {
    devError(
      `/transactions/do/${slug}: the items of ${field} can't be offered: ${problems.join("; ")}`
    );
  }
}

/**
 * The same, for the items a file gave a file field (fileItems.ts, its
 * `problems`): mistakes of the entry's `read`, never of the person's file.
 * The field offers none of them and refuses, as a pick does.
 */
export const devFileProblems = (
  slug: string,
  path: string,
  problems: readonly string[]
): void => devItemsProblems(slug, `the file field "${path}"`, problems);

/**
 * The same, for the entry's own mistakes the screen's start found
 * (linkParams.ts entryStart, its `problems`, such as a preset that ticks
 * a flag its field doesn't offer). The screen shows only that it can't
 * fill in this change, never the person's mistake.
 */
export function devStartProblems(
  slug: string,
  problems: readonly string[]
): void {
  if (problems.length > 0) {
    devError(
      `/transactions/do/${slug}: the screen can't start: ${problems.join("; ")}`
    );
  }
}

/**
 * How many bits a flags field holds: a uint's size (a u8's is 8); none
 * for any other type, so every bit is too large, as kinds.ts flagsOf
 * reads it. The console and the field then agree that it refuses.
 */
const widthOf = (field: FormField): number =>
  field.type.kind === "uint" ? field.type.bits : 0;

/**
 * The flags fields whose starting value (`values`, as linkParams.ts
 * entryStart gives it) ticks a bit the field doesn't offer, or isn't a
 * whole number (pickRules.ts flagsTicked), by path. A link's own values
 * were refused before anything was read, so any here are the entry's
 * prefill's. The field refuses such a value (kinds.ts flagsTyped and
 * flagsOf) rather than start from less than it was given.
 */
export function startFlagsProblems(
  fields: readonly FormField[],
  values: unknown
): string[] {
  if (typeof values !== "object" || values === null) {
    return [];
  }
  return fields.flatMap((field) => {
    const value: unknown = Object.hasOwn(values, field.name)
      ? (values as DoBody)[field.name]
      : undefined;
    return value === undefined ? [] : valueFlagsProblems(field, value);
  });
}

/** As startFlagsProblems, for one field's value. */
function valueFlagsProblems(field: FormField, value: unknown): string[] {
  const { how } = field;
  if (how.kind === "flags") {
    return flagsTicked(how.bits, value) === null ? [field.path] : [];
  }
  if (field.fields !== undefined) {
    return startFlagsProblems(field.fields, value);
  }
  const { item } = field;
  if (item !== undefined && Array.isArray(value)) {
    return value.flatMap((one: unknown) => valueFlagsProblems(item, one));
  }
  return [];
}

/**
 * In development, the console names each flags field the entry's prefill
 * starts with a value the field can't show (startFlagsProblems). The
 * field refuses it as the entry's mistake ("can't fill in"), so nothing
 * is signed with a flag dropped.
 */
export function devStartFlags(
  slug: string,
  fields: readonly FormField[],
  values: DoBody
): void {
  for (const path of startFlagsProblems(fields, values)) {
    devError(
      `/transactions/do/${slug}: the prefill of "${path}" ticks a flag the field doesn't offer`
    );
  }
}

interface PickOffers {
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
 * with no key, a key two items share, an item of a pick of several that
 * sets other fields, or an item that sets a field its field's `fills`
 * doesn't name is the entry's mistake. That pick offers nothing
 * and its field refuses (picks.ts pickedOf), and the console names
 * the entry, the field and the mistake; so it does for a flags field
 * whose bits aren't each one bit, once, that the field's width holds
 * (pickRules.ts flagsProblems).
 */
export function pickOffers(
  slug: string,
  forms: readonly Form[],
  reads: unknown,
  ctx: DoContext
): PickOffers {
  const items = new Map<string, readonly DoPickItem[] | null>();
  const notes = new Map<string, readonly DoSay[]>();
  // The forms' own fields, with no struct or list row above them.
  const top = new Set(forms.flatMap((form) => form.fields));
  for (const field of forms.flatMap((form) => allFields(form.fields))) {
    const { how } = field;
    const bitProblems =
      how.kind === "flags" ? flagsProblems(how.bits, widthOf(field)) : [];
    if (bitProblems.length > 0) {
      devError(
        `/transactions/do/${slug}: the flags of "${field.path}" can't be offered: ${bitProblems.join("; ")}`
      );
    }
    if (how.kind !== "pick" || items.has(field.path)) {
      continue;
    }
    const offered = how.items(reads, ctx);
    const problems = pickItemsProblems(
      offered,
      how.many,
      how.fills ?? [],
      takesFound(how, top.has(field))
    );
    devItemsProblems(slug, `the pick "${field.path}"`, problems);
    items.set(field.path, problems.length > 0 ? null : offered);
    notes.set(field.path, how.notes?.(reads, ctx) ?? []);
  }
  return { items, notes };
}

/** What the picks' own reads found, and whether each is in. */
interface PickFound {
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
 * when the pick changes. What they find goes to the entry as `found`,
 * beside what the items picked carry themselves (`carried`, bodyOf
 * `found`). A pick with its own read takes no carried `found`
 * (pickRules.ts takesFound), so the two never meet under one name.
 */
export function usePickFound(
  slug: string,
  form: Form,
  body: DoBody,
  ctx: DoContext,
  carried: DoFound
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
  const found: Record<string, unknown> = { ...carried };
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
