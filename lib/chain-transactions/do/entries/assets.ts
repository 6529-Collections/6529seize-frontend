import "@/i18n/namespaces/transactions";
import { tokenBurnAmountGuard } from "@/lib/chain-assets/guards";
import { burnPicks } from "@/lib/chain-assets/pickers";
import { readHeldTokens, type HeldTokens } from "@/lib/chain-assets/reads";

import type { Say } from "../../send";
import { doEntry, type DoBody, type DoEntry, type DoSay } from "../entry";

/**
 * The /transactions/do screens of the page's assets group (rows.ts), each
 * written with `doEntry` and added here and nowhere else. Works and their
 * content are in assets-content.ts.
 */

/** A check's words as an entry gives them. */
const sayOf = (say: Say | null): DoSay | null => {
  if (say === null) {
    return null;
  }
  return say.values === undefined
    ? { words: say.key }
    : { words: say.key, values: say.values };
};

/** A body field's base units: a bigint, a decimal string or a safe number. */
function unitsOf(value: unknown): bigint | null {
  if (typeof value === "bigint") {
    return value >= 0n ? value : null;
  }
  if (typeof value === "string" && /^\d{1,39}$/.test(value)) {
    return BigInt(value);
  }
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? BigInt(value)
    : null;
}

interface BurnReads {
  /** What the connected wallet holds: the first page of its tokens. */
  readonly held: HeldTokens | "unknown";
}

/**
 * Why the wallet can't burn what the form holds, as the chain would
 * refuse it; null when it can, or before a token and an amount are given.
 * Only a token an identity made, that the wallet holds some of, is offered.
 */
function burnGuard(body: DoBody, { held }: BurnReads): DoSay | null {
  if (held === "unknown") {
    return { words: "transactions.do.token.heldUnread" };
  }
  const picks = burnPicks(held);
  if (picks.length === 0 && !held.partial) {
    return { words: "transactions.do.tokenBurn.pick.none" };
  }
  const pick = picks.find((p) => p.assetId === body["assetId"]);
  const units = unitsOf(body["amount"]);
  return pick === undefined || units === null
    ? null
    : sayOf(tokenBurnAmountGuard(pick.amount, units));
}

/** Burn a token: some of a token the wallet holds, destroyed for good. */
const BURN_TOKENS = doEntry<BurnReads>({
  op: "ASSET_BURN",
  row: "tokenBurn",
  slug: "burn-tokens",
  actor: "wallet",
  reads: async ({ wallet, signal }) => ({
    held: wallet === null ? "unknown" : await readHeldTokens(wallet, signal),
  }),
  fields: {
    assetId: {
      kind: "pick",
      items: ({ held }) =>
        held === "unknown"
          ? []
          : burnPicks(held).map((pick) => ({
              key: pick.assetId,
              value: pick.assetId,
              say: { words: pick.label, values: pick.values },
            })),
    },
    amount: { kind: "amount", asset: "assetId", min: 1n },
  },
  guard: burnGuard,
  confirm: { kind: "tick", words: "transactions.do.tokenBurn.confirm" },
});

export const ASSETS_ENTRIES: readonly DoEntry[] = [BURN_TOKENS];
