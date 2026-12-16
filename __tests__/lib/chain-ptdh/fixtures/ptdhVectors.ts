import type { Hex } from "viem";

/**
 * Proxy TDH test vectors copied from 6529validator
 * `crates/chain-tx/vectors/spec/vectors-ptdh.json` at a46953b2 (sha256 of
 * the file: f69da20fa7a7ddb75336ba26c404e3b046d749d8304f901100d19ef8bd77bec4),
 * the reference vectors for P65, proxy TDH. Only the values these tests use
 * are here, as the file gives them:
 *
 * - `ptdhSigners.types` and `ptdhSigners.typeHashes`: the encodeType
 *   strings and type hashes of PtdhGrantBody, PtdhRevokeBody and
 *   PtdhEndSetBody.
 * - `ptdhScope.encodings`: scopes with their CE bytes, the keccak256 of
 *   those bytes (ceHash) and their scopeId.
 * - `ptdhScope.step6` and `ptdhScope.rules`: PTDH_GRANT's and
 *   PTDH_REVOKE's step 6 results `[code, detail]`, detail being
 *   `field << 16 | item`, under the rules given.
 * - `ptdhLists.decode`: CE bytes with one list one item past its CE
 *   maximum, which decoding refuses, and a body with 128 grantees, which
 *   decodes. Their names here say which list they test.
 * - `ptdhSigners.capabilityGrant`, its row "0x0801": a session key's grant
 *   that lists PTDH_GRANT, which step 6 refuses. Its budget limit is
 *   written as a bigint.
 *
 * The file's logged operations give a txId with the principal, the signer
 * and the body, but no nonce, validity window, fee fields or network id, so
 * no digest can be checked against them and none is used here.
 */

export const PTDH_BODY_TYPES = {
  PtdhGrantBody: {
    encodeType:
      "PtdhGrantBody(GrantScope scope,uint32 endDay,PtdhGrantee[] grantees,uint64[] amounts)GrantScope(uint8 flags,bytes32[] categories,bytes32[] repWaves,bytes32[] waves,bytes32[] decisions)PtdhGrantee(uint8 kind,bytes32 id)",
    typeHash:
      "0xea89168682e9fe491ff7a89b4a3a1fbc95dda51c6ecd553c0a40d5cdf6190981" as Hex,
  },
  PtdhRevokeBody: {
    encodeType: "PtdhRevokeBody(bytes32[] grantIds)",
    typeHash:
      "0xbb475cb77fe95517a8bf194463001976313821e3511ea986c1348088c3ae9912" as Hex,
  },
  PtdhEndSetBody: {
    encodeType: "PtdhEndSetBody(bytes32 grantId,uint32 endDay)",
    typeHash:
      "0x4e6493c8c1738dea631c0ffaa67377c16f06dfdf222ab82a7d01bbcf242497cd" as Hex,
  },
} as const;

/** A GrantScope as the file writes one. */
export interface ScopeVectorValue {
  readonly flags: number;
  readonly categories: readonly Hex[];
  readonly repWaves: readonly Hex[];
  readonly waves: readonly Hex[];
  readonly decisions: readonly Hex[];
}

export interface ScopeEncodingVector {
  readonly name: string;
  readonly scope: ScopeVectorValue;
  readonly ce: Hex;
  readonly ceHash: Hex;
  readonly scopeId: Hex;
}

export const PTDH_SCOPE_ENCODINGS: readonly ScopeEncodingVector[] = [
  {
    name: "unlimited",
    scope: { flags: 1, categories: [], repWaves: [], waves: [], decisions: [] },
    ce: "0x0100000000000000000000000000000000",
    ceHash:
      "0xc3f0c95f87261184bd80af154bb8f0a547822bcb02eb060b15ddbd518b4378ab",
    scopeId:
      "0xed48cd3d3dcb9c28d7c05a8874723877b451997a3a7ded78e86dc9ff5145d575",
  },
  {
    name: "nicAndRep",
    scope: { flags: 6, categories: [], repWaves: [], waves: [], decisions: [] },
    ce: "0x0600000000000000000000000000000000",
    ceHash:
      "0xacf43e234cf6c0123cedcb4bec73162cb67d66b0244f35a5e1399ab63777ebdd",
    scopeId:
      "0xec3a106d7659ffe4df1f888dcad1dfd7b754a9936b1233e1b9cbcf300a8fc8f0",
  },
  {
    name: "categories",
    scope: {
      flags: 0,
      categories: [
        "0x724fe35099c8225184480f11c18fc83465deaf5145249b61a0fa19eecef14e68",
        "0xed34c09054688ddbbd73af85730b954bc123fee11e0687271c0f03d27ba9c951",
      ],
      repWaves: [],
      waves: [],
      decisions: [],
    },
    ce: "0x0000000002724fe35099c8225184480f11c18fc83465deaf5145249b61a0fa19eecef14e68ed34c09054688ddbbd73af85730b954bc123fee11e0687271c0f03d27ba9c951000000000000000000000000",
    ceHash:
      "0x428a07420e1b697532a42e4b9e5da9d831d4791286590e510acf96045669848d",
    scopeId:
      "0x34f45979958bb7de89dfc15b2329d2a0eeedef1d2eb3545ce7c768f411901e92",
  },
  {
    name: "waveRepAny",
    scope: {
      flags: 16,
      categories: [],
      repWaves: [],
      waves: [],
      decisions: [],
    },
    ce: "0x1000000000000000000000000000000000",
    ceHash:
      "0x611b882ca11f6912968f8b8da82722a810232ff1ac44a9ce8fe6ea671ca72198",
    scopeId:
      "0xe301ddcc6ece09862983ecb72fef031370c26dffae544cdc1f71b9e3de04574f",
  },
  {
    name: "repWaves",
    scope: {
      flags: 0,
      categories: [],
      repWaves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
        "0xedb1dab4ab26fb90ba2cda70b54f60d6fe6e03fe0289814e4a670891ea3b0e1c",
      ],
      waves: [],
      decisions: [],
    },
    ce: "0x0000000000000000028fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3edb1dab4ab26fb90ba2cda70b54f60d6fe6e03fe0289814e4a670891ea3b0e1c0000000000000000",
    ceHash:
      "0x05f681d261412b6293e387f03e3dc45bafe33c9ae42bd8682e2d05ede88d650c",
    scopeId:
      "0xfaaaabbf0aafb7b2493148c1122842cd729546900d73eb3eaa98444b81d1b282",
  },
  {
    name: "allDecisions",
    scope: { flags: 8, categories: [], repWaves: [], waves: [], decisions: [] },
    ce: "0x0800000000000000000000000000000000",
    ceHash:
      "0xf64d66251aa42b7910d553b85d39635b359d29c04e157384052a7bc51426e74b",
    scopeId:
      "0xb78f24a99b51c60326362d35a89d1d1ce8d911e797b38f8b7c310fe09c26921e",
  },
  {
    name: "waves",
    scope: {
      flags: 0,
      categories: [],
      repWaves: [],
      waves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
        "0xedb1dab4ab26fb90ba2cda70b54f60d6fe6e03fe0289814e4a670891ea3b0e1c",
      ],
      decisions: [],
    },
    ce: "0x000000000000000000000000028fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3edb1dab4ab26fb90ba2cda70b54f60d6fe6e03fe0289814e4a670891ea3b0e1c00000000",
    ceHash:
      "0x572c38010788b8a9d3a61aeb4ebdba449c60035dc0276522e048bd2a9e7793c2",
    scopeId:
      "0x74a1d9e3c936c56cd8c74c6530cb89e15bbc49471ec22372aa3e5eb31761a6b0",
  },
  {
    name: "decisions",
    scope: {
      flags: 0,
      categories: [],
      repWaves: [],
      waves: [],
      decisions: [
        "0x8525aafa95cc7cdfa867be49be7de0904265127a4fd27c3233c7a14223981ecd",
        "0x8903e7c80094cbe8b44ae660da27fe979d8a834704364c73cbb894828d5ec3b1",
      ],
    },
    ce: "0x00000000000000000000000000000000028525aafa95cc7cdfa867be49be7de0904265127a4fd27c3233c7a14223981ecd8903e7c80094cbe8b44ae660da27fe979d8a834704364c73cbb894828d5ec3b1",
    ceHash:
      "0x95a4b14e1646024a7ce44266985df31c77676a21e64a2fcb2e81406b2c0def4e",
    scopeId:
      "0x7c1df1abc98a22977529eedb790b82f765b9ff2d435ae1f07a90d6a964d6141c",
  },
  {
    name: "mixed",
    scope: {
      flags: 2,
      categories: [
        "0xed34c09054688ddbbd73af85730b954bc123fee11e0687271c0f03d27ba9c951",
      ],
      repWaves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      waves: [
        "0xedb1dab4ab26fb90ba2cda70b54f60d6fe6e03fe0289814e4a670891ea3b0e1c",
      ],
      decisions: [
        "0x8525aafa95cc7cdfa867be49be7de0904265127a4fd27c3233c7a14223981ecd",
      ],
    },
    ce: "0x0200000001ed34c09054688ddbbd73af85730b954bc123fee11e0687271c0f03d27ba9c951000000018fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d300000001edb1dab4ab26fb90ba2cda70b54f60d6fe6e03fe0289814e4a670891ea3b0e1c000000018525aafa95cc7cdfa867be49be7de0904265127a4fd27c3233c7a14223981ecd",
    ceHash:
      "0x7c1f50a09cf5381e561d01242921d0d37fc50d30c449b9bee0ae7d2c7c359884",
    scopeId:
      "0x55072a1b4775b0ef761975ba48f2e5b34a935940274f1043bce9b934c21c75fc",
  },
];

/** The rules `ptdhScope.step6` runs under, where a row names none. */
export const PTDH_STEP6_RULES = {
  maxScopeItems: 8,
  maxGranteesPerTx: 20,
  maxRevokesPerTx: 16,
  minGrantAmount: 1,
  maxVoteAbs: 9007199254740991,
} as const;

export interface Step6Vector {
  readonly name: string;
  readonly op: "PTDH_GRANT" | "PTDH_REVOKE";
  /** `[code, detail]`; `[0, 0]` for a body step 6 takes. */
  readonly result: readonly [number, number];
  /** A scope row gives only the scope of a PTDH_GRANT. */
  readonly scope?: ScopeVectorValue;
  readonly body?: {
    readonly scope?: ScopeVectorValue;
    readonly endDay?: number;
    readonly grantees?: readonly { readonly kind: number; readonly id: Hex }[];
    readonly amounts?: readonly number[];
    readonly grantIds?: readonly Hex[];
  };
  readonly rules?: { readonly maxRevokesPerTx: number };
}

export const PTDH_STEP6: readonly Step6Vector[] = [
  {
    name: "scope bit 5",
    op: "PTDH_GRANT",
    result: [266, 65536],
    scope: {
      flags: 34,
      categories: [],
      repWaves: [],
      waves: [],
      decisions: [],
    },
  },
  {
    name: "scope bit 7 alone",
    op: "PTDH_GRANT",
    result: [266, 65536],
    scope: {
      flags: 128,
      categories: [],
      repWaves: [],
      waves: [],
      decisions: [],
    },
  },
  {
    name: "scope UNLIMITED and NIC",
    op: "PTDH_GRANT",
    result: [269, 65536],
    scope: { flags: 3, categories: [], repWaves: [], waves: [], decisions: [] },
  },
  {
    name: "scope UNLIMITED and a wave",
    op: "PTDH_GRANT",
    result: [269, 65536],
    scope: {
      flags: 1,
      categories: [],
      repWaves: [],
      waves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      decisions: [],
    },
  },
  {
    name: "scope REP and categories",
    op: "PTDH_GRANT",
    result: [269, 65536],
    scope: {
      flags: 4,
      categories: [
        "0xed34c09054688ddbbd73af85730b954bc123fee11e0687271c0f03d27ba9c951",
      ],
      repWaves: [],
      waves: [],
      decisions: [],
    },
  },
  {
    name: "scope WAVE_REP and repWaves",
    op: "PTDH_GRANT",
    result: [269, 65536],
    scope: {
      flags: 16,
      categories: [],
      repWaves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      waves: [],
      decisions: [],
    },
  },
  {
    name: "scope DECISIONS and waves",
    op: "PTDH_GRANT",
    result: [269, 65536],
    scope: {
      flags: 8,
      categories: [],
      repWaves: [],
      waves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      decisions: [],
    },
  },
  {
    name: "scope DECISIONS and decisions",
    op: "PTDH_GRANT",
    result: [269, 65536],
    scope: {
      flags: 8,
      categories: [],
      repWaves: [],
      waves: [],
      decisions: [
        "0x8525aafa95cc7cdfa867be49be7de0904265127a4fd27c3233c7a14223981ecd",
      ],
    },
  },
  {
    name: "scope empty",
    op: "PTDH_GRANT",
    result: [269, 65536],
    scope: { flags: 0, categories: [], repWaves: [], waves: [], decisions: [] },
  },
  {
    name: "scope nine items",
    op: "PTDH_GRANT",
    result: [265, 65545],
    scope: {
      flags: 0,
      categories: [
        "0x04777afdb6a470265b29fb45fb63837df3bd01c0cadeea81fe555dd095f6fb42",
        "0x08d39bc2335131a9d74ec34e52645c1d64c829f57a8a26edcf347ceeee23b5bc",
        "0x0d9b8d36d06e2e8f4d1530d783c718190e569b8fd47b8cea3a66a9f9f955ee36",
      ],
      repWaves: [
        "0x39f86f2f410f70cd42e4a3dcf175344704f705d619c6b5510d57325238074984",
        "0x5b51effd1aba2f1e02c782090a2310a4427fe5c554755d28dc3189e8a2307500",
      ],
      waves: [
        "0x75d0d0e2fff0baf4e9a35eadd83cc6a9ff1131026909b437fffe7e3aa8dc1f8b",
        "0xa064fe9667e6419e6ce81a0641bf62fd63fd107b562ddfe524aa43c066af6b26",
      ],
      decisions: [
        "0xaf25e0b4f60ac95f11ff9b82d42ecc75193846c7154b2843884f2449ceb6829d",
        "0xd248f8a6316bde776007e9a491ae8c4956a1f4e943d75360e594f3f4a088ea5a",
      ],
    },
  },
  {
    name: "scope eight items",
    op: "PTDH_GRANT",
    result: [0, 0],
    scope: {
      flags: 0,
      categories: [
        "0x04777afdb6a470265b29fb45fb63837df3bd01c0cadeea81fe555dd095f6fb42",
        "0x08d39bc2335131a9d74ec34e52645c1d64c829f57a8a26edcf347ceeee23b5bc",
        "0x0d9b8d36d06e2e8f4d1530d783c718190e569b8fd47b8cea3a66a9f9f955ee36",
      ],
      repWaves: [
        "0x39f86f2f410f70cd42e4a3dcf175344704f705d619c6b5510d57325238074984",
        "0x5b51effd1aba2f1e02c782090a2310a4427fe5c554755d28dc3189e8a2307500",
      ],
      waves: [
        "0x75d0d0e2fff0baf4e9a35eadd83cc6a9ff1131026909b437fffe7e3aa8dc1f8b",
        "0xa064fe9667e6419e6ce81a0641bf62fd63fd107b562ddfe524aa43c066af6b26",
      ],
      decisions: [
        "0xaf25e0b4f60ac95f11ff9b82d42ecc75193846c7154b2843884f2449ceb6829d",
      ],
    },
  },
  {
    name: "scope 5 categories and 4 waves: each list within its CE maximum of 8, the scope past maxScopeItems",
    op: "PTDH_GRANT",
    result: [265, 65545],
    scope: {
      flags: 0,
      categories: [
        "0x04777afdb6a470265b29fb45fb63837df3bd01c0cadeea81fe555dd095f6fb42",
        "0x08d39bc2335131a9d74ec34e52645c1d64c829f57a8a26edcf347ceeee23b5bc",
        "0x0d9b8d36d06e2e8f4d1530d783c718190e569b8fd47b8cea3a66a9f9f955ee36",
        "0x39f86f2f410f70cd42e4a3dcf175344704f705d619c6b5510d57325238074984",
        "0x5b51effd1aba2f1e02c782090a2310a4427fe5c554755d28dc3189e8a2307500",
      ],
      repWaves: [],
      waves: [
        "0x75d0d0e2fff0baf4e9a35eadd83cc6a9ff1131026909b437fffe7e3aa8dc1f8b",
        "0xa064fe9667e6419e6ce81a0641bf62fd63fd107b562ddfe524aa43c066af6b26",
        "0xaf25e0b4f60ac95f11ff9b82d42ecc75193846c7154b2843884f2449ceb6829d",
        "0xd248f8a6316bde776007e9a491ae8c4956a1f4e943d75360e594f3f4a088ea5a",
      ],
      decisions: [],
    },
  },
  {
    name: "scope a zero category",
    op: "PTDH_GRANT",
    result: [269, 65537],
    scope: {
      flags: 0,
      categories: [
        "0x0000000000000000000000000000000000000000000000000000000000000000",
        "0xed34c09054688ddbbd73af85730b954bc123fee11e0687271c0f03d27ba9c951",
      ],
      repWaves: [],
      waves: [],
      decisions: [],
    },
  },
  {
    name: "scope category ALL",
    op: "PTDH_GRANT",
    result: [269, 65538],
    scope: {
      flags: 0,
      categories: [
        "0xed34c09054688ddbbd73af85730b954bc123fee11e0687271c0f03d27ba9c951",
        "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
      ],
      repWaves: [],
      waves: [],
      decisions: [],
    },
  },
  {
    name: "scope repWaves descending",
    op: "PTDH_GRANT",
    result: [269, 65539],
    scope: {
      flags: 0,
      categories: [
        "0xed34c09054688ddbbd73af85730b954bc123fee11e0687271c0f03d27ba9c951",
      ],
      repWaves: [
        "0xedb1dab4ab26fb90ba2cda70b54f60d6fe6e03fe0289814e4a670891ea3b0e1c",
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      waves: [],
      decisions: [],
    },
  },
  {
    name: "scope a repeated wave",
    op: "PTDH_GRANT",
    result: [269, 65539],
    scope: {
      flags: 0,
      categories: [],
      repWaves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      waves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      decisions: [],
    },
  },
  {
    name: "scope a zero decision",
    op: "PTDH_GRANT",
    result: [269, 65539],
    scope: {
      flags: 2,
      categories: [],
      repWaves: [],
      waves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      decisions: [
        "0x8525aafa95cc7cdfa867be49be7de0904265127a4fd27c3233c7a14223981ecd",
        "0x0000000000000000000000000000000000000000000000000000000000000000",
      ],
    },
  },
  {
    name: "scope a wave in both lists",
    op: "PTDH_GRANT",
    result: [0, 0],
    scope: {
      flags: 0,
      categories: [],
      repWaves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      waves: [
        "0x8fc7b9cb7e5361cfbc2177f02ce38818d2ff0fa05eb5b2c02ea9ce89fff812d3",
      ],
      decisions: [],
    },
  },
  {
    name: "grant valid",
    op: "PTDH_GRANT",
    result: [0, 0],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 2,
          id: "0x000000000000000000000000a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0000001",
        },
      ],
      amounts: [5],
    },
  },
  {
    name: "grant no grantees",
    op: "PTDH_GRANT",
    result: [265, 196608],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [],
      amounts: [5],
    },
  },
  {
    name: "grant 21 grantees, past maxGranteesPerTx 20",
    op: "PTDH_GRANT",
    result: [265, 196608],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x0790ad044277759c658dda47e2792d9689faaa2e53f41575f4e090c2f9b193f5",
        },
        {
          kind: 1,
          id: "0x548906eabbaaa559ea339bb9457af75affb6b584aa4c867236545c6200591555",
        },
        {
          kind: 1,
          id: "0x1c435a7668692cd4e6e0bbf12f022c5615b709b91006916c3651b64a86f33f2c",
        },
        {
          kind: 1,
          id: "0x6a881bc118a5e6f4a0af4e759bc03904e869ecdf17f0e33797d568af0918e001",
        },
        {
          kind: 1,
          id: "0xb93539887f0ea4830a7d3fe1343d9c67d05fd0fee9358a7f84ce9716aeacd55d",
        },
        {
          kind: 1,
          id: "0x1f96716ba97decf1dce58a0e0fff21e5c72e7a07c9dfc75df27ba262ef459b26",
        },
        {
          kind: 1,
          id: "0x72cb7ce049cd7112e22fe43bb6edded1a728b1c8ec9ece5079a11efbe7c502c8",
        },
        {
          kind: 1,
          id: "0xfd159374ce90e819803bf3d59b45f8ff49ee304098ea05a9e0ddd326c4364593",
        },
        {
          kind: 1,
          id: "0xb4778ffa564fb353e435bdcb2e9d4a4c0125a3a47449ba844546ea203c2ede27",
        },
        {
          kind: 1,
          id: "0xdb1bd040b1134e41914a9c59c12933841bac096bf3b0d25b41803f1c064ea78b",
        },
        {
          kind: 1,
          id: "0xd26e58a7a60623d990d62c2cef6ee5819513ec3c691cae352a280ddb465bbe6e",
        },
        {
          kind: 1,
          id: "0x8ca778943508ed74d57f1b3352f64f0889fb97a2879bfa3d599cc855111dfb18",
        },
        {
          kind: 1,
          id: "0x9f75bf033a7ee25d0b43f58085330197064418ffbba4135995848eeaa9f2f1c9",
        },
        {
          kind: 1,
          id: "0xcf89c264cbcd0b9e95dcf9dccab175f847d8c8f551aa4ea8901277c0b3ea4ed1",
        },
        {
          kind: 1,
          id: "0x22737f5df48f16a1302c0fea5eda8d5bdebfc6edaf2d00706116c2003d2111e3",
        },
        {
          kind: 1,
          id: "0x3486768fbceec53b3bd7ecb091c08d0644db6f05496ffc20658ee69e87eab6cd",
        },
        {
          kind: 1,
          id: "0xa829ace1e4955b47d10ff85c3ff01a736dc6d3717d299b7425b16357ce002890",
        },
        {
          kind: 1,
          id: "0xdf9e56da736068e119c0c39743172100b115b913ec4a0fe3102411eea0c672b6",
        },
        {
          kind: 1,
          id: "0x2da439b412d023ebc35b5a319f54ce23581555b45a1781e0f87bae7fbfe7e8f0",
        },
        {
          kind: 1,
          id: "0x996405f836dfc1e42de531d63faf69daaa8d74e74c82f12b1636b59b54ded836",
        },
        {
          kind: 1,
          id: "0x18e49ca8277d7e60c95cca2e70c926574e0e3c0588bdad7e2bdaacdee7fa5358",
        },
      ],
      amounts: [5],
    },
  },
  {
    name: "grant kind 3",
    op: "PTDH_GRANT",
    result: [266, 196610],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 3,
          id: "0xaabd46b12bf6931006ff8f33130e37e8316c33780e9f1e510b0bf54a3e088b9f",
        },
      ],
      amounts: [5],
    },
  },
  {
    name: "grant a zero id",
    op: "PTDH_GRANT",
    result: [269, 196609],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x0000000000000000000000000000000000000000000000000000000000000000",
        },
      ],
      amounts: [5],
    },
  },
  {
    name: "grant an address that is not a word",
    op: "PTDH_GRANT",
    result: [269, 196610],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 2,
          id: "0x369543f2e33aa0192daf6115e7f1e54f6f7aaf3e4831b1539cf9b4f2873f4085",
        },
      ],
      amounts: [5],
    },
  },
  {
    name: "grant a repeat",
    op: "PTDH_GRANT",
    result: [269, 196611],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 2,
          id: "0x000000000000000000000000a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0000001",
        },
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
      ],
      amounts: [5],
    },
  },
  {
    name: "grant one pass: a repeat at item 2 before a kind 3 at item 3",
    op: "PTDH_GRANT",
    result: [269, 196610],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 3,
          id: "0xaabd46b12bf6931006ff8f33130e37e8316c33780e9f1e510b0bf54a3e088b9f",
        },
      ],
      amounts: [5],
    },
  },
  {
    name: "grant the same id as both kinds",
    op: "PTDH_GRANT",
    result: [0, 0],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x000000000000000000000000a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0000001",
        },
        {
          kind: 2,
          id: "0x000000000000000000000000a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0000001",
        },
      ],
      amounts: [5],
    },
  },
  {
    name: "grant three amounts for two grantees",
    op: "PTDH_GRANT",
    result: [269, 262144],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 2,
          id: "0x000000000000000000000000a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0000001",
        },
      ],
      amounts: [1, 2, 3],
    },
  },
  {
    name: "grant no amounts",
    op: "PTDH_GRANT",
    result: [269, 262144],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 2,
          id: "0x000000000000000000000000a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0000001",
        },
      ],
      amounts: [],
    },
  },
  {
    name: "grant an amount each",
    op: "PTDH_GRANT",
    result: [0, 0],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 2,
          id: "0x000000000000000000000000a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0000001",
        },
      ],
      amounts: [7, 9],
    },
  },
  {
    name: "grant a zero amount",
    op: "PTDH_GRANT",
    result: [265, 262146],
    body: {
      scope: {
        flags: 2,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [
        {
          kind: 1,
          id: "0x2b978128dd508e7e4e6de17c26ae58dbab31c00c83abe6ff1c6172566a040a36",
        },
        {
          kind: 2,
          id: "0x000000000000000000000000a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0000001",
        },
      ],
      amounts: [7, 0],
    },
  },
  {
    name: "grant a scope fault first",
    op: "PTDH_GRANT",
    result: [269, 65536],
    body: {
      scope: {
        flags: 0,
        categories: [],
        repWaves: [],
        waves: [],
        decisions: [],
      },
      endDay: 0,
      grantees: [],
      amounts: [5],
    },
  },
  {
    name: "revoke one",
    op: "PTDH_REVOKE",
    result: [0, 0],
    body: {
      grantIds: [
        "0x00dcb069df10fba9b6bbaa56cc29c4e7868fc1deecd3226599ba5be7b0747f8d",
      ],
    },
    rules: { maxRevokesPerTx: 16 },
  },
  {
    name: "revoke none",
    op: "PTDH_REVOKE",
    result: [265, 65536],
    body: { grantIds: [] },
    rules: { maxRevokesPerTx: 16 },
  },
  {
    name: "revoke sixteen",
    op: "PTDH_REVOKE",
    result: [0, 0],
    body: {
      grantIds: [
        "0x00dcb069df10fba9b6bbaa56cc29c4e7868fc1deecd3226599ba5be7b0747f8d",
        "0x0a7ae08923686a0e24d0225b84d1044d7f57eddae1fd6af69bc9f393523ddba3",
        "0x31c99eec7c060deb4e7d9685ed08d5279eb06ccc17ef81feb59c3809de737d1f",
        "0x4ade729086756519c8251d13d41eb420096df24cf85d77b3ee946e1da51dc400",
        "0x7806a9240ebec63a1ce1147f4c4a2869fcebc60316bb9eca4bd30e49b1ab0a7c",
        "0x8eee42b4431566b174f14bd243e9aafb01f2669e66d5a9bd1f0d512847ebe823",
        "0xa17c2ce2ba9fdbb6aa4fe53df625a429be91e13f0bc933eed27dfe4d8a23f9d9",
        "0xa2c0e34068c6ab7b44ee5b1843d5534cfb8f07df65cfdd88f10d9c0abf968ee2",
        "0xa43a713169b367cc110800eb060b4b257e14d9eddf392dd1b649a76de96f2e0f",
        "0xac430a41caa6325ef20fff1f771f2a0647b64c12875818cf83a40b5ba2b485f6",
        "0xb5a141a6230ce4c7725d032a23ead0b9cc80445173123839922d8d8f87b15444",
        "0xbab517c1d8e1828de5f72c225453016cbe322400943c1dc9770d3bef536e6173",
        "0xc6c9484741db21f97fb580aabb5989a92ef7f84e40f41c04b4bdbbf00859f6dd",
        "0xe19e0926b150880a4a64078b62227cbed467cecffd1fd620ba6e16db056b1e2c",
        "0xe2d907e983817640907a9dca37f98e24cea2878e5adb02661114b7769c662b17",
        "0xf52d146427b9bbd59c1d70c7b89d782e4d753feceb6f8b003e4be16d1a51b901",
      ],
    },
    rules: { maxRevokesPerTx: 16 },
  },
  {
    name: "revoke five past an entry's maxRevokesPerTx of 4",
    op: "PTDH_REVOKE",
    result: [265, 65536],
    body: {
      grantIds: [
        "0x00dcb069df10fba9b6bbaa56cc29c4e7868fc1deecd3226599ba5be7b0747f8d",
        "0x31c99eec7c060deb4e7d9685ed08d5279eb06ccc17ef81feb59c3809de737d1f",
        "0xa43a713169b367cc110800eb060b4b257e14d9eddf392dd1b649a76de96f2e0f",
        "0xbab517c1d8e1828de5f72c225453016cbe322400943c1dc9770d3bef536e6173",
        "0xe2d907e983817640907a9dca37f98e24cea2878e5adb02661114b7769c662b17",
      ],
    },
    rules: { maxRevokesPerTx: 4 },
  },
  {
    name: "revoke a zero id",
    op: "PTDH_REVOKE",
    result: [269, 65537],
    body: {
      grantIds: [
        "0x0000000000000000000000000000000000000000000000000000000000000000",
        "0x00dcb069df10fba9b6bbaa56cc29c4e7868fc1deecd3226599ba5be7b0747f8d",
      ],
    },
    rules: { maxRevokesPerTx: 16 },
  },
  {
    name: "revoke descending",
    op: "PTDH_REVOKE",
    result: [269, 65538],
    body: {
      grantIds: [
        "0xa43a713169b367cc110800eb060b4b257e14d9eddf392dd1b649a76de96f2e0f",
        "0x00dcb069df10fba9b6bbaa56cc29c4e7868fc1deecd3226599ba5be7b0747f8d",
      ],
    },
    rules: { maxRevokesPerTx: 16 },
  },
  {
    name: "revoke a repeat",
    op: "PTDH_REVOKE",
    result: [269, 65538],
    body: {
      grantIds: [
        "0x00dcb069df10fba9b6bbaa56cc29c4e7868fc1deecd3226599ba5be7b0747f8d",
        "0x00dcb069df10fba9b6bbaa56cc29c4e7868fc1deecd3226599ba5be7b0747f8d",
      ],
    },
    rules: { maxRevokesPerTx: 16 },
  },
];

export interface DecodeVector {
  readonly name: string;
  readonly schema: "GrantScope" | "PtdhGrantBody" | "PtdhRevokeBody";
  readonly ce: Hex;
  /** `[code, detail]` of the decode; `[0, 0]` when it decodes. */
  readonly result: readonly [number, number];
}

export const PTDH_DECODE: readonly DecodeVector[] = [
  {
    name: "GrantScope.categories with 9 ids",
    schema: "GrantScope",
    ce: "0x00000000090ebccbf689f4aaeb9c166efe43c2150fa2a50a3184c1af2da223c96667d338a82479544de2ce56099941d80f31f975fa5b02de554ca8aa175612ffbce80f40be500062a392284fed76e4ce481978b537522f1bd0a3254a2aef30c1a09df25ac5636b079e2e8e4fe60f3da993bda50e715f08a561bdbd4606f3e02ff0f8faf6c3859386c1f2aad54d1ed98f1d8b244ba1031d3e520e9d23c98599b6eede41779aab1aad5f3f6e3af566effc032e55543e2197ac5d32cbe37d507667f48720b2f8ad1e9e50a4f9890c4163aec05bce4703b58f9d1ba1b28ac34e72a4131b1baebfb8d9819aeb7552826270134e85846c5758fcd49f43936807770cec5d1931c2a5f0dd295c83f769a02d1d9769990fa910212965917e5f46beb5d364267314096a000000000000000000000000",
    result: [265, 0],
  },
  {
    name: "GrantScope.repWaves with 9 ids",
    schema: "GrantScope",
    ce: "0x0000000000000000090ebccbf689f4aaeb9c166efe43c2150fa2a50a3184c1af2da223c96667d338a82479544de2ce56099941d80f31f975fa5b02de554ca8aa175612ffbce80f40be500062a392284fed76e4ce481978b537522f1bd0a3254a2aef30c1a09df25ac5636b079e2e8e4fe60f3da993bda50e715f08a561bdbd4606f3e02ff0f8faf6c3859386c1f2aad54d1ed98f1d8b244ba1031d3e520e9d23c98599b6eede41779aab1aad5f3f6e3af566effc032e55543e2197ac5d32cbe37d507667f48720b2f8ad1e9e50a4f9890c4163aec05bce4703b58f9d1ba1b28ac34e72a4131b1baebfb8d9819aeb7552826270134e85846c5758fcd49f43936807770cec5d1931c2a5f0dd295c83f769a02d1d9769990fa910212965917e5f46beb5d364267314096a0000000000000000",
    result: [265, 0],
  },
  {
    name: "GrantScope.waves with 9 ids",
    schema: "GrantScope",
    ce: "0x000000000000000000000000090ebccbf689f4aaeb9c166efe43c2150fa2a50a3184c1af2da223c96667d338a82479544de2ce56099941d80f31f975fa5b02de554ca8aa175612ffbce80f40be500062a392284fed76e4ce481978b537522f1bd0a3254a2aef30c1a09df25ac5636b079e2e8e4fe60f3da993bda50e715f08a561bdbd4606f3e02ff0f8faf6c3859386c1f2aad54d1ed98f1d8b244ba1031d3e520e9d23c98599b6eede41779aab1aad5f3f6e3af566effc032e55543e2197ac5d32cbe37d507667f48720b2f8ad1e9e50a4f9890c4163aec05bce4703b58f9d1ba1b28ac34e72a4131b1baebfb8d9819aeb7552826270134e85846c5758fcd49f43936807770cec5d1931c2a5f0dd295c83f769a02d1d9769990fa910212965917e5f46beb5d364267314096a00000000",
    result: [265, 0],
  },
  {
    name: "GrantScope.decisions with 9 ids",
    schema: "GrantScope",
    ce: "0x00000000000000000000000000000000090ebccbf689f4aaeb9c166efe43c2150fa2a50a3184c1af2da223c96667d338a82479544de2ce56099941d80f31f975fa5b02de554ca8aa175612ffbce80f40be500062a392284fed76e4ce481978b537522f1bd0a3254a2aef30c1a09df25ac5636b079e2e8e4fe60f3da993bda50e715f08a561bdbd4606f3e02ff0f8faf6c3859386c1f2aad54d1ed98f1d8b244ba1031d3e520e9d23c98599b6eede41779aab1aad5f3f6e3af566effc032e55543e2197ac5d32cbe37d507667f48720b2f8ad1e9e50a4f9890c4163aec05bce4703b58f9d1ba1b28ac34e72a4131b1baebfb8d9819aeb7552826270134e85846c5758fcd49f43936807770cec5d1931c2a5f0dd295c83f769a02d1d9769990fa910212965917e5f46beb5d364267314096a",
    result: [265, 0],
  },
  {
    name: "PtdhGrantBody.grantees with 129 entries",
    schema: "PtdhGrantBody",
    ce: "0x0200000000000000000000000000000000000000000000008101bbcc5139ef3df6732736865a9def8ede69b9be1f6c01ee86bbd7896c0ec0258301373d8dc91a3e81a7de72440ca9f252f8b159be7ab3339754a7b795305bbee2db013183a82d2309043ecb46d9a64f72c02cab39a37a9501878cbc7f83aa857ec4e701a5b87d0e7f1e4b144e111ef4895266eab48bdb111ad04d2ebcb4aa1e0a91ae9901ebad33ecb9511ac58be0b568e67099bb5366182e0887eb5f7ebdfea8aad16d04018be4218278435511fe2d0c639e56441776ecc2de9222dc0e1b148f309e9a9c3301c95b7391b42621becf6bb8f2e2acfffcdb82442d0fc1a96218468a50b3bb3dbf01639d5ba0a8b9bced57f97474be75a3dac42f6657a3edb5a75c722cd9f9b8774301fae8b4d5b34fd97eae35761bd20075656ec28f41874c888df09ced9bbdb2ba900130dba30b45e38dea5fb060f7188c821ae359e82cc7cc9df24d1bc235e16baac801361d38714b40654d2a621c35c359175c81388facda1d3e306309d1de1eef98bd0145aa6fcc26ff0dbd6b291d0b3994461efb0a07b6fa755fc4304b0b28f895321301ef6ff7fc36bc2f4c50241b04879559989721e9d375e283e0cd6dacc40220929301db480afe447091b2ece6d8864a31c4c909d9fae7e251e01375732a952bd424b5018cd0c03a125dd7ee7f08e9c330b8cbdefff15f77c57bf6c5b59f76ef91d9ffcc01b97222ea39771ada1467c98150d6894a884146b5561c7a405dd50f241e1cdcb301af7c38f4956853e2d0d85cffdcfc59b25537cd6267f2bd0b3e7e8e3a0a5a16bd012b650a3c8b05ea5aca2d00ddd0e9f2df645655cddd25d611ea6ea66d7aa93df00190750b9e547b17c95d2ac839efb0fa5d2e025b65faada1b5b322c29901bf212001ec64d836f26da0428c04ac9a3336b47cb2c1e4b9497f3ba18081a9f844a8ee60018c75a23892f10e32480baafa047e46b2f82581cfac688b719b665297a6267ea001d8326f0fe8b87b228e527c0b1a3a2c110fc13112f659d4886e33aaa8a23089c001d8718df5d9607523948d181e81d9404581c2e7a0a65cc11de54e36e2968eb11b015f3385942d1e112d7cc99b9c254ecc24af7d84468719054586a04b4bf548b5f2013d4558aa76211afba7aea071fda403924b282325ba5457258513fceda4326f6d01ee41abb3426d06d19ac3e74efc3573dbb796b7c50782a158eecaca35658e465301a46128b82215dd172c678a29f6b27a918f139daa30caa8e4d3d6fffd62c88e0001fe66a10be0ddc7579b03c6a86f6f3891c281a8af323e894c16415edadcdbcd6801153f9ed6fa3ad9a511af71b704242ec58560c82e0525ca4c42beecd8c079628001c0a9de0946392f1819f4cfbe316a324954dd1ad6a4814ee66bf78afba54b21ed01d9ab60783ae10a9157a5d6037a05c813e88d905d38aa648d08848d1f74104f39014925704f6ba8a5a221a627f829727eec97d0a2ce799d252899cfafedcff74357017b72539c26f5153f7bc25bfc9e8c280aa8c8a52010a28117d0cda8f5b7e3a7d201aeadc8593d13a9cabb0e6783f9a983a0a23052e85b44cbc7e27198c4ecd98d1d01e81d614e14bc2f74bddedf0d3d7e48518e5afbf63d192b94c2c5374af578639501ccf60a20fe38fd21e7849773e23ac0d96be666fa41d826b1dbc7d127312fa15501065fc01bce8c445d2d5bb8521d76da8c1fe61b8836bbb396bc3609afeacefcc201abfed3f6fb430194c8602c143b097c6e5619576a75a1518780c405dfd6c440830176c865c0f80ab2a79a844f32ff5a948b4d2c5642a85627d516f214fd877c993b01773db7f3b3cd7a639890ce905f5bd76f0488e7f280c56ef3222463aa1b2b6de701e59161d20cffeb9fa2acc11722bebef2a15721e46a499a40dd5c5048aa6133620117ab577feecfc2975dd578ddb791c41acddf5db42bf233a9382e15fb18a8cc4b0184e952184afbefcc1c80a0b914294797c0ed926fbfedead66a790b280ed66b5201e493b1f734174b36ce6a905b621f176e3a8b47c9a88a276f1d3ac80f4eaca2a501ec6f2507ccfa73a404bc40031c67f4d2dd364ded01295df23dea1a9b2e83097b01bbb6a7a76e0e6539abc90614cbe88e8f108a471ea5dc16a01c654b267fe8388601f2be93b2d05028c0c02194cde38d6cfef8c9c2d77bd361c6a133558279346456011787e2940e69eb50a58b97e2eca675c0d05940aeaba1581439b2d0bf7cd18f74014ac92f11de9e86db890915c2943ec244875664ba268126d27e4d612732436eb9019397a39f2e5aeb67363cc99e01ce97accfaa9e9de7719579cbfc74bc07d02ffe016a1d527c63621ae5dca7830101ee33f464a9ed3dceea554775d7989d6c7280fa019e2d7a3fc7f38007d9b9649b67dd0636372928da00de2d547bc7626ad08be2460142b412ff411c4f858d4f070683f86fd904cc4d8da19874a73b3f154821d3c9240102b3cd9fc0fec082cfdfda72cefbc3a7fbabacaf407f3d60b1d684a428286770014e10b66d21ee81869fe4cfd9ba32da968ad3defa0e5b50f659dfb4ed5432e10901624541f9593463f30c87b77fcc049c3213500323509c47c01926806d0278437b01df829f1022b6e07a43edd5f184b56739d5a1bc1ddce177bb0aa88dc1c6253e5001b2f8eec60e9d2522a0638a16990d92889b2b84d3bef4bbc7960e87a19b796ae3019694e878b34a18bba27b9584c505620100e8592d3d082eb603043039aa58a1f101b1f32e8eee59ae0849d0dd99cc71898ad519a064fd2dec7d6a87ab7dc04fdfc4018a13803282d41a0a82ab21f7d22ed1c8ec18337d607b1a95dfc41bc8cea9638501e0e8e32606886fbbed293d75153e5a628802ed26e9bfd88dfa65ebd950a5fe1b01de5eec6793e8d58f80477bccfb17efda239ae383e022f13eb4c7a3239a0c4f67013531bef5424e67b69f9f5881ef72ec9272c68cb526ad1fa883bbbfa6be34448501d506f20dbecad5d8a3a781a4c5580faf366b693695769d78864c64fb4aeb91900190fc276cc0846c9a3cb48b876d4b043bbd9e4e9adb0165d3cb217cd536a399be0139dec4032b2285d08401d4d0bc3100578f76a150bc9d740b27b3d73c40e5244c01a3b037e8314aaaa3ca08f9647017de7e15c2f46a2d27db4b9214eaeb0bdab92e011d56e6d4a0c6eb863b43b27c919fdb6478e204cc28a802e652f25dbb1dcc175701f5d22d8bea353e76598db227fa58939b70abb1a7ac8bc9023398636d0ad13a3301d91160f2ea5d51e0d471a5782a4e5e8a3b0ec85ff0a181357ca692afcc967b54019f32f88c5ed1311e7075de77343d66146b6dd8259d469e7270f3f6f6502393000146e3d892127d9fa4d66eaac5044b9813d957a8fcd947c7043a1231856410c90201013fca3fad3723915eeefc3c53f96052984e08fa3c51d9ffa63085914062a22901bf11df89ae665730aa3f0cfb5dac2294df4655cbdcd6bb425bfccce9664939b801f83242d4721ce54f6b9e6a54ead4990d2f73b54450db32188999f412325bfa66014c518f26aed8389aab9ba4197b2f588e608920c5ea588fd616b53f0f2e175946018cd15dff9ea82846086332717960f436dd16301a4d4e34a2dadfb24d12dad49b01e061fb914281aa144712d4af4ca944f7d0b3a31be65bdbc8f02e5edd884c11e80177dc9c6bd9575f0d4fd3f0bc1c56553bfd8ab221e0091e45ea2c63cd6b6ca08001782f2e8e5342f61cb8d77bb64e16c01dcd7454d5645bef49c28572511d1c55ef01f80b959617d30801c437806f2cac34080f56765a7a0792ebf4e163731888732101c22b74fd48daaa25295d44aef7226c807504c33b81edbb26a36b56415c301f3101e7fe3e3792a903f2640b55fab8c7ccb39432965f6577996cac8a2b6f4e5289c801b8063be954ce0517c0474ed9f56a2da6415f82beee39c7feb2247ec12fcec3d301efe7f957c596cb57aeda43c4f8587c597a9b3b4f85fb04bbc9f274ff9ed574e601295e5ca4457d9ed5c2a00f6e9d423e2649dbe924b4f744b7e0f9f2d8a562944d01db6ebb345efbb19cf45e2764217bff8a38ad6792c9744ca4380f733f8e7027c6017427ddaa81757d44260a3f491ba82eaca04545e39b967ee973659ca0aeaf6b97012336b934b3a2c76c8ce3642966b58cbcbfc635a92f5d7a6cc6bd1c6d225004430171ba360b49f6cb8c7ed22c44c16a52263cc1cc753f7a1171f7bb75224c9c31e501b8a37b4a40c46452256438cd59889b9d78b841c3a385ab2ca7d5704b83f73068017c4d771c8cb233c7ff0c816133b305739f8c952f905148b4013d21cda6447561019f250e295ce1c9c9590042decbce06739ccea2999b16734039ae5d839e818974016cae715d44562e12d985726c9c7ed76d37ec3a80f1604c32bd6a90d95e9074200121a93aa3a6b593826aadff572d09b0872443510c3fe6780d12b8754c023780aa01a29a8f8552a03ce540f2a9e246c5559a10eae7f6e02531ba0f51d3cdb41f065e01490ec90e17cc84e8c4c29e10643276996a701873fbf23d9dcea2a9bb769f451901274fb9f8a6d853fef2349a3a64fee4434bbedd9fbd07974047457440264b9e6001f862106fd2af39a90914a009fbff2a7bd4b6dc0347aad444dd19fa3fb82e9b1d01625fcd722cf40fc59413a7086dda2e2866b6be636e64c01c0857c96eb09f247a015832028ebeca913154e8b1759c51d9c78c70cdbb99759c042d6f7a330a7305c801c2794cfda16984a123a8905c8ad162f93cd5013d05ba12c64a3f18e70b806ba701d87be0a83e7e85cd6b87e28e628827d7e5aa7ab5a7fbf2f1cb4dd049c03eb3ad016155379ca2751b0e7e1ac2178ad0f353cd9656b352490c2a1d4c3ee59117214b01fce3d480c055875345bd793c6d2af638663e0faa987156aeea4f3719ccaf29b601b0b011e9b57ff6d23328af36ba18e0c6a2d6ea3bd1bbf80bbaf8b2318a694067014a654531c112f19d2800740458e467842e9cb6fe2c7ca95bf9630db0cde04240016f2b14aa9a3e2936b44fb0334721e727242ec25d13b6f15b31e6909b9628cd5c01cdaed3c6851d1d6837834845ea9237519953b08d4f26349cb2b3ac8e217c84e3015a4631c1a35c7e8c2afcdb1af4d595f5fa1e1a69ac90089c0aa07ffd9bb6eae701704ce4aa1ab529147bbf59329f49c63e32e545235b58ecbd4a3cfe3045836ea7016dfc98bbb84af3a6167ac31f343eed61dc1f403033e74ab88fa04503b85e613a0100f320488041d31cd1aa2ef029ae5570a330de6a41e5728e970a7b5c779b24440151e86e6db612620d6ad639317916686a65c9c5afc2b836596682306de6c406df01a1bbfe336b779374963af5bb193345acebc59b8411cd83f48c18a9c60a8438dd0148305b4d744bd6446d768bd6447de294e5481c4dffc7d7150d765ce67d1b558101dd1b39b349a8d59401effd08025ee75cce0893d4739dc9b1b4c25f6bf80c321c012713f8953fcb299d28c49381e8b08fa980d8fdc84dd1e82cf3e37680bbec00ba0109a1c662c2666b26aa7b07af0100898cf93e12604e25e9bf82de3483937948260166332dfd82e25d642f6790e1d9c9082ad2c0970dfe3c8b57c973fc37b264eeeb0110baaab3bb2fdf63273d57f1dc73d56d7f615752ae8fbd4080f3894bafadb61f017ea47badf848aeea5ec4a459dea8fba14f364a4c3f703a9f563da98794532b10016962102f689f8e6f76c7d64b0b456d459cadc88214c29c42ae394758367c9fa601a3c2f09f34a45e478b0eaadf6dc20a11e8553de362622cb961c77286f9ee083c01708b661dc68a9a6099a1663584b1f9b5a1ce5f837c26d382bec44dba271004bd01dc740e3e0d8cd1a30be6f33c7239f141300378ec85ff204e7c27f6ba3d4c86170166a62d10d9f7b358fb18a18c749da46e761706d7d12705d995290ff1be68d41e01c0c769291282bf4a0685ed37075da9dc468c725868d01f6822046d9b90456d98000000010000000000000001",
    result: [265, 0],
  },
  {
    name: "PtdhGrantBody.amounts with 129 entries",
    schema: "PtdhGrantBody",
    ce: "0x0200000000000000000000000000000000000000000000000101bbcc5139ef3df6732736865a9def8ede69b9be1f6c01ee86bbd7896c0ec0258300000081000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001000000000000000100000000000000010000000000000001",
    result: [265, 0],
  },
  {
    name: "PtdhRevokeBody.grantIds with 17 ids",
    schema: "PtdhRevokeBody",
    ce: "0x000000112613da5e1729d7b1293c0320529eac6c871dff8b60e6cfff9e5839ebe6458e1f2cb58cb317b161e8b18f71b908a45358652562930366feecbdedf04789ef9c4a57127e0d53b853c376bbdfc73215623848ae2f58efcdb70d6618533e6bbb9fc457dcb48507c34071e982ede2f4d02d4392d084587a350b0dffcd6c984867b4b26558e7681c7d1c7887a1dd0d856d25701e367576b7184474c6a5094d316d33ed8cd510670cf5154dc333be39e45094fd9ad02ef5db55ed581f86adf997f2d5fc908279016e703c679f19647e2b64c3265c7362c0a4cd6cf00df8ae233dbc9e4f9651c56fab18751ec3a7d54fe7e66060962d5c75b9cf85edb877bcf58e679df09e7c8fbb62a1ba3925cad4649535d621dc237b18611cb139785024d496d354d5a60f6a3fb31b2a0456c66a240dbf0c3786e56a022c52d6854706a7a0d516c236b6e52fc0dfc87ab0a1ca7504062b01c615282d9fd15955e9307dec631a44caa7bcbf52e97855dec71aa2bf29dd89a660cda2df05b5d0b7f5b90d8f4a1863975ec35af10ba3f1398bca24a5086af5543e2b585a6bf1a85950642191731b2be5ecceeaa007d5bf29d0475c077f91f994213209bb8bf5f211a988648b4aeabcb43ad23ccfdacb5462af3ac192c584a74457710a608cc488d4d4ee1b645cac79c928e42b20ca9b322c95f79a740cf23c17d4afb4f88e690836a077edcec7b1e78bd8f433f8f775234686a3d7c35cba0402221c0d0477292518eb1abbe5259af23f1f",
    result: [265, 0],
  },
  {
    name: "PtdhGrantBody.grantees with 128 entries",
    schema: "PtdhGrantBody",
    ce: "0x0200000000000000000000000000000000000000000000008001bbcc5139ef3df6732736865a9def8ede69b9be1f6c01ee86bbd7896c0ec0258301373d8dc91a3e81a7de72440ca9f252f8b159be7ab3339754a7b795305bbee2db013183a82d2309043ecb46d9a64f72c02cab39a37a9501878cbc7f83aa857ec4e701a5b87d0e7f1e4b144e111ef4895266eab48bdb111ad04d2ebcb4aa1e0a91ae9901ebad33ecb9511ac58be0b568e67099bb5366182e0887eb5f7ebdfea8aad16d04018be4218278435511fe2d0c639e56441776ecc2de9222dc0e1b148f309e9a9c3301c95b7391b42621becf6bb8f2e2acfffcdb82442d0fc1a96218468a50b3bb3dbf01639d5ba0a8b9bced57f97474be75a3dac42f6657a3edb5a75c722cd9f9b8774301fae8b4d5b34fd97eae35761bd20075656ec28f41874c888df09ced9bbdb2ba900130dba30b45e38dea5fb060f7188c821ae359e82cc7cc9df24d1bc235e16baac801361d38714b40654d2a621c35c359175c81388facda1d3e306309d1de1eef98bd0145aa6fcc26ff0dbd6b291d0b3994461efb0a07b6fa755fc4304b0b28f895321301ef6ff7fc36bc2f4c50241b04879559989721e9d375e283e0cd6dacc40220929301db480afe447091b2ece6d8864a31c4c909d9fae7e251e01375732a952bd424b5018cd0c03a125dd7ee7f08e9c330b8cbdefff15f77c57bf6c5b59f76ef91d9ffcc01b97222ea39771ada1467c98150d6894a884146b5561c7a405dd50f241e1cdcb301af7c38f4956853e2d0d85cffdcfc59b25537cd6267f2bd0b3e7e8e3a0a5a16bd012b650a3c8b05ea5aca2d00ddd0e9f2df645655cddd25d611ea6ea66d7aa93df00190750b9e547b17c95d2ac839efb0fa5d2e025b65faada1b5b322c29901bf212001ec64d836f26da0428c04ac9a3336b47cb2c1e4b9497f3ba18081a9f844a8ee60018c75a23892f10e32480baafa047e46b2f82581cfac688b719b665297a6267ea001d8326f0fe8b87b228e527c0b1a3a2c110fc13112f659d4886e33aaa8a23089c001d8718df5d9607523948d181e81d9404581c2e7a0a65cc11de54e36e2968eb11b015f3385942d1e112d7cc99b9c254ecc24af7d84468719054586a04b4bf548b5f2013d4558aa76211afba7aea071fda403924b282325ba5457258513fceda4326f6d01ee41abb3426d06d19ac3e74efc3573dbb796b7c50782a158eecaca35658e465301a46128b82215dd172c678a29f6b27a918f139daa30caa8e4d3d6fffd62c88e0001fe66a10be0ddc7579b03c6a86f6f3891c281a8af323e894c16415edadcdbcd6801153f9ed6fa3ad9a511af71b704242ec58560c82e0525ca4c42beecd8c079628001c0a9de0946392f1819f4cfbe316a324954dd1ad6a4814ee66bf78afba54b21ed01d9ab60783ae10a9157a5d6037a05c813e88d905d38aa648d08848d1f74104f39014925704f6ba8a5a221a627f829727eec97d0a2ce799d252899cfafedcff74357017b72539c26f5153f7bc25bfc9e8c280aa8c8a52010a28117d0cda8f5b7e3a7d201aeadc8593d13a9cabb0e6783f9a983a0a23052e85b44cbc7e27198c4ecd98d1d01e81d614e14bc2f74bddedf0d3d7e48518e5afbf63d192b94c2c5374af578639501ccf60a20fe38fd21e7849773e23ac0d96be666fa41d826b1dbc7d127312fa15501065fc01bce8c445d2d5bb8521d76da8c1fe61b8836bbb396bc3609afeacefcc201abfed3f6fb430194c8602c143b097c6e5619576a75a1518780c405dfd6c440830176c865c0f80ab2a79a844f32ff5a948b4d2c5642a85627d516f214fd877c993b01773db7f3b3cd7a639890ce905f5bd76f0488e7f280c56ef3222463aa1b2b6de701e59161d20cffeb9fa2acc11722bebef2a15721e46a499a40dd5c5048aa6133620117ab577feecfc2975dd578ddb791c41acddf5db42bf233a9382e15fb18a8cc4b0184e952184afbefcc1c80a0b914294797c0ed926fbfedead66a790b280ed66b5201e493b1f734174b36ce6a905b621f176e3a8b47c9a88a276f1d3ac80f4eaca2a501ec6f2507ccfa73a404bc40031c67f4d2dd364ded01295df23dea1a9b2e83097b01bbb6a7a76e0e6539abc90614cbe88e8f108a471ea5dc16a01c654b267fe8388601f2be93b2d05028c0c02194cde38d6cfef8c9c2d77bd361c6a133558279346456011787e2940e69eb50a58b97e2eca675c0d05940aeaba1581439b2d0bf7cd18f74014ac92f11de9e86db890915c2943ec244875664ba268126d27e4d612732436eb9019397a39f2e5aeb67363cc99e01ce97accfaa9e9de7719579cbfc74bc07d02ffe016a1d527c63621ae5dca7830101ee33f464a9ed3dceea554775d7989d6c7280fa019e2d7a3fc7f38007d9b9649b67dd0636372928da00de2d547bc7626ad08be2460142b412ff411c4f858d4f070683f86fd904cc4d8da19874a73b3f154821d3c9240102b3cd9fc0fec082cfdfda72cefbc3a7fbabacaf407f3d60b1d684a428286770014e10b66d21ee81869fe4cfd9ba32da968ad3defa0e5b50f659dfb4ed5432e10901624541f9593463f30c87b77fcc049c3213500323509c47c01926806d0278437b01df829f1022b6e07a43edd5f184b56739d5a1bc1ddce177bb0aa88dc1c6253e5001b2f8eec60e9d2522a0638a16990d92889b2b84d3bef4bbc7960e87a19b796ae3019694e878b34a18bba27b9584c505620100e8592d3d082eb603043039aa58a1f101b1f32e8eee59ae0849d0dd99cc71898ad519a064fd2dec7d6a87ab7dc04fdfc4018a13803282d41a0a82ab21f7d22ed1c8ec18337d607b1a95dfc41bc8cea9638501e0e8e32606886fbbed293d75153e5a628802ed26e9bfd88dfa65ebd950a5fe1b01de5eec6793e8d58f80477bccfb17efda239ae383e022f13eb4c7a3239a0c4f67013531bef5424e67b69f9f5881ef72ec9272c68cb526ad1fa883bbbfa6be34448501d506f20dbecad5d8a3a781a4c5580faf366b693695769d78864c64fb4aeb91900190fc276cc0846c9a3cb48b876d4b043bbd9e4e9adb0165d3cb217cd536a399be0139dec4032b2285d08401d4d0bc3100578f76a150bc9d740b27b3d73c40e5244c01a3b037e8314aaaa3ca08f9647017de7e15c2f46a2d27db4b9214eaeb0bdab92e011d56e6d4a0c6eb863b43b27c919fdb6478e204cc28a802e652f25dbb1dcc175701f5d22d8bea353e76598db227fa58939b70abb1a7ac8bc9023398636d0ad13a3301d91160f2ea5d51e0d471a5782a4e5e8a3b0ec85ff0a181357ca692afcc967b54019f32f88c5ed1311e7075de77343d66146b6dd8259d469e7270f3f6f6502393000146e3d892127d9fa4d66eaac5044b9813d957a8fcd947c7043a1231856410c90201013fca3fad3723915eeefc3c53f96052984e08fa3c51d9ffa63085914062a22901bf11df89ae665730aa3f0cfb5dac2294df4655cbdcd6bb425bfccce9664939b801f83242d4721ce54f6b9e6a54ead4990d2f73b54450db32188999f412325bfa66014c518f26aed8389aab9ba4197b2f588e608920c5ea588fd616b53f0f2e175946018cd15dff9ea82846086332717960f436dd16301a4d4e34a2dadfb24d12dad49b01e061fb914281aa144712d4af4ca944f7d0b3a31be65bdbc8f02e5edd884c11e80177dc9c6bd9575f0d4fd3f0bc1c56553bfd8ab221e0091e45ea2c63cd6b6ca08001782f2e8e5342f61cb8d77bb64e16c01dcd7454d5645bef49c28572511d1c55ef01f80b959617d30801c437806f2cac34080f56765a7a0792ebf4e163731888732101c22b74fd48daaa25295d44aef7226c807504c33b81edbb26a36b56415c301f3101e7fe3e3792a903f2640b55fab8c7ccb39432965f6577996cac8a2b6f4e5289c801b8063be954ce0517c0474ed9f56a2da6415f82beee39c7feb2247ec12fcec3d301efe7f957c596cb57aeda43c4f8587c597a9b3b4f85fb04bbc9f274ff9ed574e601295e5ca4457d9ed5c2a00f6e9d423e2649dbe924b4f744b7e0f9f2d8a562944d01db6ebb345efbb19cf45e2764217bff8a38ad6792c9744ca4380f733f8e7027c6017427ddaa81757d44260a3f491ba82eaca04545e39b967ee973659ca0aeaf6b97012336b934b3a2c76c8ce3642966b58cbcbfc635a92f5d7a6cc6bd1c6d225004430171ba360b49f6cb8c7ed22c44c16a52263cc1cc753f7a1171f7bb75224c9c31e501b8a37b4a40c46452256438cd59889b9d78b841c3a385ab2ca7d5704b83f73068017c4d771c8cb233c7ff0c816133b305739f8c952f905148b4013d21cda6447561019f250e295ce1c9c9590042decbce06739ccea2999b16734039ae5d839e818974016cae715d44562e12d985726c9c7ed76d37ec3a80f1604c32bd6a90d95e9074200121a93aa3a6b593826aadff572d09b0872443510c3fe6780d12b8754c023780aa01a29a8f8552a03ce540f2a9e246c5559a10eae7f6e02531ba0f51d3cdb41f065e01490ec90e17cc84e8c4c29e10643276996a701873fbf23d9dcea2a9bb769f451901274fb9f8a6d853fef2349a3a64fee4434bbedd9fbd07974047457440264b9e6001f862106fd2af39a90914a009fbff2a7bd4b6dc0347aad444dd19fa3fb82e9b1d01625fcd722cf40fc59413a7086dda2e2866b6be636e64c01c0857c96eb09f247a015832028ebeca913154e8b1759c51d9c78c70cdbb99759c042d6f7a330a7305c801c2794cfda16984a123a8905c8ad162f93cd5013d05ba12c64a3f18e70b806ba701d87be0a83e7e85cd6b87e28e628827d7e5aa7ab5a7fbf2f1cb4dd049c03eb3ad016155379ca2751b0e7e1ac2178ad0f353cd9656b352490c2a1d4c3ee59117214b01fce3d480c055875345bd793c6d2af638663e0faa987156aeea4f3719ccaf29b601b0b011e9b57ff6d23328af36ba18e0c6a2d6ea3bd1bbf80bbaf8b2318a694067014a654531c112f19d2800740458e467842e9cb6fe2c7ca95bf9630db0cde04240016f2b14aa9a3e2936b44fb0334721e727242ec25d13b6f15b31e6909b9628cd5c01cdaed3c6851d1d6837834845ea9237519953b08d4f26349cb2b3ac8e217c84e3015a4631c1a35c7e8c2afcdb1af4d595f5fa1e1a69ac90089c0aa07ffd9bb6eae701704ce4aa1ab529147bbf59329f49c63e32e545235b58ecbd4a3cfe3045836ea7016dfc98bbb84af3a6167ac31f343eed61dc1f403033e74ab88fa04503b85e613a0100f320488041d31cd1aa2ef029ae5570a330de6a41e5728e970a7b5c779b24440151e86e6db612620d6ad639317916686a65c9c5afc2b836596682306de6c406df01a1bbfe336b779374963af5bb193345acebc59b8411cd83f48c18a9c60a8438dd0148305b4d744bd6446d768bd6447de294e5481c4dffc7d7150d765ce67d1b558101dd1b39b349a8d59401effd08025ee75cce0893d4739dc9b1b4c25f6bf80c321c012713f8953fcb299d28c49381e8b08fa980d8fdc84dd1e82cf3e37680bbec00ba0109a1c662c2666b26aa7b07af0100898cf93e12604e25e9bf82de3483937948260166332dfd82e25d642f6790e1d9c9082ad2c0970dfe3c8b57c973fc37b264eeeb0110baaab3bb2fdf63273d57f1dc73d56d7f615752ae8fbd4080f3894bafadb61f017ea47badf848aeea5ec4a459dea8fba14f364a4c3f703a9f563da98794532b10016962102f689f8e6f76c7d64b0b456d459cadc88214c29c42ae394758367c9fa601a3c2f09f34a45e478b0eaadf6dc20a11e8553de362622cb961c77286f9ee083c01708b661dc68a9a6099a1663584b1f9b5a1ce5f837c26d382bec44dba271004bd01dc740e3e0d8cd1a30be6f33c7239f141300378ec85ff204e7c27f6ba3d4c86170166a62d10d9f7b358fb18a18c749da46e761706d7d12705d995290ff1be68d41e000000010000000000000001",
    result: [0, 0],
  },
];

/** `ptdhSigners.capabilityGrant`, the row named "0x0801". */
export const PTDH_GRANT_IN_SESSION_GRANT = {
  name: "0x0801",
  body: {
    granteeKind: 1,
    grantee:
      "0x000000000000000000000000a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a000005a",
    granteeKeyType: 1,
    granteePublicKey: "0x",
    ops: [0x0102, 0x0801],
    flags: 0,
    scopes: [],
    budgets: [
      {
        kind: 4,
        assetId:
          "0x805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e",
        limit: 1_000_000_000_000_000_000n,
      },
    ],
    notBefore: 0n,
    expiresAt: 1_797_552_000_000n,
    acceptMode: 1,
  },
  headerNotBefore: 1_794_960_000_000n,
  result: [269, 327682],
} as const;
