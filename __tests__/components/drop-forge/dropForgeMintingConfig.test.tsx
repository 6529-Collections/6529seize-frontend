/**
 * @jest-environment jsdom
 */
import { renderHook } from "@testing-library/react";
import { mainnet, sepolia } from "wagmi/chains";

const mockChainId = { value: mainnet.id as number };
jest.mock("wagmi", () => ({ useChainId: () => mockChainId.value }));
jest.mock("@/config/env", () => ({ publicEnv: {} }));

import { DropForgeMintingMode, useDropForgeMintingConfig } from "@/components/drop-forge/drop-forge-config";
import { publicEnv } from "@/config/env";

const mockEnv = publicEnv as { DROP_FORGE_TESTNET?: boolean; STREAM_ENABLED?: boolean };

beforeEach(() => {
  delete mockEnv.DROP_FORGE_TESTNET;
  delete mockEnv.STREAM_ENABLED;
  mockChainId.value = mainnet.id;
});

describe("useDropForgeMintingConfig", () => {
  it("uses the testnet contract on Sepolia when DROP_FORGE_TESTNET is on", () => {
    mockEnv.DROP_FORGE_TESTNET = true;
    mockChainId.value = sepolia.id;
    const { result } = renderHook(() => useDropForgeMintingConfig());
    expect(result.current.mode).toBe(DropForgeMintingMode.TESTNET);
    expect(result.current.chain.id).toBe(sepolia.id);
  });

  it("stays on mainnet for a wallet on Sepolia when only STREAM_ENABLED is on", () => {
    mockEnv.STREAM_ENABLED = true;
    mockChainId.value = sepolia.id;
    const { result } = renderHook(() => useDropForgeMintingConfig());
    expect(result.current.mode).toBe(DropForgeMintingMode.MAINNET);
    expect(result.current.chain.id).toBe(mainnet.id);
  });

  it("stays on mainnet for a mainnet wallet with DROP_FORGE_TESTNET on", () => {
    mockEnv.DROP_FORGE_TESTNET = true;
    const { result } = renderHook(() => useDropForgeMintingConfig());
    expect(result.current.mode).toBe(DropForgeMintingMode.MAINNET);
  });
});
