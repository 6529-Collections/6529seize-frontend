import type { Hex } from "viem";

import {
  AI_NETWORK_ID,
  AI_VECTORS,
} from "../../../chain-ai/fixtures/aiOpVectors";
import type { FamilyFixtures } from "./types";

/**
 * Made-up asks, and the validator's lanes, vectors and examples, for the
 * operations of lib/chain/codec/families/ai.ts.
 *
 * Each is signed by a wallet for itself (principal zero) on the everyday
 * lanes, so no lane is listed. The body types are the validator's own
 * `encodeType` without TxHeader, and the type hashes its `typeHash`, from
 * crates/chain-tx/vectors/ai at release 0.31.12, commit 0d5bd14f:
 * `chain-stage1-vectors.json` (sha256
 * 811eb48182a72fcb1f89cfd69be9876753724f2154672bdf7104ceaac3d9c263) for the
 * model list and the channels, `chain-transactions-vectors.json` (sha256
 * 631fe4abb036623c9ade6457faacd787b55c3e2e48a7dba1ef387fc801425b74) for
 * providers and serving keys (__tests__/lib/chain-ai/fixtures/aiOpVectors.ts).
 *
 * SERVING_GRANT_OWN, the first form by case, brings that file's `vectors`
 * 72 whole: `unsigned` is its `signedTx` up to the end of its body. The
 * file's `ceBody` starts with the case, which the page writes in the
 * envelope (envelope.ts), so the example gives no `ceBody`.
 */

const WALLET: Hex = "0x5e1f0b6ad3c2a4f9e8d7c6b5a4938271605f4e3d";
const word = (address: Hex): Hex => `0x${"00".repeat(12)}${address.slice(2)}`;
const CID: Hex = `0x01551220${"ab".repeat(32)}`;
const SIGNATURE: Hex = `0x${"5a".repeat(65)}`;
const OWN = { principal: null } as const;

const GRANT = {
  account: WALLET,
  authVersion: "2",
  keys: [`0x${"6b".repeat(32)}`],
  keyProofs: [`0x${"7c".repeat(64)}`],
  keyCount: 1,
  postBefore: "1800000000000",
};

export const AI_FIXTURES: FamilyFixtures = {
  asks: [
    {
      op: "MODEL_REGISTER",
      body: {
        kind: 1,
        inputs: 1,
        outputs: 1,
        filesCid: CID,
        cidProfile: 2,
        filesRoot: `0x${"f1".repeat(32)}`,
        totalBytes: "2500000000",
        licenseId: 1,
        licenseClass: 1,
        conditions: 1,
        engines: 1,
        manifestCid: CID,
        manifestSha256: `0x${"ab".repeat(32)}`,
        baseModelId: `0x${"00".repeat(32)}`,
        relation: 0,
        auditRef: [],
      },
      over: OWN,
    },
    {
      op: "MODEL_WITHDRAW",
      body: { modelId: `0x${"3d".repeat(32)}` },
      over: OWN,
    },
    {
      op: "PROVIDER_REGISTER",
      body: {
        offers: 1,
        classes: 1,
        docCid: CID,
        docHash: `0x${"d0".repeat(32)}`,
        contact: [`0x${"63".repeat(12)}`],
      },
      over: OWN,
    },
    {
      op: "PROVIDER_UPDATE",
      body: {
        expectedVersion: 2,
        offers: 1,
        classes: 3,
        docCid: CID,
        docHash: `0x${"d1".repeat(32)}`,
        pause: 0,
        contact: [],
      },
      over: OWN,
    },
    {
      op: "SERVING_GRANT_POST",
      body: {
        ...GRANT,
        anchorEpoch: "12",
        anchorMix: `0x${"8e".repeat(32)}`,
        signature: SIGNATURE,
      },
      over: OWN,
    },
    {
      op: "SERVING_GRANT_OWN",
      body: { ...GRANT, postBeforeSeconds: "1800000000" },
      over: OWN,
    },
    {
      op: "CHANNEL_OPEN",
      body: {
        provider: word("0x9c4b2e7f1a0d3c6b5e8f7a2d1c0b9e8f7a6d5c4b"),
        amount: "5000000000000000000",
        expiresAt: "1800003600000",
        keyType: 1,
        key: word(WALLET),
      },
      over: OWN,
    },
    {
      op: "CHANNEL_CLAIM",
      body: {
        channelId: `0x${"c4".repeat(32)}`,
        cumulative: "3000",
        increase: "1000",
        seq: "4",
        lastReceipt: `0x${"e2".repeat(32)}`,
        issuedAt: "1800000000000",
        signature: SIGNATURE,
      },
      over: OWN,
    },
    {
      op: "CHANNEL_CLOSE_COOP",
      body: {
        channelId: `0x${"c4".repeat(32)}`,
        finalPaid: "3000",
        payerSig: "0x",
        providerSig: SIGNATURE,
        validUntil: "1800000600000",
      },
      over: OWN,
    },
  ],
  lanes: {},
  vectors: {
    MODEL_REGISTER: {
      bodyType:
        "ModelRegisterBody(uint8 kind,uint8 inputs,uint16 outputs,bytes filesCid,uint8 cidProfile,bytes32 filesRoot,uint64 totalBytes,uint16 licenseId,uint8 licenseClass,uint32 conditions,uint16 engines,bytes manifestCid,bytes32 manifestSha256,bytes32 baseModelId,uint8 relation,AuditRef[] auditRef)AuditRef(bytes32 intFilesRoot,bytes32 intSpecSha256,bytes32 intrefBuild,uint16 commitScheme,bytes32 proverConfigRoot,uint32 maxContext,uint8 decodeModes,uint16[] proofKinds)",
      typeHash: AI_VECTORS.MODEL_REGISTER.typeHash,
    },
    MODEL_WITHDRAW: {
      bodyType: "ModelWithdrawBody(bytes32 modelId)",
      typeHash: AI_VECTORS.MODEL_WITHDRAW.typeHash,
    },
    PROVIDER_REGISTER: {
      bodyType:
        "ProviderRegisterBody(uint8 offers,uint8 classes,bytes docCid,bytes32 docHash,bytes[] contact)",
      typeHash: AI_VECTORS.PROVIDER_REGISTER.typeHash,
    },
    PROVIDER_UPDATE: {
      bodyType:
        "ProviderUpdateBody(uint32 expectedVersion,uint8 offers,uint8 classes,bytes docCid,bytes32 docHash,uint8 pause,bytes[] contact)",
      typeHash: AI_VECTORS.PROVIDER_UPDATE.typeHash,
    },
    SERVING_GRANT_POST: {
      bodyType:
        "ServingGrantPostBody(address account,uint64 authVersion,bytes32[] keys,bytes[] keyProofs,uint8 keyCount,uint64 postBefore,uint64 anchorEpoch,bytes32 anchorMix,bytes signature)",
      typeHash: AI_VECTORS.SERVING_GRANT_POST.typeHash,
    },
    SERVING_GRANT_OWN: {
      bodyType:
        "ServingGrantOwnBody(address account,uint64 authVersion,bytes32[] keys,bytes[] keyProofs,uint8 keyCount,uint64 postBefore,uint64 postBeforeSeconds)",
      typeHash: AI_VECTORS.SERVING_GRANT_OWN.typeHash,
    },
    CHANNEL_OPEN: {
      bodyType:
        "ChannelOpenBody(bytes32 provider,uint128 amount,uint64 expiresAt,uint8 keyType,bytes32 key)",
      typeHash: AI_VECTORS.CHANNEL_OPEN.typeHash,
    },
    CHANNEL_CLAIM: {
      bodyType:
        "ChannelClaimBody(bytes32 channelId,uint128 cumulative,uint128 increase,uint64 seq,bytes32 lastReceipt,uint64 issuedAt,bytes signature)",
      typeHash: AI_VECTORS.CHANNEL_CLAIM.typeHash,
    },
    CHANNEL_CLOSE_COOP: {
      bodyType:
        "ChannelCloseCoopBody(bytes32 channelId,uint128 finalPaid,bytes payerSig,bytes providerSig,uint64 validUntil)",
      typeHash: AI_VECTORS.CHANNEL_CLOSE_COOP_BY_PROVIDER.typeHash,
    },
  },
  examples: {
    // chain-transactions-vectors.json, vectors 72: the own form, sent by
    // the provider's wallet while its record is paused.
    SERVING_GRANT_OWN: {
      networkId: AI_NETWORK_ID,
      header: AI_VECTORS.SERVING_GRANT_OWN.header,
      body: AI_VECTORS.SERVING_GRANT_OWN.body,
      unsigned:
        "0x4001000153929f81f84ac199d1155e0cff0ae25cc43ca45d7434abdabf675c583f1c02b50000000a0000000000000000000000000000000000000000000000000000000000000000010000000000000000000000002b5ad5c4795c026514f8317c7a215e218dccd6cf00000000000000000000000003000001a2794b7cc0000001a279826b40000300000000000000000000b1a2bc2ec50000000000000005f564000000000000000000000000000000001009000100022b5ad5c4795c026514f8317c7a215e218dccd6cf000000000000000100000001d019d73cacf781fb70bd9a012dbe246f47e5df413895de12401da00ee82ab50500000001000000402ce435009c70b4509f8d283ca7178a50cac85890a9a98ded3c109dac4bf82e9d1d09364af6fe4efabbead5a06cf37dc3d3f32701ea9d91a557ce5a9a76ebc50601000001a27e5db480000000006b2265d0",
      txId: AI_VECTORS.SERVING_GRANT_OWN.txId,
    },
  },
};
