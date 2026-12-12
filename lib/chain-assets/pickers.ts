import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import { roomOf } from "./guards";
import { TOKEN_KIND, type HeldTokens, type TokenFacts } from "./reads";
import { tokenAmountText } from "./units";

/**
 * The rows a token screen offers to pick from, built from what it read:
 * the tokens a wallet can burn, and the tokens an identity can issue more
 * of. Two tokens can share a symbol, so every row shows the start and end
 * of its ID too.
 */

export interface TokenPick {
  readonly assetId: Hex;
  readonly symbol: string;
  readonly decimals: number;
  /** Base units: what the wallet holds, or what the cap leaves to issue. */
  readonly amount: bigint;
  readonly label: MessageKey;
  readonly values: Readonly<Record<string, string>>;
}

/** "0x1234…cdef": enough of an ID to tell two tokens of one symbol apart. */
export const shortTokenId = (assetId: string): string =>
  `${assetId.slice(0, 6)}…${assetId.slice(-4)}`;

const bySymbolThenId = (a: TokenPick, b: TokenPick): number => {
  if (a.symbol !== b.symbol) {
    return a.symbol < b.symbol ? -1 : 1;
  }
  if (a.assetId === b.assetId) {
    return 0;
  }
  return a.assetId < b.assetId ? -1 : 1;
};

/**
 * The tokens a wallet can burn: each token an identity made that the
 * wallet holds some of. The currency and bridged or pool tokens aren't
 * burned here.
 */
export function burnPicks(held: HeldTokens): readonly TokenPick[] {
  return held.rows
    .flatMap((row): TokenPick[] =>
      row.kind === TOKEN_KIND.CREATED &&
      row.amount > 0n &&
      row.symbol !== null &&
      row.decimals !== null
        ? [
            {
              assetId: row.assetId,
              symbol: row.symbol,
              decimals: row.decimals,
              amount: row.amount,
              label: "transactions.do.token.pick.held",
              values: {
                amount: tokenAmountText(row.amount, row.decimals),
                symbol: row.symbol,
                id: shortTokenId(row.assetId),
              },
            },
          ]
        : []
    )
    .sort(bySymbolThenId);
}

/** The tokens an identity can issue more of, with what each cap leaves. */
export function mintPicks(tokens: readonly TokenFacts[]): readonly TokenPick[] {
  return tokens
    .flatMap((token): TokenPick[] => {
      const room = roomOf(token);
      return room > 0n
        ? [
            {
              assetId: token.assetId,
              symbol: token.symbol,
              decimals: token.decimals,
              amount: room,
              label: "transactions.do.token.pick.room",
              values: {
                amount: tokenAmountText(room, token.decimals),
                symbol: token.symbol,
                id: shortTokenId(token.assetId),
              },
            },
          ]
        : [];
    })
    .sort(bySymbolThenId);
}
