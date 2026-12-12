/**
 * What a wallet holds, and the most a transaction's fee can take from it.
 *
 * The chain takes the fee first, as a reservation from the payer, and then
 * runs the transaction against what is left (chain-exec
 * `handlers/escrow.rs` and `handlers/sponsor.rs`, release 0.31.12: "the
 * balance after the reservation"). So an amount fits only with the fee
 * beside it, as Send checks a payment (send.ts `checkAmount`).
 */
export interface Funds {
  readonly balance: bigint;
  /**
   * The most the fee can take: the draft's maxFee, or 0 when a
   * sponsorship pays it even if the transaction fails (Send's fee share).
   */
  readonly fee: bigint;
}

/** Whether `amount` and the fee fit in what the wallet holds. */
export const fits = (amount: bigint, funds: Funds): boolean =>
  amount + funds.fee <= funds.balance;
