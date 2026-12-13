import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";

import type { DraftAsk, SignerRole } from "../checkedDraft";
import type { Cover } from "../reads";
import { SIGNED_OPS } from "../signedOps";

import type { DoBody, DoContext, DoEntry, DoSay, DoSigner } from "./entry";
import type { Form, FormField } from "./form";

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
    if (field.how.kind === "fixed") {
      body[field.name] = field.how.value(top, reads, ctx);
    } else if (field.fields !== undefined) {
      const own = body[field.name];
      if (typeof own === "object" && own !== null && !Array.isArray(own)) {
        const inner = { ...(own as DoBody) };
        withFixed(field.fields, inner, top, reads, ctx);
        body[field.name] = inner;
      }
    }
  }
}

/**
 * Each role's wallets, as the draft lists them: ascending, each once,
 * without entry 0's own, the roles in the entry's order.
 */
export function signerRows(
  signers: readonly DoSigner[],
  entry0: Hex,
  body: DoBody,
  reads: unknown
): SignerRole[] {
  return signers.flatMap(({ role, wallets }) =>
    [...new Set(wallets(body, reads).map(lower))]
      .filter((wallet) => wallet !== entry0)
      .sort((a, b) => (a < b ? -1 : Number(a > b)))
      .map((signer) => ({ role, signer }))
  );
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
 * The ask for `body` as `entry` makes it. `sets` holds what a pick set
 * for fields only a pick fills (form.ts `fromPick`); a name the body
 * doesn't have is refused. `cover` is a sponsorship that pays the fee,
 * taken only where the wallet acts for itself.
 */
export function doAsk(input: {
  readonly entry: DoEntry;
  readonly form: Form;
  readonly body: DoBody;
  readonly sets: DoBody;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly cover: Cover | null;
}): AskResult {
  const { entry, form, reads, ctx } = input;
  const { codec } = SIGNED_OPS[entry.op];
  const wallet = ctx.wallet;
  if (wallet === null) {
    return refused("transactions.doScreen.connect");
  }
  const names = new Set(codec.body.fields.map(([name]) => name));
  if (Object.keys(input.sets).some((name) => !names.has(name))) {
    return refused(CANT);
  }
  const body: Record<string, unknown> = { ...input.body };
  for (const name of form.fromPick) {
    if (Object.hasOwn(input.sets, name)) {
      body[name] = input.sets[name];
    }
  }
  withFixed(form.fields, body, body, reads, ctx);
  const missing = codec.body.fields.some(
    ([name]) => body[name] === undefined && !form.left.includes(name)
  );
  const lane = laneOf(entry, body, reads);
  if (missing || lane === null || form.unfilled.length > 0) {
    return refused(CANT);
  }
  let principal: Hex | null = null;
  if (entry.actor === "identity") {
    if (ctx.identity === null) {
      return refused("transactions.doScreen.noIdentity");
    }
    principal = lower(ctx.identity.id);
  }
  const signsAs = entry.signsAs?.(body, reads, ctx) ?? null;
  const signer = signsAs === null ? wallet : lower(signsAs);
  const rows = signerRows(entry.signers ?? [], wallet, body, reads);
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
