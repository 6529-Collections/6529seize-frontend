import type { Hex } from "viem";

/**
 * Vectors for a wallet's own rules and the permissions an identity gives a
 * key, copied from the 6529 validator's reference vectors
 * (`crates/chain-tx/vectors`) at commit 0d5bd14f. Only the values these
 * tests use are here, as the files give them:
 *
 * - `p40/operation-vectors.out.txt` (sha256
 *   0641a31efb67fa423d6cc4feb0401e59ef4f5e241946def36e1a489aad79f16e):
 *   `op.0x0302.CAPABILITY_ACCEPT` and `op.0x0303.CAPABILITY_REVOKE`, their
 *   bodyType and typeHash.
 * - `spec/vectors-passkeys.json` (sha256
 *   96030fb5a54a9d2668ac7552e8200411f33baf42d4f4209442fe438625e704d1):
 *   - `transactions.typeHashes`: WalletLock, PolicySet2 and RecoveryStart2;
 *   - `policy.default`: its members and CE bytes, a Policy v2 whose
 *     members are P (an everyday wallet), B (a recovery wallet) and R (a
 *     recovery contact, kind 3);
 *   - `transactions.signUp.policySet`: a signed POLICY_SET at opVersion 2,
 *     its bytes and length;
 *   - `signers`, the lock and unlock cases (items 32 to 38), and
 *     `signerOrder`'s non-member X;
 *   - `lock`: every step, the lock record as `[who, confirmed, sinceMs,
 *     lapseAtMs]` (lapseAtMs 0 for a confirmed lock), the waiting members as
 *     `[who, untilMs]`, and a waiting recovery as `[2, appliesAtMs]`.
 * - `spec/vectors-proposal-actions.json` (sha256
 *   eae3b710a081b60996cb2a7f643b214b59fa0f37282945c036e5662860037ea7):
 *   `types`' PolicyCancel, its encodeType and typeHash.
 *
 * `walletPolicyVectors.json` copies the wallet-rules groups of
 * `spec/vectors-passkeys.json` as they are: the default and two-signer
 * rules' bytes, `policy.limits`, `strengthening`, `recovery`, `soloStop`,
 * `cancelWaits`' cases with principal zero, and `signers`' cases of a
 * change of rules, a recovery, a cancel and a revoke.
 */

export const P40_WALLET_OPS = {
  CAPABILITY_ACCEPT: {
    bodyType:
      "CapabilityAcceptBody(bytes32 grantId,uint32 expectedVersion,bool accept)",
    typeHash:
      "0x3cee07a0843ea84b14b262999d5b2cefe4ed49518b03d4fa050ebeab0db16a8b" as Hex,
  },
  CAPABILITY_REVOKE: {
    bodyType:
      "CapabilityRevokeBody(bytes32 grantId,uint32 expectedVersion,uint64 p2pSeqCutoff)",
    typeHash:
      "0x9a2adefa5852356a286bbb2e20efa12d5b6ce8f4e4e738a7c1eaf528bb673086" as Hex,
  },
} as const;

export const PASSKEY_TYPE_HASHES = {
  PolicySet2:
    "0x8a305bd429ae94e596c5f020c5f6339ce8e37dc9557f338b229ac2212aa882b4" as Hex,
  WalletLock:
    "0x3997c7bd38c6a24d55e458c8a99b9b210d4c5216e7d160a9ea0c813533feaa85" as Hex,
  RecoveryStart2:
    "0xab0c082502f9ed93213b13d29b89a76db7134e9ed77d3b3e7b192c9db81afb02" as Hex,
} as const;

export const POLICY_CANCEL_TYPE = {
  encodeType:
    "PolicyCancel(TxHeader header,PolicyCancelBody body)PolicyCancelBody(uint8 kind,bytes32 proposalId)TxHeader(uint32 ruleVersion,bytes32 principal,uint8 keyType,bytes32 keyId,bytes32 authRef,uint32 nonceLane,uint64 nonce,uint64 notBefore,uint64 expiresAt,uint64 ethRefNumber,bytes32 ethRefHash,uint8 feeMode,bytes32 sponsorRef,uint128 maxFee,uint64 maxWork,uint128 tipPerRU)",
  typeHash:
    "0xe518cbaf3d5f9d1b7ddd162b8e1feb12eed0ea6eb62154c8563c63e477f823fc" as Hex,
} as const;

/** The vectors' three members, by their key addresses. */
export const WHO = {
  P: "0xf699bec209043d2548510cb451ff32c84490cdb3",
  B: "0xfa1967cf433377c3228bc0f541dcb0a9f676aa97",
  R: "0x59b0f1ea464e72b5b44ed1e9918ac4587ca1419f",
  /** `signerOrder`'s non-member. */
  X: "0xc9d45de5c3cb746bad9fb788f7a7e097e1efb76c",
} as const;

export const DEFAULT_POLICY = {
  members: [
    [1, "0x000000000000000000000000f699bec209043d2548510cb451ff32c84490cdb3"],
    [1, "0x000000000000000000000000fa1967cf433377c3228bc0f541dcb0a9f676aa97"],
    [3, "0x00000000000000000000000059b0f1ea464e72b5b44ed1e9918ac4587ca1419f"],
  ] as const,
  bytes:
    "0x020000000301000000000000000000000000f699bec209043d2548510cb451ff32c84490cdb301000000000000000000000000fa1967cf433377c3228bc0f541dcb0a9f676aa970300000000000000000000000059b0f1ea464e72b5b44ed1e9918ac4587ca1419f000000120101000000000000000100010100000000000000010101020000000200010000000002010000000000000001000201000000000000000101020200000002000100000000020100000000000000010202020000000200030000000002030000000202040000000003010000000000000001010301000000000000000102030300000002000100000000040100000000000000010005010000000000000001010501000000000000000100050100000000000000010205020000000201020000000005030000000200030000000000000000000000056bc75e2d631000000007ff" as Hex,
  length: 332,
} as const;

export const SIGN_UP_POLICY_SET = {
  opType: 0x0105,
  opVersion: 2,
  bytes:
    "0x40010001f2da16732d8b1807cf341522824d9942be9c3d21def66ac1ee79610191c7dedf00000009000000000000000000000000000000000000000000000000000000000000000006000000000000000000000000f699bec209043d2548510cb451ff32c84490cdb3000000000000000000000000000000019ae1823c000000019ae1b92a8000030000000000000000000de0b6b3a764000000000000000f42400000000000000000000000000000000001050002020000000201000000000000000000000000f699bec209043d2548510cb451ff32c84490cdb301000000000000000000000000fa1967cf433377c3228bc0f541dcb0a9f676aa970000000b0101000000000000000100010100000000000000010101020000000200010000000002010000000000000001000201000000000000000101020200000002000100000000030100000000000000010104010000000000000001000501000000000000000100050100000000000000010105020000000200010000000000000000000000056bc75e2d63100000000700000000020006000000404996ee67f794a46727da07bc1faa1963653de1f2eca3b0bf6b57da7f74bd150f7ca752978250cd14c7e744b03f9bcd048b27e1356aab0f9f6685010009a9162e0000009f0000002a02165d83fab6d8385e1715561f1f9dd0d85e300fd8a9c9ff44992f4ad63de84c600107363532392e696f1d00000000010000000000032c0e96e000172f8c8a47ebc54cc84ad8d7cac231df83dce336e308f68a3fc27a7096dcf0d8009c420cf9c0af3fcf0066d6f041adadb25a5570393a2b0f10a46e942a07829d5e885e26eca39c95e00b5ae78b582a7d775d3856d56588b555a256000000017d060500000040372f8c572cc4503a87fdc97d13c7601e340aaa2f7fa5928f7a760f47f28e048122c824e0217aaf7c6d47d1967e80010374886ff47e1edc5823b129eb461fdd8200000021027ad1270bddb0eef17bb8735dbc57868302163eefcf2cd76785c4ab6211ca9d82" as Hex,
  length: 743,
} as const;

type Who = "P" | "B" | "R";

export interface LockSignerCase {
  readonly id: string;
  readonly operation: "lock" | "unlock";
  readonly signers: readonly Who[];
  readonly expect: "admitted" | "0x0212";
}

export const LOCK_SIGNER_CASES: readonly LockSignerCase[] = [
  {
    id: "P locks on lane 8: lanes 8-15 admit any WALLET_LOCK",
    operation: "lock",
    signers: ["P"],
    expect: "admitted",
  },
  {
    id: "R locks on lane 9",
    operation: "lock",
    signers: ["R"],
    expect: "admitted",
  },
  {
    id: "B and R lock together: two signers that do not meet MONEY",
    operation: "lock",
    signers: ["B", "R"],
    expect: "0x0212",
  },
  {
    id: "P and B lock: MONEY by the minimal-set rule, a confirmed lock",
    operation: "lock",
    signers: ["P", "B"],
    expect: "admitted",
  },
  {
    id: "P, B and R lock: not a minimal set for MONEY",
    operation: "lock",
    signers: ["P", "B", "R"],
    expect: "0x0212",
  },
  {
    id: "P and B unlock",
    operation: "unlock",
    signers: ["P", "B"],
    expect: "admitted",
  },
  {
    id: "P, B and R unlock: not a minimal set for MONEY",
    operation: "unlock",
    signers: ["P", "B", "R"],
    expect: "0x0212",
  },
];

export interface LockRecordVector {
  readonly lock: readonly [Who, 0 | 1, number, number] | null;
  readonly cooldown: readonly (readonly [Who, number])[];
  readonly pending: readonly [2, number] | null;
}

export interface LockStep {
  readonly id: string;
  readonly t: number;
  readonly action?: "LOCK" | "UNLOCK";
  readonly by?: Who | "P with MONEY";
  readonly expect?: "admitted" | "0x0218";
  readonly record?: LockRecordVector;
  readonly read?: true;
  readonly live?: boolean;
  readonly rOnCooldown?: boolean;
}

export const LOCK_STEPS: readonly LockStep[] = [
  {
    id: "R locks",
    t: 1764720000000,
    action: "LOCK",
    by: "R",
    expect: "admitted",
    record: {
      lock: ["R", 0, 1764720000000, 1765324800000],
      cooldown: [],
      pending: null,
    },
    live: true,
  },
  {
    id: "R locks again: changes nothing",
    t: 1764806400000,
    action: "LOCK",
    by: "R",
    expect: "0x0218",
    record: {
      lock: ["R", 0, 1764720000000, 1765324800000],
      cooldown: [],
      pending: null,
    },
    live: true,
  },
  {
    id: "B takes the lock over: 7 days from now, and R waits 7 days",
    t: 1764892800000,
    action: "LOCK",
    by: "B",
    expect: "admitted",
    record: {
      lock: ["B", 0, 1764720000000, 1765497600000],
      cooldown: [["R", 1765497600000]],
      pending: null,
    },
    live: true,
  },
  {
    id: "R locks at 5 days: on cooldown until 9",
    t: 1765152000000,
    action: "LOCK",
    by: "R",
    expect: "0x0218",
    record: {
      lock: ["B", 0, 1764720000000, 1765497600000],
      cooldown: [["R", 1765497600000]],
      pending: null,
    },
    live: true,
  },
  {
    id: "8 days: B's lock holds",
    t: 1765411200000,
    read: true,
    live: true,
    rOnCooldown: true,
  },
  {
    id: "9 days: B's lock has lapsed",
    t: 1765497600000,
    read: true,
    live: false,
    rOnCooldown: false,
  },
  {
    id: "B locks at 10 days: B waits until 16",
    t: 1765584000000,
    action: "LOCK",
    by: "B",
    expect: "0x0218",
    record: {
      lock: ["B", 0, 1764720000000, 1765497600000],
      cooldown: [["R", 1765497600000]],
      pending: null,
    },
    live: false,
  },
  {
    id: "R locks at 10 days",
    t: 1765584000000,
    action: "LOCK",
    by: "R",
    expect: "admitted",
    record: {
      lock: ["R", 0, 1765584000000, 1766188800000],
      cooldown: [["B", 1766102400000]],
      pending: null,
    },
    live: true,
  },
  {
    id: "P and B lock (MONEY): confirmed, and R waits 7 days",
    t: 1765670400000,
    action: "LOCK",
    by: "P with MONEY",
    expect: "admitted",
    record: {
      lock: ["P", 1, 1765670400000, 0],
      cooldown: [
        ["R", 1766275200000],
        ["B", 1766102400000],
      ],
      pending: null,
    },
    live: true,
  },
  {
    id: "60 days: a confirmed lock never lapses",
    t: 1769904000000,
    read: true,
    live: true,
    rOnCooldown: false,
  },
  {
    id: "B alone locks over a confirmed lock: refused",
    t: 1769904000000,
    action: "LOCK",
    by: "B",
    expect: "0x0218",
    record: {
      lock: ["P", 1, 1765670400000, 0],
      cooldown: [
        ["R", 1766275200000],
        ["B", 1766102400000],
      ],
      pending: null,
    },
    live: true,
  },
  {
    id: "P and B unlock: no cooldown after a confirmed lock",
    t: 1769904000000,
    action: "UNLOCK",
    by: "P with MONEY",
    expect: "admitted",
    record: { lock: null, cooldown: [], pending: null },
    live: false,
  },
  {
    id: "P and B unlock again: nothing is locked",
    t: 1769904000001,
    action: "UNLOCK",
    by: "P with MONEY",
    expect: "0x0218",
    record: { lock: null, cooldown: [], pending: null },
    live: false,
  },
  {
    id: "R locks at 70 days, lapsing at 77",
    t: 1770768000000,
    action: "LOCK",
    by: "R",
    expect: "admitted",
    record: {
      lock: ["R", 0, 1770768000000, 1771372800000],
      cooldown: [],
      pending: null,
    },
    live: true,
  },
  {
    id: "R starts a recovery at 71 days, due at 85: it came before lapseAtMs, so it holds the lock",
    t: 1770854400000,
    record: {
      lock: ["R", 0, 1770768000000, 1771372800000],
      cooldown: [],
      pending: [2, 1772064000000],
    },
    live: true,
  },
  {
    id: "80 days: past lapseAtMs, held by the waiting recovery",
    t: 1771632000000,
    read: true,
    live: true,
    rOnCooldown: false,
  },
  {
    id: "B stops the recovery at 80 days: past lapseAtMs, the lock ends at once and R waits until 87",
    t: 1771632000000,
    record: { lock: null, cooldown: [["R", 1772236800000]], pending: null },
    live: false,
  },
  {
    id: "R locks at 86 days: refused",
    t: 1772150400000,
    action: "LOCK",
    by: "R",
    expect: "0x0218",
    record: { lock: null, cooldown: [["R", 1772236800000]], pending: null },
    live: false,
  },
  {
    id: "R locks at 87 days, lapsing at 94",
    t: 1772236800000,
    action: "LOCK",
    by: "R",
    expect: "admitted",
    record: {
      lock: ["R", 0, 1772236800000, 1772841600000],
      cooldown: [],
      pending: null,
    },
    live: true,
  },
  {
    id: "B starts a recovery at 95 days, after lapseAtMs: it holds no lock",
    t: 1772928000000,
    record: {
      lock: null,
      cooldown: [["R", 1773446400000]],
      pending: [2, 1773532800000],
    },
    live: false,
  },
  {
    id: "R locks at 101 days, when its wait from the lapse at 94 ends",
    t: 1773446400000,
    action: "LOCK",
    by: "R",
    expect: "admitted",
    record: {
      lock: ["R", 0, 1773446400000, 1774051200000],
      cooldown: [],
      pending: [2, 1773532800000],
    },
    live: true,
  },
  {
    id: "102 days: the recovery comes into force and ends the lock",
    t: 1773532800000,
    read: true,
    live: false,
    rOnCooldown: false,
  },
  {
    id: "a recovery coming into force puts no one on cooldown",
    t: 1773532800000,
    rOnCooldown: false,
  },
  {
    id: "R locks at 110 days, lapsing at 117",
    t: 1774224000000,
    action: "LOCK",
    by: "R",
    expect: "admitted",
    record: {
      lock: ["R", 0, 1774224000000, 1774828800000],
      cooldown: [],
      pending: null,
    },
    live: true,
  },
  {
    id: "B starts a recovery at 111 days, due at 125",
    t: 1774310400000,
    record: {
      lock: ["R", 0, 1774224000000, 1774828800000],
      cooldown: [],
      pending: [2, 1775520000000],
    },
    live: true,
  },
  {
    id: "120 days: held",
    t: 1775088000000,
    read: true,
    live: true,
    rOnCooldown: false,
  },
  {
    id: "B replaces it at 120 days, after lapseAtMs: the lock ends at once",
    t: 1775088000000,
    record: {
      lock: null,
      cooldown: [["R", 1775692800000]],
      pending: [2, 1775692800000],
    },
    live: false,
  },
];
