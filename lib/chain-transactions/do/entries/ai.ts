import type { Hex } from "viem";

import "@/i18n/namespaces/transactions";
import { modelWithdrawRefusal } from "@/lib/chain-ai/guards";
import { keptModels } from "@/lib/chain-ai/picks";
import { readModel, type ModelFacts, type Read } from "@/lib/chain-ai/reads";

import { readOpRecords } from "../../opRecords";
import { refusalKey } from "../../records";
import {
  doEntry,
  type DoBody,
  type DoContext,
  type DoEntry,
  type DoFound,
  type DoPickItem,
  type DoSay,
} from "../entry";

/**
 * The /transactions/do screens of the page's ai group (rows.ts), each
 * written with `doEntry` and added here and nowhere else.
 *
 * Each of 6529 AI's changes is signed by the wallet for itself: a model
 * listing, a provider and a paid channel belong to a wallet, never to an
 * identity. The chain has no list of a wallet's models or channels, so a
 * screen offers those this browser signed for (lib/chain-ai/picks.ts) and
 * reads the one picked before anything is signed. Each refusal a screen
 * sees first (lib/chain-ai/guards.ts) is said in the words the
 * transaction's record gives the chain's own.
 */

/**
 * The record's words for the refusal the chain would give `op`; null for
 * none. A refusal the record has no words for still stops the signing,
 * said as one the page couldn't check.
 */
function refusalSay(
  op: string,
  refusal: { readonly name: string } | null
): DoSay | null {
  if (refusal === null) {
    return null;
  }
  const words = refusalKey(op, { name: refusal.name });
  return { words: words ?? "transactions.doCheck.unchecked" };
}

/** A body field holding a 32-byte ID; null until it holds one. */
const idIn = (body: DoBody, field: string): Hex | null => {
  const value = body[field];
  return typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value)
    ? (value.toLowerCase() as Hex)
    : null;
};

/** A 32-byte ID cut to its first and last digits, as a pick shows one. */
const shortId = (id: Hex): string => `${id.slice(0, 10)}…${id.slice(-8)}`;

// ---------------------------------------------------------- withdraw a model

/** A model the wallet listed from this browser, and its entry as read. */
interface KeptModel {
  readonly id: Hex;
  /** When this browser signed its listing. */
  readonly signedAt: number;
  readonly entry: Read<ModelFacts>;
}

interface WithdrawReads {
  readonly models: readonly KeptModel[];
}

/** The models the connected wallet listed from this browser, each read at the head. */
async function readKeptModels({
  wallet,
  signal,
}: DoContext): Promise<WithdrawReads> {
  if (wallet === null) {
    return { models: [] };
  }
  const kept = keptModels(readOpRecords(), wallet);
  const models = await Promise.all(
    kept.map(async ({ id, signedAt }) => ({
      id,
      signedAt,
      entry: await readModel(id, signal),
    }))
  );
  return { models };
}

/**
 * One model to pick: by its number on the chain's list once read, else by
 * its ID. One the chain wouldn't let the wallet withdraw (gone from the
 * list, withdrawn, or listed again by another wallet since) shows, with
 * the chain's reason, and can't be picked.
 */
function modelItem(
  { id, signedAt, entry }: KeptModel,
  wallet: Hex | null
): DoPickItem {
  const lines: DoSay[] = [
    {
      words: "transactions.do.modelWithdraw.pick.listedAt",
      values: { at: { kind: "time", ms: signedAt } },
    },
  ];
  const byId: DoSay = {
    words: "transactions.do.modelWithdraw.pick.byId",
    values: { id: shortId(id) },
  };
  if (entry === "unknown") {
    lines.push({ words: "transactions.do.modelWithdraw.pick.unread" });
    return { key: id, value: id, say: byId, lines };
  }
  if (entry !== null && entry.license !== null) {
    // The node names licenseId 0 "OTHER": a license the manifest gives.
    lines.push(
      entry.license === "OTHER"
        ? { words: "transactions.do.modelWithdraw.pick.licenseOther" }
        : {
            words: "transactions.do.modelWithdraw.pick.license",
            values: { license: entry.license },
          }
    );
  }
  const unavailable =
    wallet === null
      ? null
      : refusalSay(
          "MODEL_WITHDRAW",
          modelWithdrawRefusal({ modelId: id }, { entry, signer: wallet })
        );
  let say = byId;
  if (entry !== null) {
    say = {
      words:
        entry.kind === 2
          ? "transactions.do.modelWithdraw.pick.agentImage"
          : "transactions.do.modelWithdraw.pick.model",
      values: { number: entry.number },
    };
  }
  return {
    key: id,
    value: id,
    say,
    lines,
    ...(unavailable === null ? {} : { unavailable }),
  };
}

/**
 * Why the chain would refuse to withdraw the model picked, by the pick's
 * own read of it; "unread" before that read has an answer.
 */
function withdrawRefusal(
  body: DoBody,
  ctx: DoContext,
  found: DoFound
): DoSay | null | "unread" {
  const modelId = idIn(body, "modelId");
  const entry = found["modelId"] as Read<ModelFacts> | undefined;
  if (
    modelId === null ||
    ctx.wallet === null ||
    entry === undefined ||
    entry === "unknown"
  ) {
    return "unread";
  }
  return refusalSay(
    "MODEL_WITHDRAW",
    modelWithdrawRefusal({ modelId }, { entry, signer: ctx.wallet })
  );
}

/**
 * This entry takes off the list a model that this wallet listed from
 * this browser. It isn't on the page yet. A wallet lists a model only in
 * the 6529 validator app today, so this browser keeps no listing to
 * offer. It joins AI_ENTRIES, and its row opens it, when a screen here
 * lists one.
 */
export const WITHDRAW_MODEL = doEntry<WithdrawReads>({
  op: "MODEL_WITHDRAW",
  row: "modelWithdraw",
  slug: "withdraw-model",
  actor: "wallet",
  reads: readKeptModels,
  fields: {
    modelId: {
      kind: "pick",
      items: ({ models }, { wallet }) =>
        models.map((model) => modelItem(model, wallet)),
      notes: ({ models }) =>
        models.length === 0
          ? [{ words: "transactions.do.modelWithdraw.pick.none" }]
          : [],
      read: (value, { signal }) =>
        typeof value === "string"
          ? readModel(value, signal)
          : Promise.resolve("unknown"),
    },
  },
  guard: (body, _reads, ctx, found) => {
    const say = withdrawRefusal(body, ctx, found);
    return say === "unread" ? null : say;
  },
  check: (body, _reads, ctx, found) => {
    const say = withdrawRefusal(body, ctx, found);
    return say === "unread"
      ? Promise.reject(new Error("the model picked wasn't read"))
      : Promise.resolve(say);
  },
});

/** The ai group's screens on the page: none yet (see WITHDRAW_MODEL). */
export const AI_ENTRIES: readonly DoEntry[] = [];
