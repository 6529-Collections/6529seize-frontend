import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import type { DraftAsk, SignerRole } from "../draftAsk";
import type { Cover } from "../reads";
import { SIGNED_OPS } from "../signedOps";

import type {
  DoBody,
  DoContext,
  DoEntry,
  DoFound,
  DoSay,
  DoSigner,
} from "./entry";
import { hasFixed, setOrder } from "./fieldValues";
import type { Form, FormField } from "./form";
import { actorOf } from "./forms";
import { signerWallets } from "./pickRules";

/**
 * The draft request a /transactions/do screen asks for: the entry's
 * operation at its codec's version, for the identity or the wallet the
 * entry acts for, signed by the connected wallet (or, where the entry signs
 * as another wallet's rules, by that wallet with the connected one as its
 * member), in the lane the entry names, with the body the person filled in
 * and what the screen sets itself, and every other signature the entry's
 * roles name. Nothing here is sent; flow.ts drafts and checks it.
 */

/** The ask, or why the screen can't ask for it, in words. */
export type AskResult =
  | { readonly ask: DraftAsk }
  | { readonly refused: DoSay };

const refused = (words: string): AskResult => ({
  refused: { words: words as MessageKey },
});

/** Words for a screen that can't make the change as its entry is written. */
const CANT = "transactions.doScreen.cantFill";

const lower = (value: string): Hex => value.toLowerCase() as Hex;

/**
 * The body with what the items picked set in the fields only a pick
 * fills (form.ts `fromPick`). The change asks for it with its fixed
 * fields set as well (withFixed, in doAsk); the screen gives it as it is
 * to the entry's `formOf`, guard, notes, check, actor and signers
 * (useDoForm.ts).
 */
export function withPickSets(
  form: Form,
  body: DoBody,
  sets: DoBody
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...body };
  for (const name of form.fromPick) {
    if (Object.hasOwn(sets, name)) {
      out[name] = sets[name];
    }
  }
  return out;
}

/**
 * Whether a key besides the connected wallet's own signs `ask`: another
 * wallet's rules it signs as, or more signatures after its own.
 */
export const othersSign = (ask: DraftAsk): boolean =>
  ask.member !== undefined ||
  ask.signers !== undefined ||
  ask.cosigners !== undefined ||
  ask.mergeSources !== undefined;

/** The fixed fields, set from the body, the reads and the context. */
function withFixed(
  fields: readonly FormField[],
  body: Record<string, unknown>,
  top: DoBody,
  reads: unknown,
  ctx: DoContext
): void {
  for (const field of fields) {
    // A field the body hides keeps the value the body gave it (bodyOf).
    if (field.how.when?.(body) === false) {
      continue;
    }
    if (hasFixed(field)) {
      body[field.name] = fixedValue(field, body[field.name], body, {
        top,
        reads,
        ctx,
      });
    }
  }
}

function fixedValue(
  field: FormField,
  value: unknown,
  siblings: DoBody,
  input: {
    readonly top: DoBody;
    readonly reads: unknown;
    readonly ctx: DoContext;
  }
): unknown {
  const { top, reads, ctx } = input;
  if (field.how.kind === "fixed") {
    return field.how.value(top, reads, ctx);
  }
  const { item, fields } = field;
  if (item !== undefined && Array.isArray(value)) {
    const rows = value.map((row: unknown) =>
      item.how.when?.(siblings) === false
        ? row
        : fixedValue(item, row, siblings, input)
    );
    return setOrder(field.type, rows);
  }
  if (
    fields !== undefined &&
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  ) {
    const inner = { ...(value as DoBody) };
    withFixed(fields, inner, top, reads, ctx);
    return inner;
  }
  return value;
}

/** The wallets a role's signers pick, by role; a role with no pick isn't here. */
export type SignerPicks = Readonly<Record<number, readonly Hex[]>>;

/**
 * Each role's wallets, as the draft lists them (pickRules.ts
 * signerWallets): ascending, without entry 0's own, the roles in the
 * entry's order. Null while a role's pick isn't one the chain takes.
 */
function signerRows(
  signers: readonly DoSigner[],
  entry0: Hex,
  body: DoBody,
  reads: unknown,
  picks: SignerPicks
): SignerRole[] | null {
  const rows: SignerRole[] = [];
  for (const signer of signers) {
    const role = signerWallets(
      signer,
      picks[signer.role] ?? [],
      entry0,
      body,
      reads
    );
    if ("problem" in role) {
      return null;
    }
    rows.push(
      ...role.wallets.map((wallet) => ({ role: signer.role, signer: wallet }))
    );
  }
  return rows;
}

/** The lane the entry asks for, if its operation takes it. */
function laneOf(entry: DoEntry, body: DoBody, reads: unknown): number | null {
  const lane =
    typeof entry.lane === "function"
      ? entry.lane(body, reads)
      : (entry.lane ?? 0);
  return SIGNED_OPS[entry.op].lanes.includes(lane) ? lane : null;
}

/** The roles' lists the draft request carries itself. */
function roleLists(rows: readonly SignerRole[]): Partial<DraftAsk> {
  if (rows.length === 0) {
    return {};
  }
  const of = (role: number) =>
    rows.filter((row) => row.role === role).map((row) => row.signer);
  const cosigners = of(2);
  const mergeSources = of(5);
  return {
    signers: rows,
    ...(cosigners.length === 0 ? {} : { cosigners }),
    ...(mergeSources.length === 0 ? {} : { mergeSources }),
  };
}

/**
 * The ask for `body` as `entry` makes it (for an entry with several
 * forms, the entry as the form that signs: forms.ts entryAs). `sets`
 * holds what a pick set for fields only a pick fills (form.ts
 * `fromPick`); a name the body doesn't have is refused. `found` is what
 * reading the items picked found; `picks` the wallets picked to sign, by
 * role. `cover` is a sponsorship that pays the fee, taken only where the
 * wallet acts for itself.
 */
export function doAsk(input: {
  readonly entry: DoEntry;
  readonly form: Form;
  readonly body: DoBody;
  readonly sets: DoBody;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly found: DoFound;
  readonly picks: SignerPicks;
  readonly cover: Cover | null;
}): AskResult {
  const { entry, form, reads, ctx, found } = input;
  const { codec } = SIGNED_OPS[entry.op];
  const wallet = ctx.wallet;
  if (wallet === null) {
    return refused("transactions.doScreen.connect");
  }
  const names = new Set(codec.body.fields.map(([name]) => name));
  if (Object.keys(input.sets).some((name) => !names.has(name))) {
    return refused(CANT);
  }
  const body = withPickSets(form, input.body, input.sets);
  withFixed(form.fields, body, body, reads, ctx);
  const missing = codec.body.fields.some(
    ([name]) => body[name] === undefined && !form.left.includes(name)
  );
  const lane = laneOf(entry, body, reads);
  if (missing || lane === null || form.unfilled.length > 0) {
    return refused(CANT);
  }
  let principal: Hex | null = null;
  if (actorOf(entry, body, reads, ctx, found) === "identity") {
    if (ctx.identity === null) {
      return refused("transactions.doScreen.noIdentity");
    }
    principal = lower(ctx.identity.id);
  }
  const signsAs = entry.signsAs?.(body, reads, ctx) ?? null;
  const signer = signsAs === null ? wallet : lower(signsAs);
  const rows = signerRows(
    entry.signers ?? [],
    wallet,
    body,
    reads,
    input.picks
  );
  if (rows === null) {
    return refused("transactions.doScreen.signers.pickMore");
  }
  const cover = principal === null ? input.cover : null;
  return {
    ask: {
      opType: entry.op,
      opVersion: codec.opVersion,
      principal,
      keyType: 1,
      signer,
      nonceLane: lane,
      body,
      ...(signsAs === null ? {} : { member: wallet }),
      ...roleLists(rows),
      ...(cover === null
        ? {}
        : { feeMode: 1 as const, sponsorRef: cover.allowanceId }),
    },
  };
}
