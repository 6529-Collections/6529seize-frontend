import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { WalletHoldingRow } from "@/lib/identity-page/walletHoldings";

import { shortTokenId } from "./ids";

/**
 * The NFTs a wallet can pick to burn, from the rows of what it holds: one
 * item for each class of a work it holds units of that it can burn now.
 * Units in a listing can't move or burn, so a class whose units are all
 * listed isn't offered.
 */

/**
 * How many of a class's units the wallet can burn or send now: what it
 * holds, less its `locked` units (those in a listing) and its `granted`
 * ones, the test the chain's own burn makes. Never below zero.
 */
const freeUnits = (row: WalletHoldingRow): bigint => {
  const free = row.quantity - row.locked - row.granted;
  return free > 0n ? free : 0n;
};

export interface NftBurnPick {
  /** One class of one work, unique among the picks: `${workId}:${classIndex}`. */
  readonly key: string;
  readonly workId: Hex;
  readonly classIndex: number;
  readonly numbered: boolean;
  /** What the wallet can burn of the class now (`freeUnits`). */
  readonly free: bigint;
  readonly label: MessageKey;
  readonly values: Readonly<Record<string, string>>;
}

/** A numbered class has its own words for one NFT and for more. */
const pickLabel = (numbered: boolean, free: bigint): MessageKey => {
  if (!numbered) {
    return "transactions.do.nftBurn.pick.alike";
  }
  return free === 1n
    ? "transactions.do.nftBurn.pick.numberedOne"
    : "transactions.do.nftBurn.pick.numbered";
};

const byWorkThenClass = (a: NftBurnPick, b: NftBurnPick): number => {
  if (a.workId !== b.workId) {
    return a.workId < b.workId ? -1 : 1;
  }
  return a.classIndex - b.classIndex;
};

/** The classes a wallet holds units of that it can burn now, by work, then class. */
export function nftBurnPicks(
  rows: readonly WalletHoldingRow[]
): readonly NftBurnPick[] {
  return rows
    .flatMap((row): NftBurnPick[] => {
      const free = freeUnits(row);
      return free > 0n
        ? [
            {
              key: `${row.workId}:${row.classIndex}`,
              workId: row.workId,
              classIndex: row.classIndex,
              numbered: row.numbered,
              free,
              label: pickLabel(row.numbered, free),
              values: {
                count: free.toString(),
                class: String(row.classIndex),
                id: shortTokenId(row.workId),
              },
            },
          ]
        : [];
    })
    .sort(byWorkThenClass);
}
