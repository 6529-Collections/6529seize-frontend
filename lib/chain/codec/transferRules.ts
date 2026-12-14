/**
 * P40 schema rules for BALANCE_TRANSFER and PENDING_CLAIM: their step 6
 * as chain-tx `ops.rs` has it, and the Params it reads. `rules.ts`'s
 * checkBodyRules runs them with the other operations' rules, so a client
 * checks them before asking a wallet to sign.
 */
import { ChainResultCode, type ChainCodecError } from "./errors";
import {
  RECIPIENT_KIND,
  type BalanceTransferBody,
  type PendingClaimBody,
} from "./ops";
import { ADDRESS_WORD, failure, isZero32 } from "./ruleBasics";

/**
 * BALANCE_TRANSFER's Params step 6 reads: maxAmount, which every rule set
 * so far sets to SUPPLY_CAP, 21 billion whole units (chain-tx `rules.rs`).
 */
export const TRANSFER_PARAMS = {
  MAX_AMOUNT: 21_000_000_000n * 10n ** 18n,
} as const;

/**
 * BALANCE_TRANSFER's step 6 (chain-tx `ops.rs`) under the rule sets in
 * force: an amount of 1 to maxAmount (0x0109, field 2), a recipient kind of
 * PRINCIPAL or ADDRESS (0x010A, field 3), and a recipient that is a
 * non-zero principal or a non-zero address word (0x010D, field 4). Every
 * rule set that runs it takes a memo. The asset is the currency in force,
 * which the request builder sets from `GET /v1/ops`: this file doesn't
 * know it.
 */
export function balanceTransferRules(
  body: BalanceTransferBody
): ChainCodecError | null {
  if (body.amount === 0n || body.amount > TRANSFER_PARAMS.MAX_AMOUNT) {
    return failure(ChainResultCode.FIELD_BOUND, "1 to maxAmount", 2);
  }
  const kind = body.recipientKind;
  if (kind !== RECIPIENT_KIND.PRINCIPAL && kind !== RECIPIENT_KIND.ADDRESS) {
    return failure(ChainResultCode.BAD_ENUM, "recipient kind", 3);
  }
  const address = kind === RECIPIENT_KIND.ADDRESS;
  if (
    isZero32(body.recipient) ||
    (address && !ADDRESS_WORD.test(body.recipient))
  ) {
    return failure(ChainResultCode.FIELD_RULE, "recipient", 4);
  }
  return null;
}

/**
 * PENDING_CLAIM's step 6 (chain-tx `ops.rs`): at least one id (0x010D,
 * field 1, no item), and no zero id (0x010D, field 1, item 1: the set is
 * ascending, so a zero id is the first). Its CE `set` keeps the ids
 * ascending, unrepeated and at most 16.
 */
export function pendingClaimRules(
  body: PendingClaimBody
): ChainCodecError | null {
  const ids = body.pendingIds;
  if (ids.length === 0) {
    return failure(ChainResultCode.FIELD_RULE, "at least one pending id", 1);
  }
  const first = ids[0];
  return first !== undefined && isZero32(first)
    ? failure(ChainResultCode.FIELD_RULE, "a zero pending id", 1, 1)
    : null;
}
