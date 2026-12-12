import type { E2eeBackupApi } from "./api";
import {
  type BackupChainState,
  chainAt,
  type ChainTip,
  type LinkedChunk,
  newChainState,
} from "./chain";
import { LIST_PAGE, linkListed } from "./chain-writer";
import { BackupError } from "./errors";
import { type BackupSegment, decodeSegment } from "./format";

/** A restore's chain read so far: its segments, tip and last seq. */
interface ChainRead {
  segments: BackupSegment[];
  tip: ChainTip | null;
  after: number;
}

/**
 * Downloads and verifies the whole chain (chain.ts) before anything is
 * imported; any break throws E2EE_BACKUP_CORRUPT.
 */
export async function downloadBackupChain(
  api: E2eeBackupApi,
  backupId: string,
  chunkKey: CryptoKey
): Promise<{ segments: BackupSegment[]; chain: BackupChainState }> {
  const read: ChainRead = { segments: [], tip: null, after: 0 };
  for (;;) {
    const page = await api.listChunks(backupId, read.after, LIST_PAGE);
    await readChunks(api, { backupId, chunkKey }, page.items, read);
    if (page.next_after_seq === null) {
      break;
    }
    if (page.items.length === 0) {
      throw new BackupError("E2EE_BACKUP_CORRUPT");
    }
  }
  const { segments, tip, after } = read;
  return {
    segments,
    chain: tip ? chainAt(tip, after) : { ...newChainState(), seq: after },
  };
}

/**
 * Reads the listed chunks in order into `read`, each linked after the one
 * before (so one at a time). Seqs must strictly increase; then the chunk
 * must link.
 */
async function readChunks(
  api: E2eeBackupApi,
  generation: { readonly backupId: string; readonly chunkKey: CryptoKey },
  items: readonly { readonly seq: number }[],
  read: ChainRead,
  index = 0
): Promise<void> {
  const item = items[index];
  if (!item) {
    return;
  }
  const linked: LinkedChunk | null =
    item.seq > read.after
      ? await linkListed(api, generation, read.tip, item.seq, "restore")
      : null;
  if (!linked) {
    throw new BackupError("E2EE_BACKUP_CORRUPT");
  }
  read.tip = linked.tip;
  read.after = item.seq;
  read.segments.push(decodeSegment(linked.json));
  await readChunks(api, generation, items, read, index + 1);
}
