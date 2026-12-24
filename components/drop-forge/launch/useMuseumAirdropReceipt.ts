import { useState, useSyncExternalStore } from "react";
import { isHash, type Hash } from "viem";
import type { LaunchMuseumReceipt } from "@/components/drop-forge/launch/view/types";

function subscribeToMuseumReceiptStorage(onChange: () => void) {
  globalThis.addEventListener("storage", onChange);
  return () => globalThis.removeEventListener("storage", onChange);
}

function readStoredMuseumReceipt(key: string): Hash | null {
  try {
    const hash = globalThis.localStorage.getItem(key);
    return hash && isHash(hash) ? hash : null;
  } catch {
    return null;
  }
}

function storeMuseumReceipt(key: string, hash: Hash) {
  try {
    globalThis.localStorage.setItem(key, hash);
  } catch {
    // The verified receipt remains available on the current page.
  }
}

export function useMuseumAirdropReceipt(
  chainId: number,
  contract: string,
  claimId: number
) {
  const key = `drop-forge:museum-receipt:${chainId}:${contract}:${claimId}`;
  const [confirmed, setConfirmed] = useState<{ key: string; hash: Hash }>();
  const storedHash = useSyncExternalStore(
    subscribeToMuseumReceiptStorage,
    () => readStoredMuseumReceipt(key),
    () => null
  );
  const hash = confirmed?.key === key ? confirmed.hash : storedHash;
  const receipt: LaunchMuseumReceipt | undefined = hash
    ? { hash, chainId }
    : undefined;
  function rememberReceipt(confirmedHash: Hash) {
    storeMuseumReceipt(key, confirmedHash);
    setConfirmed({ key, hash: confirmedHash });
  }

  return { receipt, rememberReceipt };
}
