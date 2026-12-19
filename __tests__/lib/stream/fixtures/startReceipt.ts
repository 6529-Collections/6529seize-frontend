import { saleId } from "@6529-collections/stream-sdk";
import { encodeAbiParameters, encodeEventTopics, zeroAddress, zeroHash, type Address, type TransactionReceipt } from "viem";

import { englishAuctionAbi } from "@/lib/stream/abis";
import { getStreamInstance } from "@/lib/stream/instances";

export const blockHash = "0x1111111111111111111111111111111111111111111111111111111111111111";
export const transactionHash = "0x2222222222222222222222222222222222222222222222222222222222222222";

export function startReceipt(token: Address, ids: readonly bigint[]): TransactionReceipt {
  const block = { blockHash, transactionHash, blockNumber: 19n };
  const logs = ids.map((tokenId, logIndex) => ({
    ...block,
    address: getStreamInstance().addresses.englishAuction,
    removed: false,
    logIndex,
    transactionIndex: 0,
    topics: encodeEventTopics({
      abi: englishAuctionAbi,
      eventName: "SaleStarted",
      args: { saleId: saleId(token, tokenId), token, tokenId },
    }),
    data: encodeAbiParameters(
      [{ type: "bytes32" }, { type: "address" }, { type: "uint256" }, { type: "uint64" }, { type: "uint64" }],
      [zeroHash, zeroAddress, 0n, 100n, 200n]
    ),
  }));
  return { ...block, logs, status: "success" } as unknown as TransactionReceipt;
}

export const confirmationReads = {
  getBlock: async () => ({ number: 19n, hash: blockHash }),
  getChainId: async () => 11_155_111,
  getTransaction: async () => ({ hash: transactionHash, chainId: 11_155_111, blockHash, blockNumber: 19n }),
};
