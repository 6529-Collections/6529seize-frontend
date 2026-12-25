import "@/i18n/namespaces/provenance-wizard";
import type { MessageKey } from "@/i18n/messages";
import type { OwnerCheck } from "@/lib/provenance-deploy/checks";
import {
  NETWORK_PRESETS,
  isTestChain,
  parseChainId,
  parseRpcUrl,
  presetFor,
  type NetworkPreset,
} from "@/lib/provenance-site/networks";
import type { StepState } from "./parts";

/** The network the visitor chose, resolved to what the checks need. */
export interface ChosenNetwork {
  readonly chainId: number;
  readonly rpcUrl: string;
  readonly name: string;
  readonly slug: string;
  readonly currency: string;
  readonly testnet: boolean;
  readonly preset: NetworkPreset | undefined;
}

export type NetworkChoice = number | "other";

export const DEFAULT_CHAIN_ID = 11155111;

export type Resolved =
  | { readonly ok: true; readonly network: ChosenNetwork }
  | { readonly ok: false; readonly error: MessageKey };

export function resolveNetwork(
  choice: NetworkChoice,
  rpcText: string,
  chainText: string,
  coinText: string
): Resolved {
  const rpcUrl = parseRpcUrl(rpcText);
  if (choice !== "other") {
    const preset = presetFor(choice) ?? NETWORK_PRESETS[0]!;
    if (rpcUrl === null)
      return { ok: false, error: "provenance.wizard.network.invalidRpc" };
    return {
      ok: true,
      network: {
        chainId: preset.chainId,
        rpcUrl,
        name: preset.name,
        slug: preset.slug,
        currency: preset.currency,
        testnet: preset.testnet,
        preset,
      },
    };
  }
  const chainId = parseChainId(chainText);
  if (chainId === null)
    return { ok: false, error: "provenance.wizard.network.invalidChainId" };
  if (rpcUrl === null)
    return { ok: false, error: "provenance.wizard.network.invalidRpc" };
  const preset = presetFor(chainId);
  return {
    ok: true,
    network: {
      chainId,
      rpcUrl,
      name: preset?.name ?? `chain ${chainId}`,
      slug: preset?.slug ?? `chain-${chainId}`,
      currency: preset?.currency ?? (coinText.trim() || "ETH"),
      testnet: isTestChain(chainId),
      preset,
    },
  };
}

/**
 * Whether the owner may own a registry on this network. A Safe always may. A plain wallet may only
 * on a test network, as `script/Deploy.s.sol` allows only there with `PROVENANCE_TEST_NETWORK`. Any
 * other contract may once the visitor says they control it.
 */
export function ownerAcceptable(
  owner: OwnerCheck,
  testnet: boolean,
  contractAcknowledged: boolean
): boolean {
  if (owner.kind === "safe") return true;
  if (owner.kind === "wallet") return testnet;
  return contractAcknowledged;
}

/** A step's state from whether the steps before it are done and whether it is. */
export function stepState(
  ready: boolean,
  done: boolean,
  attention = false
): StepState {
  if (!ready) return "waiting";
  if (done) return "done";
  return attention ? "attention" : "todo";
}

/**
 * Query string for the explorer and governance pages. A named network is read through the page's
 * own endpoint, so the endpoint goes into the link only for a chain without a preset, where the
 * explorer fills it in and waits for the visitor to read.
 */
export function registryQuery(
  chainId: number,
  registry: string,
  rpcUrl: string
): string {
  const params = new URLSearchParams({ chain: String(chainId), registry });
  if (presetFor(chainId) === undefined) params.set("rpc", rpcUrl);
  return params.toString();
}
