/** @jest-environment node */
import { CURRENCY_ETH } from "@6529-collections/stream-sdk";
import {
  encodeAbiParameters,
  getAbiItem,
  pad,
  parseAbiParameters,
  toEventSelector,
  toHex,
  type TransactionReceipt,
} from "viem";

import { editionAuctionAbi as abi } from "@/lib/stream/abis";
import { refundRoute } from "@/lib/stream/refundRoute";

type Log = TransactionReceipt["logs"][number];
const bidClaimed = toEventSelector(getAbiItem({ abi, name: "BidClaimed" }));
const credited = toEventSelector(getAbiItem({ abi, name: "Credited" }));
const sale = toHex(7n, { size: 32 });

const viewer = "0x0000000000000000000000000000000000000529";
const auction = "0x0000000000000000000000000000000000000530";
const recipient = "0x0000000000000000000000000000000000000531";

function claim(bidId = 1n, to: typeof viewer | typeof recipient = viewer): Log {
  return {
    address: auction,
    blockHash: toHex(1, { size: 32 }),
    blockNumber: 1n,
    transactionHash: toHex(2, { size: 32 }),
    transactionIndex: 0,
    logIndex: 0,
    removed: false,
    topics: [bidClaimed, sale, toHex(bidId, { size: 32 }), pad(viewer)],
    data: encodeAbiParameters(parseAbiParameters("address,uint256,uint256"), [
      to,
      1n,
      35n,
    ]),
  };
}

function credit(amount = 35n): Log {
  return {
    ...claim(),
    logIndex: 1,
    topics: [credited, pad(viewer), pad(CURRENCY_ETH), sale],
    data: toHex(amount, { size: 32 }),
  };
}

function route(logs: Log[], bidId = 1n) {
  return refundRoute(
    { logs, status: "success" },
    { auction, saleId: 7n, bidId, refund: 35n },
    viewer
  );
}

describe("edition bid claim receipts", () => {
  it("identifies the actual direct recipient, even when different from the bidder", () => {
    expect(route([claim(1n, recipient)])).toEqual({
      kind: "direct",
      recipient,
    });
  });

  it("finds a credit after an intervening mint but ignores another contract's event", () => {
    const mint = { ...claim(), address: recipient, topics: [] } satisfies Log;
    expect(route([claim(), mint, credit()])).toEqual({ kind: "credit" });
    expect(route([claim(), { ...credit(), address: recipient }])).toEqual({
      kind: "direct",
      recipient: viewer,
    });
  });

  it("does not attribute a later bid's equal credit to the first bid in a batch", () => {
    const batch = [claim(), claim(2n), credit()];
    expect(route(batch)).toEqual({ kind: "direct", recipient: viewer });
    expect(route(batch, 2n)).toEqual({ kind: "credit" });
  });

  it("does not assert a payout when the receipt is missing or inconsistent", () => {
    expect(route([])).toBeNull();
    expect(route([claim(2n)])).toBeNull();
    expect(route([claim(), credit(36n)])).toBeNull();
    expect(
      refundRoute(
        { status: "reverted", logs: [claim()] },
        { auction, saleId: 7n, bidId: 1n, refund: 35n },
        viewer
      )
    ).toBeNull();
  });
});
