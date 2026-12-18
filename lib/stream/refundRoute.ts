import { CURRENCY_ETH } from "@6529-collections/stream-sdk";
import {
  getAbiItem,
  parseEventLogs,
  type Address,
  type TransactionReceipt,
} from "viem";

import { editionAuctionAbi } from "./abis";
import type { MyEditionBid } from "./activity";
import { sameAddress } from "./state";

const CLAIM = getAbiItem({ abi: editionAuctionAbi, name: "BidClaimed" });
const CREDIT = getAbiItem({ abi: editionAuctionAbi, name: "Credited" });

/** Classify the original refund only. A credit may since have been withdrawn or expired. */
export function refundRoute(
  receipt: Pick<TransactionReceipt, "status" | "logs">,
  bid: Pick<MyEditionBid, "auction" | "saleId" | "bidId" | "refund">,
  viewer: Address
) {
  const { auction, saleId, bidId, refund } = bid;
  if (receipt.status !== "success" || refund === null || refund <= 0n) return null;
  const events = parseEventLogs({
    abi: [CLAIM, CREDIT] as const,
    logs: receipt.logs.filter((log) => sameAddress(log.address, auction)),
    strict: true,
  });
  const index = events.findIndex(
    ({ eventName, args }) =>
      eventName === "BidClaimed" &&
      args.saleId === saleId &&
      args.bidId === bidId &&
      sameAddress(args.bidder, viewer) &&
      args.refund === refund
  );
  const claim = events[index];
  if (claim?.eventName !== "BidClaimed") return null;

  // claimBidFor emits Credited after minting. Ignore intervening token logs
  // but never match a credit across another bid in a batched transaction.
  const next = events[index + 1];
  if (next?.eventName !== "Credited")
    return { kind: "direct" as const, recipient: claim.args.to };
  const { account, currency, amount } = next.args;
  return sameAddress(account, viewer) &&
    sameAddress(currency, CURRENCY_ETH) &&
    next.args.saleId === saleId &&
    amount === refund &&
    sameAddress(claim.args.to, viewer)
    ? { kind: "credit" as const }
    : null;
}
