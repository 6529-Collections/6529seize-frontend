import type { Hex } from "viem";
import { objectId } from "@/lib/chain/codec/ids";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import { chainOperation, type ChainOperationRequest } from "./ops";
import type { ChainGroupRef } from "./settingsOps";

/**
 * A new wave on the 6529 Network: WAVE_CREATE (0x0501), rule version 7
 * (P40 7.5). Wallet-only: the chain refuses it from a session key. The
 * signer's identity is the wave's principal and, with no controller named,
 * its controller, which the chain gives the wave's ADMIN role. Subwaves
 * don't exist on the chain: a subwave is a wave whose document names its
 * parent. Field names follow chain-tx `schema.rs`.
 */

/** The `kind` of a wave's ObjectId: WAVE_CREATE's operation type. */
const WAVE_KIND = 0x0501;
/** `waveType` 1, CHAT: the only type the chain takes (D143). */
const WAVE_TYPE_CHAT = 1;

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const WORD = /^0x[0-9a-f]{64}$/i;
const ZERO = /^0x0{64}$/i;
const UINT32_MAX = 0xffffffff;
/** A raw sha2-256 CIDv1, as the chain takes a wave's document (0x0111). */
const RAW_SHA256_CID = /^0x01551220[0-9a-f]{64}$/i;

/** No group: anyone, or for the admin group, only the controller. */
export const NO_GROUP: ChainGroupRef = { groupId: ZERO_WORD, version: 0 };

/** The id the chain gives the wave a WAVE_CREATE makes. */
export const createdWaveId = (txId: Hex): Hex =>
  objectId(txId, 0, WAVE_KIND).toLowerCase() as Hex;

const groupRef = (ref: ChainGroupRef, field: string): ChainGroupRef => {
  if (!WORD.test(ref.groupId)) {
    throw new RangeError(`${field} is not a 32-byte id`);
  }
  if (
    !Number.isInteger(ref.version) ||
    ref.version < 0 ||
    ref.version > UINT32_MAX
  ) {
    throw new RangeError(`${field} version is out of range`);
  }
  // The chain refuses a version on no group (0x010D).
  if (ZERO.test(ref.groupId) && ref.version !== 0) {
    throw new RangeError(`${field} pins a version of no group`);
  }
  return { groupId: ref.groupId.toLowerCase() as Hex, version: ref.version };
};

/**
 * WAVE_CREATE for a chat wave whose controller is the signer's identity:
 * `controller` is absent, which the chain reads as the principal (and
 * EIP-712 as the zero word, chain-spec 2.8). Each group is a chain group
 * id with version 0, following its current version, or NO_GROUP.
 */
export function waveCreate(
  principal: Hex,
  actor: ChainActor,
  input: {
    readonly readGroup: ChainGroupRef;
    readonly postGroup: ChainGroupRef;
    readonly adminGroup: ChainGroupRef;
    readonly metadataCid: Hex;
  }
): ChainOperationRequest {
  if (!RAW_SHA256_CID.test(input.metadataCid)) {
    throw new RangeError("metadataCid is not a raw sha2-256 CID");
  }
  return chainOperation("WAVE_CREATE", "WaveCreate", principal, actor, {
    waveType: WAVE_TYPE_CHAT,
    controller: null,
    readGroup: groupRef(input.readGroup, "readGroup"),
    postGroup: groupRef(input.postGroup, "postGroup"),
    adminGroup: groupRef(input.adminGroup, "adminGroup"),
    metadataCid: input.metadataCid.toLowerCase(),
  });
}
