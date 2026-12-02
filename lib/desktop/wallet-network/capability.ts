import { configuredNetworkId } from "./networkId";
import { walletNetworkHash } from "./table";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Whether the shell asks the browser wallet to sign 6529 Network changes
 * with exactly this website's table and network: `capabilities()` (version
 * 1) lists `eth_signTypedData_v4` and reports `networkSignatures` equal to
 * the SHA-256 of this website's canonical table for this build's network.
 * Otherwise no 6529 Network signature is sent. Loaded on demand, so the
 * table stays out of every page's first load.
 */
export function walletBridgeSignsNetwork(value: unknown): boolean {
  const networkId = configuredNetworkId();
  return (
    networkId !== null &&
    isRecord(value) &&
    value["version"] === 1 &&
    Array.isArray(value["methods"]) &&
    (value["methods"] as readonly unknown[]).includes("eth_signTypedData_v4") &&
    value["networkSignatures"] === walletNetworkHash(networkId)
  );
}
