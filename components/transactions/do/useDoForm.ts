"use client";

import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { Hex } from "viem";

import { useMinuteClock } from "@/hooks/device-signing/useMinuteClock";
import {
  doAsk,
  othersSign,
  withPickSets,
  type SignerPicks,
} from "@/lib/chain-transactions/do/doAsk";
import type {
  DoBody,
  DoContext,
  DoEntry,
  DoFound,
} from "@/lib/chain-transactions/do/entry";
import {
  bodyOf,
  type BodyReading,
  type Typed,
  type ValueContext,
} from "@/lib/chain-transactions/do/fieldValues";
import { formOf } from "@/lib/chain-transactions/do/form";
import {
  actorOf,
  entryShapes,
  formSigned,
  type EntryShape,
} from "@/lib/chain-transactions/do/forms";
import { pickKey } from "@/lib/chain-transactions/do/picks";
import { typedFrom } from "@/lib/chain-transactions/do/typedOf";
import type { Cover, OpsFacts } from "@/lib/chain-transactions/reads";
import {
  SIGNED_OPS,
  type SignedOpName,
} from "@/lib/chain-transactions/signedOps";

import { useAccountLookups } from "../useTxBase";

import { DO_FORM, useDoQuote, type DoPhase } from "./doFlow";
import {
  accountTexts,
  pathOf,
  typedForChoice,
  typedForSwitch,
} from "./doFormParts";
import { useDoCheck } from "./useDoCheck";
import { devStartFlags, pickOffers, usePickFound } from "./useDoPicks";

/**
 * The values the form starts with: the screen's start (linkParams.ts
 * entryStart: the entry's prefill, then the link's values over it), with
 * the prefill of the entry's own form, where it has one, between the two.
 */
function startValues(
  entry: DoEntry,
  values: DoBody,
  reads: unknown,
  ctx: DoContext
): DoBody {
  const own = entry.forms?.find((form) => form.op === entry.op);
  const prefill = own?.prefill?.(reads, ctx);
  if (prefill === undefined) {
    return values;
  }
  const preset = entry.preset?.(ctx.params) ?? {};
  return {
    ...values,
    ...Object.fromEntries(
      Object.entries(prefill).filter(([name]) => !Object.hasOwn(preset, name))
    ),
  };
}

/** A form of the entry by its operation; null for one it hasn't got. */
function shapeOf(
  shapes: ReadonlyMap<SignedOpName, EntryShape>,
  op: SignedOpName
): EntryShape | null {
  return shapes.get(op) ?? null;
}

/**
 * The form that signs now and the body read from what is typed: the form
 * chosen (or the entry's own) is read first; where the chain decides the
 * form from the body and what the picks found (entry.ts `formOf`), the
 * form it decides is read in its place. `decided` is false while the
 * chain's choice can't be told, or names a form the entry hasn't got.
 *
 * `formOf` is given the first form's body with what the items picked set
 * (doAsk.ts withPickSets), and the entry's guard, notes, check, actor and
 * signers the same for the form that signs (`seen`). Neither has the
 * fixed fields: the change sets them only when it is asked for, from the
 * finished body of the form that signs (doAsk.ts withFixed), while
 * `formOf` is still deciding that form and the notes read the body as it
 * is filled in.
 */
function useDoReading(input: {
  readonly entry: DoEntry;
  readonly shapes: ReadonlyMap<SignedOpName, EntryShape>;
  readonly start: EntryShape;
  readonly chosen: SignedOpName | null;
  readonly typed: Readonly<Record<string, Typed>>;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly values: Omit<ValueContext, "lookup">;
}) {
  const { entry, shapes, start, chosen, typed, reads, ctx, values } = input;
  const firstAccounts = useAccountLookups(
    accountTexts(start.form.fields, typed)
  );
  const first = bodyOf(start.form.fields, typed, {
    ...values,
    lookup: (text) => firstAccounts.get(text.trim()),
  });
  const initial = usePickFound(
    entry.slug,
    start.form.fields,
    first.body,
    ctx,
    first.found
  );
  const firstSeen = withPickSets(start.form, first.body, first.sets);
  const signed = formSigned(entry, chosen, firstSeen, reads, initial.found);
  const decidedShape = signed === null ? null : shapeOf(shapes, signed);
  const shape = decidedShape ?? start;
  // Only the selected form can request extra account and pick reads.
  const extra = shape === start ? [] : shape.form.fields;
  const accounts = useAccountLookups(
    accountTexts(extra, typed).filter((text) => !firstAccounts.has(text))
  );
  const lookup = (text: string) =>
    firstAccounts.get(text.trim()) ?? accounts.get(text.trim());
  const reading =
    shape === start ? first : bodyOf(extra, typed, { ...values, lookup });
  const selected = usePickFound(
    entry.slug,
    extra,
    reading.body,
    ctx,
    reading.found
  );
  const found =
    shape === start
      ? initial
      : {
          found: { ...initial.found, ...selected.found },
          ready: initial.ready && selected.ready,
          failed: initial.failed || selected.failed,
          retry: () => {
            initial.retry();
            selected.retry();
          },
        };
  const seen = withPickSets(shape.form, reading.body, reading.sets);
  return {
    shape,
    reading,
    seen,
    found,
    lookup,
    decided: decidedShape !== null,
  };
}

/**
 * The draft request for the body once it is filled in and the guard has
 * nothing to say, while the connected wallet is the one signed in; and
 * its fee, from a probe draft, sponsored where the wallet acts for
 * itself and an allowance covers it. `makeAsk` makes the request with a
 * sponsorship, so Continue asks for the change the fee line names.
 */
function useDoAsking(input: {
  readonly shape: EntryShape;
  readonly reading: BodyReading;
  readonly seen: DoBody;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly found: DoFound;
  readonly signerPicks: SignerPicks;
  readonly connected: Hex | null;
  readonly ready: boolean;
}) {
  const { shape, reading, reads, ctx, found, connected, ready } = input;
  const now = useMinuteClock();
  const { codec } = SIGNED_OPS[shape.op];
  const signs = connected !== null && connected === ctx.wallet;
  const makeAsk = (cover: Cover | null) =>
    doAsk({
      entry: shape.entry,
      form: shape.form,
      body: reading.body,
      sets: reading.sets,
      reads,
      ctx,
      found,
      picks: input.signerPicks,
      cover,
    });
  const own = ready && signs ? makeAsk(null) : null;
  // A change another key signs too waits until the page collects every
  // signature: it is shown, signers and all, but no fee is asked for.
  const othersToo = own !== null && "ask" in own && othersSign(own.ask);
  const shownAsk = own !== null && "ask" in own && !othersToo ? own.ask : null;
  const actor = ready
    ? actorOf(shape.entry, input.seen, reads, ctx, found)
    : null;
  const fee = useDoQuote({
    key: shownAsk === null ? null : pickKey(shownAsk),
    makeAsk,
    wallet: connected,
    opType: codec.opType,
    sponsorable: actor === "wallet",
    now,
  });
  return { own, othersToo, shownAsk, fee, makeAsk };
}

/**
 * Where the chain switches the form (entry.ts `formOf`), the picks of the
 * form left go where neither the form now signing nor the form first read
 * has their field (typedForSwitch); the pick that decided the switch
 * stays. The switch is seen as the form is read, and what is typed is set
 * in the same render, as React sets state from an earlier render's.
 */
function useChainSwitch(input: {
  readonly entry: DoEntry;
  readonly shapes: ReadonlyMap<SignedOpName, EntryShape>;
  readonly shape: EntryShape;
  readonly start: EntryShape;
  readonly setTyped: Dispatch<SetStateAction<Readonly<Record<string, Typed>>>>;
}): void {
  const { entry, shapes, shape, start, setTyped } = input;
  const [signing, setSigning] = useState(shape.op);
  if (signing === shape.op) {
    return;
  }
  setSigning(shape.op);
  const was = shapeOf(shapes, signing);
  if (entry.formOf !== undefined && was !== null) {
    setTyped((prev) =>
      typedForSwitch(
        was.form.fields,
        [shape.form.fields, start.form.fields],
        prev
      )
    );
  }
}

/**
 * The state of a /transactions/do form: what is typed, the form that
 * signs and the body read from it (fieldValues.ts bodyOf), what the
 * picks' reads found, the entry's guard, notes and check, the wallets
 * picked to sign, the ask, its fee, and the step the form is at.
 */
export function useDoForm(input: {
  readonly entry: DoEntry;
  readonly reads: unknown;
  readonly ctx: DoContext;
  /** The values the form starts with (linkParams.ts entryStart). */
  readonly values: DoBody;
  readonly facts: OpsFacts;
  readonly connected: Hex | null;
}) {
  const { entry, reads, ctx, facts, connected } = input;
  const currency = facts.currencyAsset;
  const shapes = useMemo(() => entryShapes(entry), [entry]);
  const offers = useMemo(
    () =>
      pickOffers(
        entry.slug,
        [...shapes.values()].map((shape) => shape.form),
        reads,
        ctx
      ),
    [entry.slug, shapes, reads, ctx]
  );
  // A path with no pick offers nothing; a pick the entry got wrong, null.
  const picksAt = (path: string) => {
    const items = offers.items.get(path);
    return items === undefined ? [] : items;
  };
  const back = { currency, picks: picksAt };
  // entryShapes always holds the entry's own operation.
  const base = shapeOf(shapes, entry.op) ?? {
    op: entry.op,
    entry,
    form: formOf(entry),
  };
  const [chosen, setChosen] = useState<SignedOpName | null>(null);
  // The form starts from the first read only: a read that refreshes
  // changes what the picks offer, never what the person has typed.
  const [first] = useState(() => startValues(entry, input.values, reads, ctx));
  const [typed, setTyped] = useState<Readonly<Record<string, Typed>>>(() =>
    typedFrom(base.form.fields, first, back)
  );
  useEffect(() => {
    devStartFlags(entry.slug, base.form.fields, first);
  }, [entry.slug, base.form.fields, first]);
  const [phase, setPhase] = useState<DoPhase>(DO_FORM);
  const [signerPicks, setSignerPicks] = useState<SignerPicks>({});
  const start = (chosen === null ? null : shapeOf(shapes, chosen)) ?? base;
  const { shape, reading, seen, found, lookup, decided } = useDoReading({
    entry,
    shapes,
    start,
    chosen,
    typed,
    reads,
    ctx,
    values: { currency, picks: (at) => picksAt(pathOf(at)) },
  });
  useChainSwitch({ entry, shapes, shape, start, setTyped });
  const current = shape.entry;
  const { form } = shape;
  const { codec } = SIGNED_OPS[current.op];
  const filled =
    reading.problems.size === 0 &&
    reading.waiting.length === 0 &&
    reading.empty.length === 0;
  const complete = filled && found.ready && decided;
  const guard = complete
    ? (current.guard?.(seen, reads, ctx, found.found) ?? null)
    : null;
  const notes = current.notes?.(seen, reads, ctx, found.found) ?? [];
  const check = useDoCheck({
    entry: current,
    body: seen,
    reads,
    ctx,
    found: found.found,
    ready: complete && guard === null,
  });
  // No draft is asked for, nor its fee, until the entry's check is clear.
  const asking = useDoAsking({
    shape,
    reading,
    seen,
    reads,
    ctx,
    found: found.found,
    signerPicks,
    connected,
    ready: check.kind === "clear",
  });

  // Any change to the form goes back to it, and clears the wallets picked
  // to sign, which the body decides.
  const edit = (change: () => void) => {
    change();
    setSignerPicks({});
    setPhase(DO_FORM);
  };
  // Another form the person chooses keeps what is typed in the fields it
  // shares, but no pick or file field, shared or not (typedForChoice), and
  // starts the rest from its own prefill.
  const chooseForm = (op: SignedOpName) => {
    const next = shapeOf(shapes, op);
    edit(() => {
      setChosen(op);
      if (next !== null) {
        const given = next.entry.prefill?.(reads, ctx) ?? {};
        setTyped((prev) => ({
          ...typedFrom(next.form.fields, given, back),
          ...typedForChoice(form.fields, prev),
        }));
      }
    });
  };
  return {
    codec,
    current,
    form,
    chosen: chosen ?? entry.op,
    chooseForm,
    typed,
    setTyped,
    edit,
    phase,
    setPhase,
    signerPicks,
    setSignerPicks,
    reading,
    seen,
    found,
    complete,
    guard,
    notes,
    check,
    ...asking,
    offers,
    lookup,
  };
}
