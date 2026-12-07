/**
 * Body rule of a transfer: the move of $fake6529 from the wallet's own
 * account to an identity.
 */

import { NETWORK_FEE_ASSET, NETWORK_LIMITS } from "./table";
import {
  fail,
  isZeroWord,
  uint,
  word,
  type BodyResult,
  type Json,
} from "./checkValues";

const RECIPIENT_PRINCIPAL = 1n;

/**
 * BALANCE_TRANSFER (0x0901) as the website writes it (`fundIdentity`):
 * $fake6529 from the wallet's own account (principal zero) to an identity
 * (recipient kind 1, PRINCIPAL), with no memo, at least one base unit and at
 * most the transfer cap. Never another asset or an address recipient. The
 * browser page also checks, from 6529 Network data, that the identity is
 * the one this wallet belongs to before it offers to sign.
 */
export function balanceTransfer(body: Json): BodyResult {
  const asset = word(body["assetId"]);
  const amount = uint(body["amount"], 128);
  const recipientKind = uint(body["recipientKind"], 8);
  const recipient = word(body["recipient"]);
  const memo = word(body["memo"]);
  if (
    asset !== NETWORK_FEE_ASSET ||
    recipientKind !== RECIPIENT_PRINCIPAL ||
    isZeroWord(recipient) ||
    !isZeroWord(memo) ||
    amount < 1n ||
    amount > NETWORK_LIMITS.transferCap
  ) {
    return fail();
  }
  return {
    title: "BalanceTransfer",
    summary: { tokens: amount.toString(), recipient },
    recipient,
  };
}
