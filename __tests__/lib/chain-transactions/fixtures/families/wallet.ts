import type { Hex } from "viem";

import { SIGN_UP_POLICY_SET } from "../walletVectors";
import type { FamilyFixtures } from "./types";

/**
 * Made-up asks, and the validator's lanes, vectors and examples, for the
 * operations of lib/chain/codec/families/wallet.ts, and for the three of
 * the same group the page signs from SIGNED_OPS directly
 * (CAPABILITY_GRANT, CAPABILITY_REVOKE and POLICY_CANCEL).
 *
 * The nonce lanes are `LANES` of crates/node-ui/assets/wallet-api.js
 * at validator commit 0d5bd14f, sha256
 * 3203fe83986722a00faf474fa61cb5e0baf9259e12158e1b3cf186c1b0f22208. The
 * vectors and the example come from `crates/chain-tx` at the same commit:
 *
 * - `vectors/p40/operation-vectors.out.txt` (sha256
 *   0641a31efb67fa423d6cc4feb0401e59ef4f5e241946def36e1a489aad79f16e):
 *   `op.0x0301.CAPABILITY_GRANT`, `op.0x0302.CAPABILITY_ACCEPT` and
 *   `op.0x0303.CAPABILITY_REVOKE`, each bodyType and typeHash.
 * - `vectors/spec/vectors-proposal-actions.json` (sha256
 *   eae3b710a081b60996cb2a7f643b214b59fa0f37282945c036e5662860037ea7):
 *   `types`' PolicyCancel and ProposalExecute3, each typeHash, and the
 *   body's part of its encodeType.
 * - `src/wallet_rules/tests.rs` (sha256
 *   1ca5d7594c89e76eb2668829db64524684a954eebf480a15a2553f218dd95d91):
 *   `encode_type` of RecoveryStart2Body and WalletLockBody.
 * - `vectors/spec/vectors-passkeys.json` (sha256
 *   96030fb5a54a9d2668ac7552e8200411f33baf42d4f4209442fe438625e704d1):
 *   `transactions.typeHashes`' WalletLock and RecoveryStart2, and
 *   `transactions.signUp.policySet`, a signed POLICY_SET at opVersion 2:
 *   its txId and bytes (../walletVectors.ts `SIGN_UP_POLICY_SET`).
 *
 * POLICY_SET 2's body type is in none of them as text; its whole
 * transaction pins it. SHARED_CREATE has no vector.
 */

/** Made-up accounts and ids for the asks. */
const IDENTITY_ACCOUNT: Hex = `0x${"7e".repeat(32)}`;
const GRANT_ID: Hex = `0x${"9a".repeat(32)}`;
const PROPOSAL_ID: Hex = `0x${"b2".repeat(32)}`;
const ZERO: Hex = `0x${"00".repeat(32)}`;
const walletWord = (address: string): Hex => `0x${"00".repeat(12)}${address}`;
const EVERYDAY_WALLET = walletWord("2222222222222222222222222222222222222222");
const RECOVERY_WALLET = walletWord("3333333333333333333333333333333333333333");

/** Made-up rules: an everyday wallet and a recovery wallet. */
const MADE_UP_RULES = {
  version: 2,
  members: [
    { kind: 1, id: EVERYDAY_WALLET },
    { kind: 1, id: RECOVERY_WALLET },
  ],
  nodes: [
    { class: 1, op: 1, inputs: [], arg: "0x00" },
    { class: 2, op: 1, inputs: [], arg: "0x01" },
  ],
  dailyLimit: "100000000000000000000",
  recoveryDelayDays: 7,
  soloStop: 0,
};

/** The safety nonce lanes: a lock and a recovery wait only in these. */
const SAFETY = [8, 9, 10, 11, 12, 13, 14, 15];

/**
 * The sign-up transaction's bytes up to its signature list: the envelope
 * to its body (181 bytes), then the body (218). Read from the signed
 * bytes field by field, as the chain's encoding writes them; the
 * signature list's count follows.
 */
const SIGN_UP_UNSIGNED_BYTES = 181 + 218;

export const WALLET_FIXTURES: FamilyFixtures = {
  asks: [
    {
      op: "WALLET_LOCK",
      body: { action: 1 },
      over: { principal: null, nonceLane: 8 },
    },
    { op: "POLICY_SET", body: MADE_UP_RULES, over: { principal: null } },
    {
      op: "RECOVERY_START",
      body: { ...MADE_UP_RULES, starters: 6 },
      over: { principal: null, nonceLane: 9 },
    },
    {
      op: "SHARED_CREATE",
      body: {
        version: 1,
        members: MADE_UP_RULES.members,
        nodes: [{ class: 1, op: 1, inputs: [], arg: "0x00" }],
      },
      over: { principal: null },
    },
    {
      op: "PROPOSAL_EXECUTE",
      body: { proposalId: PROPOSAL_ID, opType: 0x0901, opVersion: 1 },
    },
    {
      op: "CAPABILITY_ACCEPT",
      body: { grantId: GRANT_ID, expectedVersion: 1, accept: true },
    },
    {
      op: "CAPABILITY_GRANT",
      body: {
        granteeKind: 1,
        grantee: IDENTITY_ACCOUNT,
        granteeKeyType: 2,
        granteePublicKey: `0x${"aa".repeat(32)}`,
        ops: [0x0102, 0x0701],
        flags: 0,
        scopes: [],
        budgets: [],
        notBefore: "0",
        expiresAt: "1767225600000",
        acceptMode: 0,
      },
    },
    {
      op: "CAPABILITY_REVOKE",
      body: { grantId: GRANT_ID, expectedVersion: 2 },
      over: { nonceLane: 8 },
    },
    {
      op: "POLICY_CANCEL",
      body: { kind: 1, proposalId: ZERO },
      over: { principal: null, nonceLane: 2 },
    },
  ],
  lanes: {
    WALLET_LOCK: SAFETY,
    POLICY_SET: [0],
    RECOVERY_START: SAFETY,
    CAPABILITY_REVOKE: [0, ...SAFETY],
    POLICY_CANCEL: [2, ...SAFETY],
  },
  vectors: {
    WALLET_LOCK: {
      bodyType: "WalletLockBody(uint8 action)",
      typeHash:
        "0x3997c7bd38c6a24d55e458c8a99b9b210d4c5216e7d160a9ea0c813533feaa85",
    },
    RECOVERY_START: {
      bodyType:
        "RecoveryStart2Body(uint8 version,PolicyMember[] members,PolicyNode[] nodes,uint128 dailyLimit,uint16 recoveryDelayDays,uint8 soloStop,uint16 starters)PolicyMember(uint8 kind,bytes32 id)PolicyNode(uint8 class,uint8 op,uint8[] inputs,bytes arg)",
      typeHash:
        "0xab0c082502f9ed93213b13d29b89a76db7134e9ed77d3b3e7b192c9db81afb02",
    },
    PROPOSAL_EXECUTE: {
      bodyType:
        "ProposalExecute3Body(bytes32 proposalId,uint16 opType,uint16 opVersion)",
      typeHash:
        "0x488f27913461bc5d41e6498001e2441a57816e678a10d0eaac0360e9aaf30349",
    },
    CAPABILITY_ACCEPT: {
      bodyType:
        "CapabilityAcceptBody(bytes32 grantId,uint32 expectedVersion,bool accept)",
      typeHash:
        "0x3cee07a0843ea84b14b262999d5b2cefe4ed49518b03d4fa050ebeab0db16a8b",
    },
    CAPABILITY_GRANT: {
      bodyType:
        "CapabilityGrantBody(uint8 granteeKind,bytes32 grantee,uint8 granteeKeyType,bytes granteePublicKey,uint16[] ops,uint16 flags,Scope[] scopes,BudgetLimit[] budgets,uint64 notBefore,uint64 expiresAt,uint8 acceptMode)BudgetLimit(uint8 kind,bytes32 assetId,uint128 limit)Scope(uint16 objectKind,bytes32 objectId)",
      typeHash:
        "0x38f9258be576af63265dc6ca0c8b74859fb5bcbadb86b8421b45a4aefc089286",
    },
    CAPABILITY_REVOKE: {
      bodyType:
        "CapabilityRevokeBody(bytes32 grantId,uint32 expectedVersion,uint64 p2pSeqCutoff)",
      typeHash:
        "0x9a2adefa5852356a286bbb2e20efa12d5b6ce8f4e4e738a7c1eaf528bb673086",
    },
    POLICY_CANCEL: {
      bodyType: "PolicyCancelBody(uint8 kind,bytes32 proposalId)",
      typeHash:
        "0xe518cbaf3d5f9d1b7ddd162b8e1feb12eed0ea6eb62154c8563c63e477f823fc",
    },
  },
  examples: {
    // The sign-up's rules: two everyday wallets, a passkey's (keyType 6)
    // and a second, under the validator app's default classes.
    POLICY_SET: {
      networkId:
        "0xf2da16732d8b1807cf341522824d9942be9c3d21def66ac1ee79610191c7dedf",
      header: {
        ruleVersion: 9,
        keyType: 6,
        keyId: walletWord("f699bec209043d2548510cb451ff32c84490cdb3"),
        notBefore: 1_764_720_000_000n,
        expiresAt: 1_764_723_600_000n,
        feeMode: 3,
        maxFee: 1_000_000_000_000_000_000n,
        maxWork: 1_000_000n,
      },
      body: {
        version: 2,
        members: [
          {
            kind: 1,
            id: walletWord("f699bec209043d2548510cb451ff32c84490cdb3"),
          },
          {
            kind: 1,
            id: walletWord("fa1967cf433377c3228bc0f541dcb0a9f676aa97"),
          },
        ],
        nodes: [
          { class: 1, op: 1, inputs: [], arg: "0x00" },
          { class: 1, op: 1, inputs: [], arg: "0x01" },
          { class: 1, op: 2, inputs: [0, 1], arg: "0x" },
          { class: 2, op: 1, inputs: [], arg: "0x00" },
          { class: 2, op: 1, inputs: [], arg: "0x01" },
          { class: 2, op: 2, inputs: [0, 1], arg: "0x" },
          { class: 3, op: 1, inputs: [], arg: "0x01" },
          { class: 4, op: 1, inputs: [], arg: "0x00" },
          { class: 5, op: 1, inputs: [], arg: "0x00" },
          { class: 5, op: 1, inputs: [], arg: "0x01" },
          { class: 5, op: 2, inputs: [0, 1], arg: "0x" },
        ],
        dailyLimit: 100_000_000_000_000_000_000n,
        recoveryDelayDays: 7,
        soloStop: 0,
      },
      unsigned: SIGN_UP_POLICY_SET.bytes.slice(
        0,
        2 + 2 * SIGN_UP_UNSIGNED_BYTES
      ) as Hex,
      txId: "0x2c0e96e000172f8c8a47ebc54cc84ad8d7cac231df83dce336e308f68a3fc27a",
    },
  },
};
