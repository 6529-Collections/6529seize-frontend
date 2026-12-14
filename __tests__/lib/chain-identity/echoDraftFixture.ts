import type { Hex } from "viem";
import type {
  ChainDraft,
  ChainDraftRequest,
} from "@/lib/chain-identity/gateway";
import { digestOf } from "@/lib/chain-identity/operation";

const ZERO32: Hex = `0x${"00".repeat(32)}`;
const NETWORK_ID: Hex = `0x${"ab".repeat(32)}`;

/**
 * A draft of exactly what `request` asks, at the nonce it asks for, else at
 * `headNonce` (the gateway's pick). Its txId is the digest of its typed
 * data under this site's pinned types, as verifyDraft checks.
 */
export function echoDraft(
  request: ChainDraftRequest,
  primaryType: string,
  headNonce: bigint,
  { expiresAt, maxFee = "100" }: { expiresAt: number; maxFee?: string }
): ChainDraft {
  const keyType = request.keyType ?? 1;
  const header = {
    ruleVersion: 7,
    principal: request.principal ?? ZERO32,
    keyType,
    keyId:
      keyType === 2
        ? request.keyId
        : `0x${(request.signer ?? "0x").slice(2).toLowerCase().padStart(64, "0")}`,
    authRef: keyType === 2 ? request.authRef : ZERO32,
    nonceLane: request.nonceLane ?? 0,
    nonce: request.nonce ?? headNonce.toString(),
    notBefore: String(expiresAt - 3_600_000),
    expiresAt: String(expiresAt),
    ethRefNumber: "0",
    ethRefHash: ZERO32,
    feeMode: 3,
    sponsorRef: ZERO32,
    maxFee,
    maxWork: "300000",
    tipPerRU: "0",
  };
  const typedData = {
    domain: { name: "6529 Network", version: "1", salt: NETWORK_ID },
    primaryType,
    types: {},
    message: { header, body: request.body },
  };
  return {
    txId: digestOf(typedData),
    opType: 0,
    opName: null,
    opVersion: 1,
    typedData,
    unsigned: "0x4001",
    envelope: { networkId: NETWORK_ID, header: {} },
    signatures: [],
    fee: { maxWork: "300000", worst: "50", maxFee, sizeBytes: 300 },
  };
}
