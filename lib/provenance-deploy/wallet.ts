import "client-only";
import {
  decodeFunctionResult,
  encodeFunctionData,
  isHex,
  toHex,
  type Address,
  type Hex,
} from "viem";
import type { Eip1193Provider } from "@/lib/provenance-core/governance";
import type { NetworkPreset } from "@/lib/provenance-site/networks";
import { CREATE2_DEPLOYER } from "./create2";
import {
  REGISTRY_READ_ABI,
  WrongChainError,
  type RegistryReads,
} from "./checks";

const CHAIN_NOT_ADDED = 4902;

function errorCode(error: unknown): number | string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const value = error as { code?: number | string; cause?: unknown };
  return value.code ?? errorCode(value.cause);
}

export async function walletChainId(
  provider: Eip1193Provider
): Promise<number> {
  return Number(await provider.request({ method: "eth_chainId" }));
}

/**
 * Asks the wallet to switch to the chain, and to add it first when the wallet does not know it and
 * the page has its details. Throws WrongChainError when the wallet is still on another chain.
 */
export async function switchWalletChain(
  provider: Eip1193Provider,
  chainId: number,
  preset: NetworkPreset | undefined
): Promise<void> {
  if ((await walletChainId(provider)) === chainId) return;
  const hex = toHex(chainId);
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: hex }],
    });
  } catch (error) {
    if (errorCode(error) !== CHAIN_NOT_ADDED || preset === undefined)
      throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: hex,
          chainName: preset.name,
          nativeCurrency: {
            name: preset.currency,
            symbol: preset.currency,
            decimals: 18,
          },
          rpcUrls: [preset.rpcUrl],
          blockExplorerUrls: [preset.explorerUrl],
        },
      ],
    });
  }
  const after = await walletChainId(provider);
  if (after !== chainId) throw new WrongChainError(chainId, after);
}

/**
 * Sends the deployment from the connected account: to the CREATE2 deployer, no value, the given
 * data and gas limit. The wallet sets the fees and asks the visitor to confirm. The wallet's chain
 * is read again just before, so a switch made in the wallet after the checks stops the send.
 */
export async function sendDeployment(
  provider: Eip1193Provider,
  input: {
    readonly chainId: number;
    readonly from: Address;
    readonly data: Hex;
    readonly gasLimit: bigint;
  }
): Promise<Hex> {
  const current = await walletChainId(provider);
  if (current !== input.chainId)
    throw new WrongChainError(input.chainId, current);
  const hash = await provider.request({
    method: "eth_sendTransaction",
    params: [
      {
        chainId: toHex(input.chainId),
        from: input.from,
        to: CREATE2_DEPLOYER,
        value: "0x0",
        data: input.data,
        gas: toHex(input.gasLimit),
      },
    ],
  });
  if (typeof hash !== "string" || !isHex(hash) || hash.length !== 66)
    throw new Error("The wallet did not return a transaction hash.");
  return hash;
}

/**
 * Reads a registry through the wallet's own provider, a second source beside the page's endpoint.
 * Each read is one request with no retry, so a wallet that cannot answer is reported at once.
 */
export function walletReads(
  provider: Eip1193Provider,
  address: Address
): RegistryReads {
  return {
    code: async (blockNumber) => {
      const code = await provider.request({
        method: "eth_getCode",
        params: [address, toHex(blockNumber)],
      });
      return typeof code === "string" && isHex(code) ? code : undefined;
    },
    call: async (functionName, args, blockNumber) => {
      const data = encodeFunctionData({
        abi: REGISTRY_READ_ABI,
        functionName,
        args,
      } as never);
      const result = await provider.request({
        method: "eth_call",
        params: [{ to: address, data }, toHex(blockNumber)],
      });
      if (typeof result !== "string" || !isHex(result))
        throw new Error("The wallet returned no call result.");
      return decodeFunctionResult({
        abi: REGISTRY_READ_ABI,
        functionName,
        data: result,
      } as never);
    },
  };
}
