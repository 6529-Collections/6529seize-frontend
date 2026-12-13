import type { SignedOpName } from "../signedOps";

import type { DoActor, DoBody, DoContext, DoEntry, DoFound } from "./entry";

/**
 * An entry with more than one form of its operation's body (entry.ts
 * `forms`): the entry as one form of it signs, that form's fields read
 * over the entry's, its prefill over the entry's, its guard after the
 * entry's, and its lane in place of the entry's.
 */
export function entryAs(entry: DoEntry, op: SignedOpName): DoEntry {
  const form = entry.forms?.find((item) => item.op === op);
  if (form === undefined) {
    return entry;
  }
  const { prefill: ownPrefill, guard: ownGuard } = entry;
  const { prefill: formPrefill, guard: formGuard } = form;
  return {
    ...entry,
    op,
    fields: { ...entry.fields, ...form.fields },
    ...(form.lane === undefined ? {} : { lane: form.lane }),
    ...(formPrefill === undefined
      ? {}
      : {
          prefill: (reads, ctx) => ({
            ...ownPrefill?.(reads, ctx),
            ...formPrefill(reads, ctx),
          }),
        }),
    ...(formGuard === undefined
      ? {}
      : {
          guard: (body, reads, ctx, found) =>
            ownGuard?.(body, reads, ctx, found) ??
            formGuard(body, reads, ctx, found),
        }),
  };
}

/**
 * The form that signs: the one the chain decides from the body and what
 * was found (`formOf`), else the one the person chose, else the entry's
 * own operation. Null while the chain's choice can't be told yet.
 */
export function formSigned(
  entry: DoEntry,
  chosen: SignedOpName | null,
  body: DoBody,
  reads: unknown,
  found: DoFound
): SignedOpName | null {
  if (entry.formOf !== undefined) {
    return entry.formOf(body, reads, found);
  }
  if (entry.forms === undefined) {
    return entry.op;
  }
  return chosen ?? entry.op;
}

/** Whom the change acts for, where the body decides it. */
export function actorOf(
  entry: DoEntry,
  body: DoBody,
  reads: unknown,
  ctx: DoContext,
  found: DoFound
): DoActor {
  return typeof entry.actor === "function"
    ? entry.actor(body, reads, ctx, found)
    : entry.actor;
}
