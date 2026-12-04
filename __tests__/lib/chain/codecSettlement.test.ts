/**
 * @jest-environment node
 */
import type { Hex } from "viem";
import { decodeCe, encodeCe } from "@/lib/chain/codec/ce";
import { encodeType } from "@/lib/chain/codec/eip712";
import { txHeader, txIdOf, ZERO32 } from "@/lib/chain/codec/envelope";
import {
  OpType,
  SETTLEMENT_REQUEST,
  SETTLEMENT_REQUEST_BODY,
} from "@/lib/chain/codec/ops";
import { digestOf } from "@/lib/chain-identity/operation";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import ruleVersion7 from "../chain-identity/fixtures/ops-rule-version-7.json";

/**
 * SETTLEMENT_REQUEST (0x0609) against the chain's schema registry, as a
 * rule version 7 gateway gives it at `GET /v1/ops` (chain-tx `schema.rs`):
 * bytes32 decisionId, uint32 occurrence, uint16 maxEntries, in that order.
 */
const chainOp = ruleVersion7.ops.find(
  (op) => op.name === "SETTLEMENT_REQUEST"
);
const NETWORK_ID: Hex = `0x${"ab".repeat(32)}`;
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const KEY_ID: Hex = `0x${"00".repeat(12)}${"11".repeat(20)}`;

describe("SETTLEMENT_REQUEST in the codec", () => {
  it("has the chain's operation code and primary type", () => {
    expect(OpType.SETTLEMENT_REQUEST).toBe(0x0609);
    expect(chainOp?.opType).toBe(OpType.SETTLEMENT_REQUEST);
    expect(SETTLEMENT_REQUEST).toMatchObject({
      opType: 0x0609,
      opVersion: 1,
      name: "SETTLEMENT_REQUEST",
      primaryType: chainOp?.primaryType,
    });
  });

  it("types its body as the chain's schema does, field by field", () => {
    expect(encodeType(SETTLEMENT_REQUEST_BODY)).toBe(
      "SettlementRequestBody(bytes32 decisionId,uint32 occurrence,uint16 maxEntries)"
    );
    const fields = chainOp?.body.map(({ name, type }) => `${type} ${name}`);
    expect(`SettlementRequestBody(${fields?.join(",")})`).toBe(
      encodeType(SETTLEMENT_REQUEST_BODY)
    );
  });

  it("pins the same EIP-712 body the site signs with", () => {
    expect(pinnedTypes("SettlementRequest")).toEqual({
      SettlementRequest: [
        { name: "header", type: "TxHeader" },
        { name: "body", type: "SettlementRequestBody" },
      ],
      TxHeader: expect.any(Array),
      SettlementRequestBody: chainOp?.body,
    });
  });

  it("gives the same txId as the pinned types under viem", () => {
    // A codec vector; its header values aren't a settle lane.
    const body = { decisionId: DECISION, occurrence: 4, maxEntries: 27 };
    const header = txHeader({
      ruleVersion: 7,
      keyId: KEY_ID,
      nonceLane: 12,
      nonce: 3n,
      notBefore: 10n,
      expiresAt: 600_010n,
      feeMode: 3,
      maxFee: 90_000_000_000_000_000n,
      maxWork: 6_000_000n,
    });
    const txId = txIdOf({
      networkId: NETWORK_ID,
      header,
      op: SETTLEMENT_REQUEST,
      body,
    });
    const viaPinned = digestOf({
      domain: { name: "6529 Network", version: "1", salt: NETWORK_ID },
      primaryType: "SettlementRequest",
      types: {},
      message: {
        header: {
          ruleVersion: 7,
          principal: ZERO32,
          keyType: 1,
          keyId: KEY_ID,
          authRef: ZERO32,
          nonceLane: 12,
          nonce: "3",
          notBefore: "10",
          expiresAt: "600010",
          ethRefNumber: "0",
          ethRefHash: ZERO32,
          feeMode: 3,
          sponsorRef: ZERO32,
          maxFee: "90000000000000000",
          maxWork: "6000000",
          tipPerRU: "0",
        },
        body,
      },
    });
    expect(viaPinned).toBe(txId);
  });

  it("encodes its body in CE and holds maxEntries to 16 bits", () => {
    const body = { decisionId: DECISION, occurrence: 4, maxEntries: 1_024 };
    expect(decodeCe(SETTLEMENT_REQUEST_BODY, encodeCe(SETTLEMENT_REQUEST_BODY, body))).toEqual(body);
    expect(() =>
      encodeCe(SETTLEMENT_REQUEST_BODY, { ...body, maxEntries: 65_536 })
    ).toThrow();
  });
});
