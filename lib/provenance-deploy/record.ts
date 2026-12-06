import type { Address, Hex } from "viem";
import { REGISTRY_RELEASE } from "./build";
import type { DeploymentCheck, OwnerCheck } from "./checks";
import { CREATE2_DEPLOYER } from "./create2";

export interface RecordInput {
  readonly chainId: number;
  readonly chainName: string;
  readonly registry: Address;
  readonly owner: OwnerCheck;
  readonly salt: Hex;
  readonly saltPhrase: string | null;
  readonly initCodeHash: Hex;
  readonly deployer: Address | null;
  readonly transaction: Hex | null;
  readonly block: bigint | null;
  readonly gasUsed: bigint | null;
  readonly gasLimit: bigint | null;
  readonly check: DeploymentCheck;
  /** Hosts that answered the reads after deployment, such as "the wallet" and an RPC host name. */
  readonly endpoints: readonly string[];
  /** What the deployer says about a second person's recompute; the chain cannot confirm it. */
  readonly secondCheck: string | null;
  readonly writtenAt: Date;
}

/**
 * A release record in the shape of the contract repository's `deployments/*.json`, for the
 * institution to review and keep. Chain facts in it can be checked against the chain; the second
 * check is the deployer's own statement.
 */
export function releaseRecord(input: RecordInput): Record<string, unknown> {
  const date = input.writtenAt.toISOString().slice(0, 10);
  const owner =
    input.owner.kind === "safe"
      ? {
          address: input.owner.address,
          kind: "Safe",
          owners: input.owner.owners,
          threshold: input.owner.threshold,
          version: input.owner.version,
        }
      : {
          address: input.owner.address,
          kind:
            input.owner.kind === "wallet" ? "account without code" : "contract",
        };
  return {
    $comment: `Release record of a ProvenanceRegistry ${REGISTRY_RELEASE.tag} registry, written by the 6529.io deploy wizard on ${date}. Chain facts in it can be checked against chain ${input.chainId}; deployment.secondCheck is the deployer's statement.`,
    chainId: input.chainId,
    chain: input.chainName,
    contract: {
      release: REGISTRY_RELEASE.tag,
      repository: REGISTRY_RELEASE.repository,
      tagCommit: REGISTRY_RELEASE.commit,
      runtimeCodeHash: REGISTRY_RELEASE.runtimeCodeHash,
      runtimeBytes: REGISTRY_RELEASE.runtimeCodeBytes,
      creationCodeHash: REGISTRY_RELEASE.creationCodeHash,
      creationBytes: REGISTRY_RELEASE.creationCodeBytes,
      interfaceId: REGISTRY_RELEASE.interfaceId,
    },
    registry: input.registry,
    owner,
    deployment: {
      factory: CREATE2_DEPLOYER,
      salt: input.salt,
      saltPreimage: input.saltPhrase,
      initCodeHash: input.initCodeHash,
      predictedAddress: input.registry,
      deployer: input.deployer,
      secondCheck: {
        stepThreeMet: input.secondCheck !== null,
        statement:
          input.secondCheck ?? "No second person recomputed the values.",
      },
      transaction: input.transaction,
      block: input.block === null ? null : Number(input.block),
      gasUsed: input.gasUsed === null ? null : Number(input.gasUsed),
      gasLimit: input.gasLimit === null ? null : Number(input.gasLimit),
      checkedAfter: {
        atBlock: Number(input.check.blockNumber),
        owner: input.check.owner,
        pendingOwner: input.check.pendingOwner,
        runtimeCodeHash: input.check.codeHash,
        supportsInterface: input.check.interfacesMatch
          ? `true for 0x01ffc9a7 and ${REGISTRY_RELEASE.interfaceId}, false for 0xffffffff`
          : "did not answer as the release's interface",
        endpoints: input.endpoints,
      },
    },
  };
}

/** The record as the file the wizard offers: two-space JSON with a final newline. */
export function releaseRecordJson(input: RecordInput): string {
  return `${JSON.stringify(releaseRecord(input), null, 2)}\n`;
}
