import type { Hex } from "viem";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import { chainOperation, type ChainOperationRequest } from "./ops";

/**
 * Wave settings on the 6529 Network: WAVE_POLICY_REPLACE (0x0502) at the
 * wave's own scope, rule version 7 (P40 7.6; P61 1.15). Wallet-only: the
 * chain refuses it from a session key. Field names follow chain-tx
 * `schema.rs`.
 */

export interface ChainGroupRef {
  readonly groupId: Hex;
  /** 0 follows the group's current version; else a pinned version. */
  readonly version: number;
}

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const ZERO_GROUP: ChainGroupRef = { groupId: ZERO_WORD, version: 0 };
const WORD = /^0x[0-9a-f]{64}$/i;
const CID_BYTES = /^0x01[0-9a-f]{70,72}$/i;
const UINT32_MAX = 0xffffffff;

const word = (value: Hex, field: string): Hex => {
  if (!WORD.test(value)) {
    throw new RangeError(`${field} is not a 32-byte id`);
  }
  return value.toLowerCase() as Hex;
};

const groupRef = (ref: ChainGroupRef, field: string): ChainGroupRef => {
  if (!Number.isInteger(ref.version) || ref.version < 0 || ref.version > UINT32_MAX) {
    throw new RangeError(`${field} version is out of range`);
  }
  return { groupId: word(ref.groupId, field), version: ref.version };
};

/**
 * WAVE_POLICY_REPLACE at the wave's scope: the wave's three groups and its
 * document, all four a complete replacement. Every field of a decision's
 * scope is absent or zero, and the controller stays (both are spelled out,
 * so the draft check covers every field of the body: an absent optional is
 * the zero value in EIP-712, chain-spec 2.8).
 */
export function wavePolicyReplace(
  principal: Hex,
  actor: ChainActor,
  input: {
    readonly waveId: Hex;
    readonly expectedVersion: number;
    readonly readGroup: ChainGroupRef;
    readonly postGroup: ChainGroupRef;
    readonly adminGroup: ChainGroupRef;
    readonly metadataCid: Hex;
  }
): ChainOperationRequest {
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    input.expectedVersion > UINT32_MAX
  ) {
    throw new RangeError("expectedVersion is out of range");
  }
  if (!CID_BYTES.test(input.metadataCid)) {
    throw new RangeError("metadataCid is not a CID");
  }
  return chainOperation(
    "WAVE_POLICY_REPLACE",
    "WavePolicyReplace",
    principal,
    actor,
    {
      waveId: word(input.waveId, "waveId"),
      expectedVersion: input.expectedVersion,
      decisionId: null,
      expectedConfigVersion: 0,
      newController: null,
      readGroup: groupRef(input.readGroup, "readGroup"),
      postGroup: groupRef(input.postGroup, "postGroup"),
      adminGroup: groupRef(input.adminGroup, "adminGroup"),
      submitGroup: ZERO_GROUP,
      voteGroup: ZERO_GROUP,
      metadataCid: input.metadataCid.toLowerCase(),
      decision: null,
    }
  );
}
