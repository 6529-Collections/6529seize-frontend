import type { StreamClients } from "@6529-collections/stream-sdk";
import { createClient, custom, numberToHex } from "viem";

import { getStreamClient, STREAM_CHAIN } from "./clientSource";
import type { CreateIo, SigningIo } from "./create";

/**
 * The SDK's clients for an action run through the site's sender: the SDK's
 * `sendTransaction` and `signTypedData` hooks hand each transaction and each
 * message to the step's io, which sends through the connected wallet (wagmi)
 * and reports progress to StepRunner and TxStatus. The SDK still reads,
 * simulates and waits for each receipt on the shared read client.
 *
 * The wallet client only names the account and the chain the SDK checks
 * before each step; it never sends, so it is a bare client without viem's
 * wallet actions (which would otherwise sit in modules the site root shares). The site's sender passes the chain to the
 * wallet with every transaction, so a wallet on another network is refused
 * there.
 */
export function streamClientsFor(io: CreateIo | SigningIo): StreamClients {
  const wallet = createClient({
    account: io.account,
    chain: STREAM_CHAIN,
    transport: custom({
      request: ({ method }: { method: string }) =>
        method === "eth_chainId"
          ? Promise.resolve(numberToHex(STREAM_CHAIN.id))
          : Promise.reject(new Error(`${method} goes through the site's sender`)),
    }),
  });
  return {
    public: getStreamClient(),
    wallet,
    sendTransaction: async (request) => {
      const receipt = await io.send({
        address: request.to,
        abi: request.abi,
        functionName: request.functionName,
        args: request.args,
        value: request.value === 0n ? undefined : request.value,
      });
      return receipt.transactionHash;
    },
    ...("signTypedData" in io ? { signTypedData: (request) => io.signTypedData(request.typedData) } : {}),
  };
}
