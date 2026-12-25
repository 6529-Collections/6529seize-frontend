import "@/i18n/namespaces/transactions";
import {
  nftBurnQuantityGuard,
  tokenBurnAmountGuard,
} from "@/lib/chain-assets/guards";
import { nftBurnPicks, type NftBurnPick } from "@/lib/chain-assets/nftPicks";
import { burnPicks } from "@/lib/chain-assets/pickers";
import { readHeldTokens, type HeldTokens } from "@/lib/chain-assets/reads";
import {
  readHoldingRows,
  type WalletHoldingRow,
} from "@/lib/identity-page/walletHoldings";

import type { Say } from "../../send";
import { whole } from "../../typedValues";
import {
  doEntry,
  type DoBody,
  type DoEntry,
  type DoParams,
  type DoSay,
} from "../entry";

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

interface BurnReads {
  /** What the connected wallet holds: the first page of its tokens. */
  readonly held: HeldTokens | "unknown";
}

/**
 * A token with decimal places is offered but can't be burned here yet: the
 * amount this screen reads is a whole count of the token's smallest units,
 * which is the amount a person means only for a token with no places.
 */
const PLACES: DoSay = { words: "transactions.do.tokenBurn.places" };

/**
 * Why the wallet can't burn what the form holds, as the chain would
 * refuse it; null when it can, or before a token and an amount are given.
 * Only a token an identity made, that the wallet holds some of, is offered,
 * and only one with no decimal places can be burned.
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
  if (pick === undefined) {
    return null;
  }
  if (pick.decimals > 0) {
    return PLACES;
  }
  const units = whole(body["amount"]);
  return units === null
    ? null
    : sayOf(tokenBurnAmountGuard(pick.amount, units));
}

/**
 * The line beside the form, which stays on screen through the review: the
 * amount, symbol and whole ID of the token the burn destroys, once a held
 * token with no decimal places is picked and an amount it can burn is
 * typed. The record's own sentence names the token by the start and end of
 * its ID only. None before a pick, for an ID the wallet's tokens don't
 * hold, or for an amount that doesn't read, is under 1 or is more than the
 * wallet holds (the guard says why).
 */
function burnNotes(body: DoBody, { held }: BurnReads): readonly DoSay[] {
  if (held === "unknown") {
    return [];
  }
  const pick = burnPicks(held).find((p) => p.assetId === body["assetId"]);
  const units = whole(body["amount"]);
  if (
    pick === undefined ||
    pick.decimals > 0 ||
    units === null ||
    units < 1n ||
    units > pick.amount
  ) {
    return [];
  }
  return [
    {
      words: "transactions.do.tokenBurn.burns",
      values: {
        amount: {
          kind: "amount",
          units,
          asset: pick.assetId,
          decimals: pick.decimals,
        },
        symbol: pick.symbol,
        id: pick.assetId,
      },
    },
  ];
}

/** A line under the token list: that a read left some of the wallet's tokens out. */
const burnPickNotes = ({ held }: BurnReads): readonly DoSay[] =>
  held !== "unknown" && held.partial
    ? [{ words: "transactions.do.tokenBurn.pick.more" }]
    : [];

/**
 * Burn a token: some of a token the wallet holds, destroyed for good. A
 * token with decimal places shows why it can't be picked. The amount is
 * whole units, 0 places: only a token with none can be burned here, and the
 * body names no places of its own.
 */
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
              ...(pick.decimals > 0 ? { unavailable: PLACES } : {}),
            })),
      notes: burnPickNotes,
    },
    amount: {
      kind: "amount",
      asset: "assetId",
      decimals: { places: 0 },
      min: 1n,
    },
  },
  notes: burnNotes,
  guard: burnGuard,
  confirm: { kind: "tick", words: "transactions.do.tokenBurn.confirm" },
});

interface NftBurnReads {
  /** What the connected wallet holds of each class of each work. */
  readonly held:
    | { readonly rows: readonly WalletHoldingRow[]; readonly partial: boolean }
    | "unknown";
}

const WORK_ID = /^0x[0-9a-fA-F]{64}$/;
/** A class's index as a link gives it: 1 to 255, no leading zero. */
const CLASS_INDEX = /^(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-5])$/;

const NUMBERED: DoSay = { words: "transactions.do.nftBurn.numbered" };

/**
 * The picks a link to the screen names: the classes of its `work`, or
 * only its `class` of that work where it gives one
 * (/transactions/do/burn-nfts?work=0x…&class=2). Without a work, all.
 */
function linkedPicks(
  picks: readonly NftBurnPick[],
  params: DoParams
): readonly NftBurnPick[] {
  const work = params["work"]?.toLowerCase();
  const index = params["class"];
  return work === undefined
    ? picks
    : picks.filter(
        (p) =>
          p.workId === work &&
          (index === undefined || p.classIndex === Number(index))
      );
}

/** Lines about the list: that a link narrows it, and that a read left some out. */
function nftBurnNotes(
  held: NftBurnReads["held"],
  params: DoParams
): readonly DoSay[] {
  if (held === "unknown") {
    return [];
  }
  const picks = nftBurnPicks(held.rows);
  const notes: DoSay[] = [];
  if (params["work"] !== undefined && picks.length > 0) {
    notes.push({
      words:
        linkedPicks(picks, params).length === 0
          ? "transactions.do.nftBurn.pick.linkNone"
          : "transactions.do.nftBurn.pick.link",
    });
  }
  if (held.partial) {
    notes.push({ words: "transactions.do.nftBurn.pick.more" });
  }
  return notes;
}

/**
 * The pick the body names: its own work and class, never an item's place
 * in the list. Undefined where the wallet's NFTs have no such class.
 */
function bodyPick(
  picks: readonly NftBurnPick[],
  body: DoBody
): NftBurnPick | undefined {
  const work = body["workId"];
  const index = whole(body["classIndex"]);
  return picks.find(
    (p) =>
      typeof work === "string" &&
      p.workId === work.toLowerCase() &&
      index === BigInt(p.classIndex)
  );
}

/**
 * Why the wallet can't burn what the form holds, as the chain would
 * refuse it; null when it can, or before a class and a quantity are given.
 * A numbered class is offered but can't be burned here yet: its units are
 * burned one by one, by number.
 */
function nftBurnGuard(body: DoBody, { held }: NftBurnReads): DoSay | null {
  if (held === "unknown") {
    return { words: "transactions.do.nftBurn.heldUnread" };
  }
  const picks = nftBurnPicks(held.rows);
  if (picks.length === 0 && !held.partial) {
    return { words: "transactions.do.nftBurn.pick.none" };
  }
  const pick = bodyPick(picks, body);
  if (pick === undefined) {
    return null;
  }
  if (pick.numbered) {
    return NUMBERED;
  }
  const quantity = whole(body["quantity"]);
  return quantity === null
    ? null
    : sayOf(nftBurnQuantityGuard(pick.free, quantity));
}

/**
 * The line beside the form, which stays on screen through the review: how
 * many NFTs of which class of which work the burn destroys, the work by
 * its whole ID, once a class the wallet can burn is picked and a quantity
 * it has free is typed. The record's own sentence names the work by the
 * start and end of its ID only. None before a pick, for a numbered class,
 * or for a quantity that doesn't read, is under 1 or is more than is free
 * (the guard says why).
 */
function nftBurnLine(body: DoBody, { held }: NftBurnReads): readonly DoSay[] {
  if (held === "unknown") {
    return [];
  }
  const pick = bodyPick(nftBurnPicks(held.rows), body);
  const quantity = whole(body["quantity"]);
  if (
    pick === undefined ||
    pick.numbered ||
    quantity === null ||
    quantity < 1n ||
    quantity > pick.free
  ) {
    return [];
  }
  const where = { class: String(pick.classIndex), id: pick.workId };
  return [
    quantity === 1n
      ? { words: "transactions.do.nftBurn.burnsOne", values: where }
      : {
          words: "transactions.do.nftBurn.burns",
          values: { count: quantity.toString(), ...where },
        },
  ];
}

/**
 * Burn NFTs: alike units of one class of a work, from the wallet that
 * holds them, destroyed for good. A link can name the work, and its class.
 */
const BURN_NFTS = doEntry<NftBurnReads>({
  op: "NFT_BURN",
  row: "nftBurn",
  slug: "burn-nfts",
  actor: "wallet",
  query: {
    work: (value) => WORK_ID.test(value),
    class: (value) => CLASS_INDEX.test(value),
  },
  reads: async ({ wallet, signal }) => ({
    held: wallet === null ? "unknown" : await readHoldingRows(wallet, signal),
  }),
  preset: (params) => {
    const work = params["work"];
    return work === undefined ? {} : { workId: work.toLowerCase() };
  },
  fields: {
    workId: {
      kind: "pick",
      items: ({ held }, { params }) =>
        held === "unknown"
          ? []
          : linkedPicks(nftBurnPicks(held.rows), params).map((pick) => ({
              key: pick.key,
              value: pick.workId,
              say: { words: pick.label, values: pick.values },
              sets: { classIndex: pick.classIndex },
              ...(pick.numbered ? { unavailable: NUMBERED } : {}),
            })),
      fills: ["classIndex"],
      notes: ({ held }, { params }) => nftBurnNotes(held, params),
    },
    // Alike units only: a numbered class's units are picked by number. A
    // u64 goes in the body as a decimal string, as a typed one does: the
    // draft request is sent as JSON, which can't hold a bigint.
    serial: { kind: "fixed", value: () => "0" },
    quantity: { kind: "number", min: 1n },
  },
  notes: nftBurnLine,
  guard: nftBurnGuard,
  confirm: { kind: "tick", words: "transactions.do.nftBurn.confirm" },
});

export const ASSETS_ENTRIES: readonly DoEntry[] = [BURN_TOKENS, BURN_NFTS];
