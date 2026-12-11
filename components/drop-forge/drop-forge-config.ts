"use client";

import { useMemo } from "react";
import { useChainId } from "wagmi";
import { Chain, mainnet, sepolia } from "wagmi/chains";
import { publicEnv } from "@/config/env";
import { MEMES_CONTRACT } from "@/constants/constants";

// 6529Deployer contract
const DROP_FORGE_TESTNET_CONTRACT =
  "0xb84170c1073c7292ed108c3f0d1d2a1f304caa2c";

// prxt contract
// const DROP_FORGE_TESTNET_CONTRACT =
//   "0xb491971ba9d757d1b16feba1a019b60d6b74dc20";

export enum DropForgeMintingMode {
  MAINNET = "MAINNET",
  TESTNET = "TESTNET",
}

export function useDropForgeMintingConfig(): {
  mode: DropForgeMintingMode;
  chain: Chain;
  contract: string;
} {
  const chainId = useChainId();
  // Testnet mode only where Drop Forge's own testnet switch is on: Sepolia can be in
  // the wallet stack for other reasons (6529 Stream's STREAM_ENABLED).
  const isTestnet = publicEnv.DROP_FORGE_TESTNET === true && chainId === sepolia.id;

  return useMemo(() => {
    if (isTestnet) {
      return {
        mode: DropForgeMintingMode.TESTNET,
        chain: sepolia,
        contract: DROP_FORGE_TESTNET_CONTRACT,
      };
    }

    return {
      mode: DropForgeMintingMode.MAINNET,
      chain: mainnet,
      contract: MEMES_CONTRACT,
    };
  }, [isTestnet]);
}
