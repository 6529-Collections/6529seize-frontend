import type { Hex } from "viem";

import type { TxHeader } from "@/lib/chain/codec/envelope";
import { PTDH_BODY_TYPES } from "@/__tests__/lib/chain-ptdh/fixtures/ptdhVectors";

/**
 * Type and transaction vectors for the operations the Transactions page
 * signs, copied from the 6529 validator's reference vectors
 * (`crates/chain-tx/vectors`) at commit 0d5bd14f. Only the values these
 * tests use are here, as the files give them:
 *
 * - `p40/operation-vectors.out.txt` (sha256
 *   0641a31efb67fa423d6cc4feb0401e59ef4f5e241946def36e1a489aad79f16e):
 *   `op.<code>.<NAME>.bodyType` and `.typeHash`, and example E6, a
 *   NONCE_SKIP: its typeHash, ceBody, unsigned bytes and txId, with
 *   `network.NETWORK_ID`, E1's principalId (the principal) and E2's
 *   sessionKeyId (the skipped key). E6's header is the generator's
 *   (`operation-vectors.py`, sha256
 *   a0fcf5568b73c86deaf351e8f3edd67bc26239ad8d02975b22898db0896a1d33):
 *   rule version 1, keyType 1 for the wallet 0x11..11, nonce 2, the window
 *   1800000000000 to 1800003600000, fee mode 0, maxWork 40000, every
 *   other field zero.
 * - `spec/vectors-rv9-identity.json` (sha256
 *   95a87ddadb7d14bf7ffbd82fff23e2ce92c053859717b01e65880b4e6e6f679b):
 *   `rv9Types`, each operation's bodyType and typeHash.
 * - `spec/vectors-statements.json` (sha256
 *   66aa359c583b317674596091a2370e34265389edacb22804332813f9b588111a):
 *   `types`, each statement operation's bodyEncodeType and typeHash.
 * - `spec/vectors-merges.json` (sha256
 *   12aaeefa348c78daf110f108a4620f0fa04b00afa9c0f35d13f815b180e5dd92):
 *   `identityMerge` and `identityMergeStep`: the body, bodyEncodeType,
 *   typeHash, ceBody, header, domainSeparator and txId.
 * - `spec/vectors-ptdh.json` (sha256
 *   f69da20fa7a7ddb75336ba26c404e3b046d749d8304f901100d19ef8bd77bec4):
 *   `ptdhSigners.types` and `.typeHashes` of PtdhEndSetBody and
 *   PtdhRateBody, the hash of the body's own type.
 *
 * PTDH_GRANT's and PTDH_REVOKE's body types come from the same
 * `vectors-ptdh.json`, through its copy
 * `__tests__/lib/chain-ptdh/fixtures/ptdhVectors.ts` (`ptdhSigners.types`
 * and `.typeHashes`); PTDH_GRANT's nests GrantScope and PtdhGrantee[].
 * IDENTITY_JOIN, IDENTITY_REMOVE, DELEGATION_SET, DELEGATION_REVOKE and
 * PENDING_CLAIM have no type vector there; their bodies are held to the
 * chain's own `GET /v1/ops` copy instead.
 */

/**
 * An operation's body type, as EIP-712's encodeType writes it (the body's
 * struct, then each struct it nests, by name), and the hash of its primary
 * type or its body's.
 */
export interface TypeVector {
  readonly bodyType: string;
  readonly typeHash?: Hex;
  readonly bodyTypeHash?: Hex;
}

export const OP_TYPE_VECTORS: Readonly<Record<string, TypeVector>> = {
  IDENTITY_CREATE: {
    bodyType:
      "IdentityCreateBody(bytes16 legacyId,string handle,bytes profileDocCid)",
    typeHash:
      "0xffb2bd77f385fb8298b4b2d9f672ea87a616931438fbb1e2827ea302f29aa396",
  },
  PROFILE_REPLACE: {
    bodyType: "ProfileReplaceBody(uint32 expectedVersion,bytes docCid)",
    typeHash:
      "0x68827d042742b35949d9f54e0540803355d085f7ef4b5fc18b3b6811bf126b39",
  },
  HANDLE_CLAIM: {
    bodyType: "HandleClaimBody(string handle,string expectedCurrent)",
    typeHash:
      "0x355d9f1607d84ecd28a59aa6138d0842cbe4aa2e012be3166e4a3dd8e1dc2dc0",
  },
  NONCE_SKIP: {
    bodyType: "NonceSkipBody(bytes32 keyId,uint32 lane,uint64 newNext)",
    typeHash:
      "0xeee7ab3574b85a6a772228c357c96605411aee5c4df6d623a70fc386156846f2",
  },
  RATING_SET: {
    bodyType:
      "RatingSetBody(uint8 matter,uint8 targetKind,bytes32 target,bytes32 category,string categoryName,int64 value,uint64 priorVersion)",
    typeHash:
      "0x9abea4e9a9542a5944190645461e574cb09a3265d9bbd1cab0c4e818d0fd5dbe",
  },
  BALANCE_TRANSFER: {
    bodyType:
      "BalanceTransferBody(bytes32 assetId,uint128 amount,uint8 recipientKind,bytes32 recipient,bytes32 memo)",
    typeHash:
      "0xe30b494b7056a6047105c25d54e7fc68f3883975146302c2568625e8a98c707d",
  },
  HANDLE_RELEASE: {
    bodyType: "HandleReleaseBody(string expectedCurrent)",
    typeHash:
      "0xcb737236a2b770ee1807210344197495b420e66a3075e7a4ea6f45a7eca3c9df",
  },
  IDENTITY_EXIT: {
    bodyType: "IdentityExitBody(bytes32 from)",
    typeHash:
      "0x72c1b6016ecc3e6b80b346774cc6c5f2227b83392c687988a4713aa07834f044",
  },
  DELEGATION_MANAGER_SET: {
    bodyType:
      "DelegationManagerSetBody(uint8 scope,bytes32 holder,address collection,address delegate,uint16 useCase,uint8 allTokens,bytes32 tokenId,uint64 expiry)",
    typeHash:
      "0x9cee20f214a61e6ccfc45186a5ff3703163ec9d7163b322d6520d7d4921ae1ed",
  },
  DELEGATION_MANAGER_REVOKE: {
    bodyType:
      "DelegationManagerRevokeBody(uint8 scope,bytes32 holder,address collection,address delegate,uint16 useCase,uint8 allTokens,bytes32 tokenId)",
    typeHash:
      "0x67fe5ad9bad6d1352e87a01b1e2e555723b3da08931a2654781b754b1bd23184",
  },
  DELEGATION_RENOUNCE: {
    bodyType:
      "DelegationRenounceBody(uint8 scope,bytes32 holder,address collection,address delegate,uint16 useCase,uint8 allTokens,bytes32 tokenId)",
    typeHash:
      "0xd170c63235545f5216c3d65aa45f5a1ac151645e48cc8b1b4f5713f0c327a57c",
  },
  PROFILE_STATEMENT_SET: {
    bodyType:
      "ProfileStatementSetBody(uint8 slot,uint32 expectedVersion,uint16 type,bytes32 contentHash)",
    typeHash:
      "0xa63cc5e3004b600ec2d6bbd2db012b9fe9a8918f7399988ee08b27af96a4ed7a",
  },
  PROFILE_STATEMENT_REMOVE: {
    bodyType: "ProfileStatementRemoveBody(uint8 slot,uint32 expectedVersion)",
    typeHash:
      "0x92d98bdfec8a7f68e79e4efad3c0c403afb06f50975230d50a7d864b91da7cac",
  },
  IDENTITY_MERGE: {
    bodyType:
      "IdentityMergeBody(bytes32 from,uint8 keepHandle,uint16 maxUnits)",
    typeHash:
      "0x29204b527b9087f84a559da8eafee3e6e9f9eb89a965d61e58d2ccd5695c315c",
  },
  IDENTITY_MERGE_STEP: {
    bodyType: "IdentityMergeStepBody(bytes32 into,uint16 maxUnits)",
    typeHash:
      "0xa263c8b5e17c979ffb3ca73b5f1ffeea451a1e492d3812ce36b7364796c6f083",
  },
  PTDH_END_SET: {
    bodyType: "PtdhEndSetBody(bytes32 grantId,uint32 endDay)",
    bodyTypeHash:
      "0x4e6493c8c1738dea631c0ffaa67377c16f06dfdf222ab82a7d01bbcf242497cd",
  },
  PTDH_RATE: {
    bodyType:
      "PtdhRateBody(uint8 matter,uint8 targetKind,bytes32 target,bytes32 category,string categoryName,int64 value,uint64 priorVersion,bytes32 grantId)",
    bodyTypeHash:
      "0xac756ebaa9fe8fb18b9930fbad338e1cf37137a8da6202e03a6d97100a366027",
  },
  PTDH_GRANT: {
    bodyType: PTDH_BODY_TYPES.PtdhGrantBody.encodeType,
    bodyTypeHash: PTDH_BODY_TYPES.PtdhGrantBody.typeHash,
  },
  PTDH_REVOKE: {
    bodyType: PTDH_BODY_TYPES.PtdhRevokeBody.encodeType,
    bodyTypeHash: PTDH_BODY_TYPES.PtdhRevokeBody.typeHash,
  },
};

/**
 * One transaction whole, as the validator writes it: the network, the
 * header's fields that differ from envelope.ts `txHeader`'s defaults
 * (ruleVersion 1, keyType 1, every other field zero), the body, and the
 * bytes and txId the page must write for them.
 *
 * Where the validator gives only signed bytes (SERVING_GRANT's, in
 * ai/chain-transactions-vectors*.json `signedTx`), the example for the
 * first case form:
 * 1. comes from the file whose case bodies equal the chain's listing
 *    (tests/support/chainOps.ts), and says why, with the file's sha256
 *    and the validator commit;
 * 2. takes `txId` and `ceBody` from the vector;
 * 3. cuts `unsigned` from the vector's `signedTx` where its `ceBody`
 *    ends, never at the length the page's encoder writes, keeps
 *    `signedTx`, and holds `signedTx` to start with `unsigned` and
 *    `unsigned` to end with `ceBody`;
 * 4. is shown to fail with the case tag written as a u8, or
 *    little-endian.
 */
export interface TxExample {
  readonly networkId: Hex;
  readonly header: Partial<TxHeader>;
  readonly body: Readonly<Record<string, unknown>>;
  /** The body's CE bytes, where the file gives them. */
  readonly ceBody?: Hex;
  /**
   * The SignedTx bytes up to and including the body (P40 §13); cut from
   * the signed bytes where the validator gives only those (above).
   */
  readonly unsigned: Hex;
  readonly txId: Hex;
}

/** The validator's whole transactions for operations the page signs. */
export const OP_EXAMPLES: Readonly<Record<string, TxExample>> = {
  // Example E6: a wallet skips its session key's lane 0 to 100.
  NONCE_SKIP: {
    networkId:
      "0x53929f81f84ac199d1155e0cff0ae25cc43ca45d7434abdabf675c583f1c02b5",
    header: {
      principal:
        "0x21724a4e681f9f33c84ff9d9cd000c8da3e5cb8c788be52a1d8c39ecef5b626d",
      keyId:
        "0x0000000000000000000000001111111111111111111111111111111111111111",
      nonce: 2n,
      notBefore: 1_800_000_000_000n,
      expiresAt: 1_800_003_600_000n,
      maxWork: 40_000n,
    },
    body: {
      keyId:
        "0x2a5dd5dcdeb155ddb00d6e9ec5392e2bf843cf1835930f78213e977c2ccfe03e",
      lane: 0,
      newNext: 100n,
    },
    ceBody:
      "0x2a5dd5dcdeb155ddb00d6e9ec5392e2bf843cf1835930f78213e977c2ccfe03e000000000000000000000064",
    unsigned:
      "0x4001000153929f81f84ac199d1155e0cff0ae25cc43ca45d7434abdabf675c583f1c02b50000000121724a4e681f9f33c84ff9d9cd000c8da3e5cb8c788be52a1d8c39ecef5b626d01000000000000000000000000111111111111111111111111111111111111111100000000000000000000000002000001a3185c5000000001a318933e80000000000000000000000000000000000000000000000000009c4000000000000000000000000000000000020100012a5dd5dcdeb155ddb00d6e9ec5392e2bf843cf1835930f78213e977c2ccfe03e000000000000000000000064",
    txId: "0x235f87ad30ef7e1461edc2ef097e896c58e2625629daf23954a7e62a777c6fdb",
  },
};

/** The header both merge examples share, but for principal, signer and work. */
const MERGE_HEADER = {
  ruleVersion: 10,
  keyType: 1,
  authRef: `0x${"00".repeat(32)}`,
  nonceLane: 0,
  nonce: 0n,
  notBefore: 1_796_346_000_000n,
  expiresAt: 1_796_349_600_000n,
  ethRefNumber: 0n,
  ethRefHash: `0x${"00".repeat(32)}`,
  feeMode: 3,
  sponsorRef: `0x${"00".repeat(32)}`,
  maxFee: 1_000_000_000_000_000_000n,
  tipPerRU: 0n,
} as const;

/** `identityMerge` and `identityMergeStep`, as the merges file gives them. */
export const MERGE_VECTORS = {
  IDENTITY_MERGE: {
    header: {
      ...MERGE_HEADER,
      principal:
        "0xb08dfdd232d736ac9494ed2f83b87f6727ef555d871ae67f82f4d73607f9e251",
      keyId:
        "0x000000000000000000000000ea5018718ed0683dfc9ad5df514dcf83dbaf3cba",
      maxWork: 1_500_000n,
    },
    body: {
      from: "0xb6b200a4dfc66173ffd281caf011bc0ecf8cf36b0709da2121b835519507e9bd",
      keepHandle: 1,
      maxUnits: 8,
    },
    ceBody:
      "0xb6b200a4dfc66173ffd281caf011bc0ecf8cf36b0709da2121b835519507e9bd010008",
    domainSeparator:
      "0x7d0912933b0d8ad66b9ede38b52bc112310be369ef7e90b154a32105e1e9031b",
    txId: "0xb2a03056b06d44fa1f5d5c84b008677127b5597c44aa195cfd4860950eb0c1f5",
  },
  IDENTITY_MERGE_STEP: {
    header: {
      ...MERGE_HEADER,
      principal: `0x${"00".repeat(32)}`,
      keyId:
        "0x000000000000000000000000c990d4c0032fa9cdc029b161ba2d96b6cbcbeb07",
      maxWork: 402_950n,
    },
    body: {
      into: "0xb08dfdd232d736ac9494ed2f83b87f6727ef555d871ae67f82f4d73607f9e251",
      maxUnits: 4,
    },
    ceBody:
      "0xb08dfdd232d736ac9494ed2f83b87f6727ef555d871ae67f82f4d73607f9e2510004",
    domainSeparator:
      "0x7d0912933b0d8ad66b9ede38b52bc112310be369ef7e90b154a32105e1e9031b",
    txId: "0x362011eda5a644b2d2de44a799a3d6cd0a37e5ad2b24e57067f046bf539d7deb",
  },
} as const;
