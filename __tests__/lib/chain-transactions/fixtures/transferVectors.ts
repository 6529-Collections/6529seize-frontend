import type { Hex } from "viem";

/**
 * BALANCE_TRANSFER and PENDING_CLAIM test vectors copied from 6529validator
 * at release 0.31.10. Only the values these tests use are here, as the
 * files give them.
 *
 * From `crates/chain-tx/vectors/spec/chain-spec-vectors.json` (sha256 of
 * the file: f2444b2ef9237e6679e0b9be1a06798dcd89ce82a6f98ce03c62ce1a1cf3097d):
 *
 * - `1.tx.T4`: a signed BALANCE_TRANSFER to an address, with its
 *   encodeType, type hash, txId, CE body and size.
 * - `1.shared.stateless[11]`: a signed PENDING_CLAIM of one item with a
 *   co-signer, which passes admission's steps 1 to 8. The file gives no
 *   txId for it.
 *
 * From `vectors/sm/ledger/conservation.json` (sha256 of the file:
 * a5297d225bdfde3840dfd166244a741cf2ccb9ea54e227a5909ae83eb589afa4): the
 * PENDING_CLAIM cases admission refuses for their body, with each
 * receipt's code and detail (`field << 16 | item`). The ids are the file's
 * pendingIds, each `0x0905` and 60 hex digits ending in the number given.
 *
 * PendingClaim's type hash is published nowhere; it is computed here from
 * the registry's body type (chain-tx `schema.rs` 0x0903) under the header
 * with tipPerRU, as BalanceTransfer's is, which matches the published one.
 */

export const T4_BALANCE_TRANSFER = {
  networkId:
    "0x25e6b17a932ef0ac9ee3d4931c7fa43f6a90758493f8939617d28dbfe043a070" as Hex,
  encodeType:
    "BalanceTransfer(TxHeader header,BalanceTransferBody body)BalanceTransferBody(bytes32 assetId,uint128 amount,uint8 recipientKind,bytes32 recipient,bytes32 memo)TxHeader(uint32 ruleVersion,bytes32 principal,uint8 keyType,bytes32 keyId,bytes32 authRef,uint32 nonceLane,uint64 nonce,uint64 notBefore,uint64 expiresAt,uint64 ethRefNumber,bytes32 ethRefHash,uint8 feeMode,bytes32 sponsorRef,uint128 maxFee,uint64 maxWork,uint128 tipPerRU)",
  typeHash:
    "0xe30b494b7056a6047105c25d54e7fc68f3883975146302c2568625e8a98c707d" as Hex,
  txId: "0xab3d0b7cebba80dc423d8e01577a8c97ef79ef33acada7818d5b52455c3f7b78" as Hex,
  ceBody:
    "0x805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e00000000000000015af1d78b58c4000002000000000000000000000000ee5c9c469ad48537b6385396cdf815551289f27100" as Hex,
  signedTx:
    "0x4001000125e6b17a932ef0ac9ee3d4931c7fa43f6a90758493f8939617d28dbfe043a0700000000115e9bf487b79f2785b7026f2949f2affad63173af06313474317113737581a970100000000000000000000000045fecbe4e9dbbb1ffb5a27ebb4eb78f7d0fde9f000000000000000000000000001000001a1cd44ca80000001a1cd7bb90000030000000000000000000de0b6b3a764000000000000000186a00000000000000000000000000000000009010001805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e00000000000000015af1d78b58c4000002000000000000000000000000ee5c9c469ad48537b6385396cdf815551289f2710000000001000100000041f059404fac49f27bb50f3e230d28c73bf2c1ab20ac326d79918392d8945ed63154386a1e6ed933112b91c613367579820265b874afe0a10cb580dc772a776e3e1b00000000" as Hex,
  size: 342,
} as const;

export const SHARED_PENDING_CLAIM = {
  signedTx:
    "0x4001000125e6b17a932ef0ac9ee3d4931c7fa43f6a90758493f8939617d28dbfe043a07000000001fd4fa11d378cbb260469505aeadcd210caf4a5d3cf24034093c991d336510beb01000000000000000000000000037f2707955e5ba3bc72b9196782ccf4aed6109600000000000000000000000000000001a1cd44ca80000001a1cd7bb90000030000000000000000000de0b6b3a764000000000000000186a000000000000000000000000000000000090300010000000144eb3d19d820564a5d8ed123a303a1518d5b2077ed2cbff15041702cd05d94b4000000020001000000410991cc24c44c926b22b8809dcdf52bf2a06627ac43d6aed344696820bf4695075228c46e9ea901f4ae8f4b6d6bd0e0c1d2a761a5252611474f582bf8833424d01b00000000020100000041b5c2af06eba7cb71802ca3a218ff7b5117ee4494fa31ddcd472513ecbbd566ee472fd6335db2d0505376b88d45992d814e2096cca10cc35053d042915d698f411c00000000" as Hex,
  pendingId:
    "0x44eb3d19d820564a5d8ed123a303a1518d5b2077ed2cbff15041702cd05d94b4" as Hex,
} as const;

export const PENDING_CLAIM_TYPES = {
  bodyType: "PendingClaimBody(bytes32[] pendingIds)",
  typeHash:
    "0x66536801abc866d79dc35cc1c4dd233d8e4f5ef82b2d6c6c73d91371c2bb3eed" as Hex,
} as const;

/** A conservation.json pendingId: `0x0905`, zeros, then `n` in hex. */
export const pendingIdOf = (n: number): Hex =>
  n === 0
    ? `0x${"00".repeat(32)}`
    : `0x0905${n.toString(16).padStart(60, "0")}`;

/**
 * conservation.json's refused claims: the ids (by number, as above) and
 * the receipt's `[code, detail]`.
 */
export const CLAIM_REFUSALS: readonly {
  readonly id: string;
  readonly ids: readonly number[];
  readonly result: readonly [number, number];
}[] = [
  { id: "inadmissible/claim-none", ids: [], result: [0x010d, 65536] },
  { id: "inadmissible/claim-id-zero", ids: [0, 1], result: [0x010d, 65537] },
  { id: "inadmissible/claim-twice", ids: [1, 1], result: [0x010c, 0] },
  { id: "inadmissible/claim-out-of-order", ids: [2, 1], result: [0x010c, 0] },
  {
    id: "inadmissible/claim-seventeen",
    ids: Array.from({ length: 17 }, (_, k) => k + 1),
    result: [0x0109, 0],
  },
];
