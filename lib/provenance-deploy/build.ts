import type { Hex } from "viem";
import codeSnapshot from "@/lib/provenance-core/abi/ProvenanceRegistry.code.json";
import snapshotPin from "@/lib/provenance-core/abi/pin.json";

/**
 * The contract release the deploy wizard deploys, as the copied toolkit pins it:
 * `lib/provenance-core/abi/pin.json` names the tag and commit, and `ProvenanceRegistry.code.json`
 * is the tag's `test/snapshots/ProvenanceRegistry.code.json`, with its code hashes. The creation
 * code itself is in `ProvenanceRegistry.creation.json`, built from a clean clone of the tag; the
 * wizard hashes it in the browser and refuses to deploy unless the hash is `creationCodeHash`.
 */
export interface RegistryRelease {
  readonly repository: string;
  readonly tag: string;
  readonly commit: Hex;
  readonly creationCodeHash: Hex;
  readonly creationCodeBytes: number;
  readonly runtimeCodeHash: Hex;
  readonly runtimeCodeBytes: number;
  readonly interfaceId: Hex;
}

export const REGISTRY_RELEASE: RegistryRelease = {
  repository: snapshotPin.repository,
  tag: snapshotPin.tag,
  commit: snapshotPin.commit as Hex,
  creationCodeHash: codeSnapshot.creationCodeHash as Hex,
  creationCodeBytes: codeSnapshot.creationCodeBytes,
  runtimeCodeHash: codeSnapshot.runtimeCodeHash as Hex,
  runtimeCodeBytes: codeSnapshot.runtimeCodeBytes,
  interfaceId: codeSnapshot.interfaceIds.IProvenanceRegistry as Hex,
};

const REPO_URL = `https://github.com/${REGISTRY_RELEASE.repository}`;

/** Links a visitor can open to compare the wizard's values with the tagged release. */
export const RELEASE_LINKS = {
  tag: `${REPO_URL}/tree/${REGISTRY_RELEASE.tag}`,
  snapshot: `${REPO_URL}/blob/${REGISTRY_RELEASE.tag}/test/snapshots/ProvenanceRegistry.code.json`,
  deploying: `${REPO_URL}/blob/main/docs/deploying.md`,
  recompute: `${REPO_URL}/blob/main/docs/deploying.md#3-have-a-second-person-recompute-the-values`,
  deployments: `${REPO_URL}/blob/main/docs/deployments.md`,
  specification: `${REPO_URL}/blob/main/docs/specification.md`,
  gas: `${REPO_URL}/blob/main/docs/gas.md`,
  publishing: `${REPO_URL}/blob/main/docs/publishing.md`,
  security: `${REPO_URL}/blob/main/SECURITY.md`,
  repository: REPO_URL,
} as const;

/** The toolkit's repository, which reads, checks and publishes records. */
export const TOOLKIT_URL =
  "https://github.com/6529-Collections/6529-provenance-app";

/**
 * Loads the tag's creation code. A dynamic import keeps the 24,014 bytes out of every bundle but
 * the wizard's.
 */
export async function loadCreationCode(): Promise<Hex> {
  const file = (await import("./ProvenanceRegistry.creation.json")).default;
  if (
    file.tag !== REGISTRY_RELEASE.tag ||
    file.commit !== REGISTRY_RELEASE.commit
  ) {
    throw new Error(
      `The creation code is from ${file.tag} at ${file.commit}, not ${REGISTRY_RELEASE.tag}.`
    );
  }
  return file.creationCode as Hex;
}
