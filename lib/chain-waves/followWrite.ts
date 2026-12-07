import type { Hex } from "viem";
import { draftExpiresAt } from "@/lib/chain-identity/chainTx";
import type { ChainDraft, ChainTxStatus } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  isRefusedNotFinal,
} from "@/lib/chain-identity/operation";
import type { InBlockAbout, InBlockPhase } from "./inBlock";

/**
 * Follows a write a block took until its block is final; resolves once
 * its record is stored. The follower loads with the first such write, so
 * a page's first load doesn't carry it. Following is best effort: the
 * write is in, so nothing here fails it.
 */
export async function followWrite(
  draft: ChainDraft,
  status: ChainTxStatus,
  about: InBlockAbout = {}
): Promise<ChainDraft> {
  try {
    const expiresAt = draftExpiresAt(draft);
    if (expiresAt !== null) {
      const { followInBlock } = await import("./inBlockWatch");
      followInBlock(
        draft.txId,
        draft.typedData.primaryType,
        expiresAt,
        status,
        about
      );
    }
  } catch (error) {
    // An unreadable draft or status, a follower that didn't load, or
    // storage that throws: not followed.
    console.warn(
      `A write a block holds isn't followed until final (${String(
        (draft as ChainDraft | undefined)?.txId
      )}): ${error instanceof Error ? error.message : String(error)}`
    );
  }
  return draft;
}

/**
 * Follows a refusal in a block the node says isn't final, with the draft
 * refused, until that block is final: the refusal may not stand, and its
 * fee isn't certain until then. True when `error` is such a refusal.
 */
export async function followRefusedNotFinal(
  error: unknown,
  about: InBlockAbout = {}
): Promise<boolean> {
  if (
    !isRefusedNotFinal(error) ||
    !(error instanceof ChainOperationError) ||
    error.context.draft === undefined ||
    error.context.status === undefined
  ) {
    return false;
  }
  await followWrite(error.context.draft, error.context.status, about);
  return true;
}

/**
 * Where a followed write ends (`inBlockOutcome`): "final", "failed" or
 * "lapsed"; null when it isn't followed, stops being followed without an
 * end, or the follower doesn't load.
 */
export async function writeOutcome(txId: Hex): Promise<InBlockPhase | null> {
  try {
    const { inBlockOutcome } = await import("./inBlockWatch");
    return await inBlockOutcome(txId);
  } catch {
    return null;
  }
}
