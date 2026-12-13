"use client";

import { useQueries } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { Hex } from "viem";

import { publicEnv } from "@/config/env";
import { useMinuteClock } from "@/hooks/device-signing/useMinuteClock";
import type { SupportedLocale } from "@/i18n/locales";
import {
  doAsk,
  othersSign,
  type SignerPicks,
} from "@/lib/chain-transactions/do/doAsk";
import type {
  DoBody,
  DoContext,
  DoEntry,
  DoFound,
  DoPickItem,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import {
  bodyOf,
  pickKey,
  sharedKey,
  type Typed,
} from "@/lib/chain-transactions/do/fieldValues";
import type { Form, FormField } from "@/lib/chain-transactions/do/form";
import { actorOf } from "@/lib/chain-transactions/do/forms";
import { badBits } from "@/lib/chain-transactions/do/kinds";
import { typedFrom } from "@/lib/chain-transactions/do/typedOf";
import type { Cover, OpsFacts } from "@/lib/chain-transactions/reads";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";

import { txKey, useAccountLookups } from "../useTxBase";

import type { FieldEnv } from "./DoFieldInput";
import { DO_FORM, useDoQuote, type DoPhase } from "./doFlow";
import { accountTexts, opChoices, pathOf } from "./doFormParts";

/** Every field of the form, a struct's and a list item's included. */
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

interface PickOffers {
  /** The items each pick field offers, by its path ("grantees[].who"). */
  readonly items: ReadonlyMap<string, readonly DoPickItem[]>;
  /** Each pick's lines about its items as a whole, by its path. */
  readonly notes: ReadonlyMap<string, readonly DoSay[]>;
}

/**
 * What each pick field offers. Two items sharing a key, or a flags field
 * whose bits aren't each one bit once, is the entry's mistake: the field
 * refuses (fieldValues.ts), and the console names it.
 */
function pickOffers(
  slug: string,
  form: Form,
  reads: unknown,
  ctx: DoContext
): PickOffers {
  const items = new Map<string, readonly DoPickItem[]>();
  const notes = new Map<string, readonly DoSay[]>();
  for (const field of allFields(form.fields)) {
    const { how } = field;
    if (how.kind === "flags" && badBits(how.bits)) {
      devError(
        `/transactions/do/${slug}: the bits of "${field.path}" aren't one bit each, once`
      );
    }
    if (how.kind !== "pick") {
      continue;
    }
    const offered = how.items(reads, ctx);
    const shared = sharedKey(offered);
    if (shared !== null) {
      devError(
        `/transactions/do/${slug}: two items of the pick "${field.path}" share the key ${shared}`
      );
    }
    items.set(field.path, offered);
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
function usePickFound(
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

/** The values the form starts with: the entry's prefill, then the link's. */
const startValues = (
  entry: DoEntry,
  reads: unknown,
  ctx: DoContext
): DoBody => ({
  ...entry.prefill?.(reads, ctx),
  ...entry.preset?.(ctx.params),
});

/**
 * The state of a /transactions/do form: what is typed, the body read from
 * it (fieldValues.ts bodyOf), what the picks' reads found, the entry's
 * guard and notes, the wallets picked to sign, the ask, its fee, and the
 * step the form is at.
 */
export function useDoForm(input: {
  readonly locale: SupportedLocale;
  readonly entry: DoEntry;
  readonly rowId: string;
  readonly form: Form;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly facts: OpsFacts;
  readonly connected: Hex | null;
}) {
  const { locale, entry, form, reads, ctx, facts, connected } = input;
  const now = useMinuteClock();
  const currency = facts.currencyAsset;
  const { codec } = SIGNED_OPS[entry.op];
  const offers = useMemo(
    () => pickOffers(entry.slug, form, reads, ctx),
    [entry.slug, form, reads, ctx]
  );
  const picksAt = (path: string) => offers.items.get(path) ?? [];
  const back = { currency, picks: picksAt };
  // The form starts from the first read only: a read that refreshes
  // changes what the picks offer, never what the person has typed.
  const [typed, setTyped] = useState<Readonly<Record<string, Typed>>>(() =>
    typedFrom(form.fields, startValues(entry, reads, ctx), back)
  );
  const [phase, setPhase] = useState<DoPhase>(DO_FORM);
  const [signerPicks, setSignerPicks] = useState<SignerPicks>({});
  const answers = useAccountLookups(accountTexts(form.fields, typed));
  const lookup = (text: string) => answers.get(text.trim());

  const reading = bodyOf(form.fields, typed, {
    currency,
    lookup,
    picks: (at) => picksAt(pathOf(at)),
  });
  const found = usePickFound(entry.slug, form, reading.body, ctx);
  const filled =
    reading.problems.size === 0 &&
    reading.waiting.length === 0 &&
    reading.empty.length === 0;
  const complete = filled && found.ready;
  const guard = complete
    ? (entry.guard?.(reading.body, reads, ctx, found.found) ?? null)
    : null;
  const notes = entry.notes?.(reading.body, reads, ctx, found.found) ?? [];
  const signs = connected !== null && connected === ctx.wallet;
  const makeAsk = (cover: Cover | null) =>
    doAsk({
      entry,
      form,
      body: reading.body,
      sets: reading.sets,
      reads,
      ctx,
      found: found.found,
      picks: signerPicks,
      cover,
    });
  const own = complete && guard === null && signs ? makeAsk(null) : null;
  // A change another key signs too waits until the page collects every
  // signature: it is shown, signers and all, but no fee is asked for.
  const othersToo = own !== null && "ask" in own && othersSign(own.ask);
  const shownAsk = own !== null && "ask" in own && !othersToo ? own.ask : null;
  const actor = complete
    ? actorOf(entry, reading.body, reads, ctx, found.found)
    : null;
  const fee = useDoQuote({
    key: shownAsk === null ? null : pickKey(shownAsk),
    makeAsk,
    wallet: connected,
    opType: codec.opType,
    sponsorable: actor === "wallet",
    now,
  });

  // Any change to the form goes back to it, and clears the wallets picked
  // to sign, which the body decides.
  const edit = (change: () => void) => {
    change();
    setSignerPicks({});
    setPhase(DO_FORM);
  };
  // A pick's sets for fields the form shows are typed in, where the person
  // sees them; the rest come from the item picked each time the body is
  // read (bodyOf `sets`).
  const onPick = (field: FormField, item: DoPickItem) => {
    const given = item.sets ?? {};
    edit(() =>
      setTyped((prev) => ({
        ...prev,
        ...typedFrom(
          form.fields.filter((f) => f.name !== field.name),
          given,
          back,
          { ...reading.body, ...given }
        ),
      }))
    );
  };
  const ops = useMemo(() => opChoices(locale, facts), [locale, facts]);
  const env: FieldEnv = {
    locale,
    busy: phase.kind !== "form" && phase.kind !== "error",
    rowId: input.rowId,
    problems: reading.problems,
    waiting: new Set(reading.waiting),
    hidden: new Set(reading.hidden),
    picks: (at) => picksAt(pathOf(at)),
    pickNotes: (at) => offers.notes.get(pathOf(at)) ?? [],
    ops,
    lookup,
    onPick,
  };
  return {
    codec,
    typed,
    setTyped,
    edit,
    phase,
    setPhase,
    signerPicks,
    setSignerPicks,
    reading,
    found,
    complete,
    guard,
    notes,
    own,
    othersToo,
    shownAsk,
    fee,
    env,
  };
}
