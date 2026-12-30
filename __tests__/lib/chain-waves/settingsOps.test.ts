import { wavePolicyReplace } from "@/lib/chain-waves/settingsOps";
import {
  accepts,
  ADMIN_GROUP,
  CID,
  gatewayBody,
  NO_GROUP,
  op,
  PRINCIPAL,
  WALLET,
  WAVE,
  ZERO_DECISION,
} from "./wavePolicyDraftFixture";

describe("WAVE_POLICY_REPLACE at a wave's scope", () => {
  it("spells out every body field, the decision's scope absent or zero", () => {
    const { request, primaryType } = op();
    expect(primaryType).toBe("WavePolicyReplace");
    expect(request).toEqual({
      opType: "WAVE_POLICY_REPLACE",
      principal: PRINCIPAL,
      keyType: 1,
      signer: WALLET,
      body: {
        waveId: WAVE,
        expectedVersion: 1,
        decisionId: null,
        expectedConfigVersion: 0,
        newController: null,
        readGroup: NO_GROUP,
        postGroup: NO_GROUP,
        adminGroup: ADMIN_GROUP,
        submitGroup: NO_GROUP,
        voteGroup: NO_GROUP,
        metadataCid: CID,
        decision: null,
      },
    });
  });

  it("accepts the gateway's draft with a zero decision", () => {
    expect(accepts(gatewayBody())).toBe(true);
  });

  it.each([
    ["a decision", { decision: { ...ZERO_DECISION, kind: 1 } }],
    ["a rolling decision", { decision: { ...ZERO_DECISION, rolling: true } }],
    ["a decision id", { decisionId: WAVE }],
    ["a new controller", { newController: PRINCIPAL }],
    ["another admin group", { adminGroup: { ...ADMIN_GROUP, version: 2 } }],
    ["another read group", { readGroup: ADMIN_GROUP }],
    ["a submit group", { submitGroup: ADMIN_GROUP }],
    ["another document", { metadataCid: `0x01551220${"e6".repeat(32)}` }],
    ["another wave version", { expectedVersion: 2 }],
  ])("refuses a draft that adds %s", (_name, over) => {
    expect(accepts(gatewayBody(over))).toBe(false);
  });

  it("refuses inputs the chain can't take before any draft", () => {
    const build = (input: Partial<Parameters<typeof wavePolicyReplace>[2]>) =>
      wavePolicyReplace(
        PRINCIPAL,
        { kind: "wallet", address: WALLET },
        {
          waveId: WAVE,
          expectedVersion: 1,
          readGroup: NO_GROUP,
          postGroup: NO_GROUP,
          adminGroup: ADMIN_GROUP,
          metadataCid: CID,
          ...input,
        }
      );
    expect(() => build({ expectedVersion: 0 })).toThrow(RangeError);
    expect(() => build({ metadataCid: "0x1234" })).toThrow(RangeError);
    expect(() => build({ waveId: "0x05" })).toThrow(RangeError);
    expect(() =>
      build({ adminGroup: { groupId: ADMIN_GROUP.groupId, version: -1 } })
    ).toThrow(RangeError);
  });
});
