import {
  getPqEnrolError,
  getPqErrorKey,
  isPqRevokeRefusal,
} from "@/components/e2ee/pq/e2eePqErrors";
import { E2eeApiError } from "@/lib/e2ee/api-errors";
import { E2eeError } from "@/lib/e2ee/engine/errors";

describe("post-quantum error copy", () => {
  it.each([
    ["E2EE_SIGNATURE_REJECTED", "e2ee.pq.error.declined"],
    ["E2EE_PQ_CODE_NO_MATCH", "e2ee.pq.error.noMatch"],
    ["E2EE_PQ_CANNOT_APPROVE", "e2ee.pq.approve.elsewhere"],
    ["E2EE_PQ_WRONG_RECOVERY_CODE", "e2ee.pq.error.wrongRecoveryCode"],
    ["E2EE_PQ_ALREADY_ENROLLED", "e2ee.pq.error.alreadyOn"],
    ["E2EE_PQ_REFUSED", "e2ee.pq.error.refused"],
    ["E2EE_PQ_OTHER_WALLET", "e2ee.pq.error.otherWallet"],
  ] as const)("maps %s", (code, key) => {
    expect(getPqErrorKey(new E2eeError(code))).toBe(key);
  });

  it("maps a server refusal the engine passed through, and anything else to the generic copy", () => {
    expect(
      getPqErrorKey(
        new E2eeApiError({
          message: "bad",
          status: 400,
          code: "E2EE_BAD_PQ_GRANT",
          reason: "signature",
        })
      )
    ).toBe("e2ee.pq.error.refused");
    expect(getPqErrorKey(new Error("offline"))).toBe("e2ee.pq.error.generic");
  });

  it("sends a changed device list back to the list and a refused secret back to the code", () => {
    expect(
      getPqEnrolError(new E2eeError("E2EE_INVALID_INPUT", "keepDeviceKeys"))
    ).toEqual({ key: "e2ee.pq.error.devicesChanged", step: "devices" });
    expect(
      getPqEnrolError(
        new E2eeError("E2EE_INVALID_INPUT", "keepDeviceKeys.count")
      )
    ).toEqual({ key: "e2ee.pq.enrol.devices.tooMany", step: "devices" });
    expect(
      getPqEnrolError(new E2eeError("E2EE_INVALID_INPUT", "recoverySecret"))
    ).toEqual({ key: "e2ee.backup.error.codeFormat", step: "code" });
    expect(getPqEnrolError(new E2eeError("E2EE_SIGNATURE_FAILED"))).toEqual({
      key: "e2ee.pq.error.walletFailed",
      step: "devices",
    });
    expect(getPqEnrolError(new E2eeError("E2EE_PQ_OTHER_WALLET"))).toEqual({
      key: "e2ee.pq.error.otherWallet",
      step: "devices",
    });
  });

  it("recognizes the refusal of a revocation by an unapproved device", () => {
    expect(
      isPqRevokeRefusal(
        new E2eeApiError({
          message: "E2EE_NOT_YOUR_DEVICE",
          status: 403,
          code: "E2EE_NOT_YOUR_DEVICE",
          reason: "revoker_not_approved",
        })
      )
    ).toBe(true);
    expect(isPqRevokeRefusal(new E2eeError("E2EE_NOT_ALLOWED"))).toBe(true);
    expect(
      isPqRevokeRefusal(
        new E2eeApiError({
          message: "E2EE_NOT_YOUR_DEVICE",
          status: 403,
          code: "E2EE_NOT_YOUR_DEVICE",
        })
      )
    ).toBe(false);
    expect(isPqRevokeRefusal(new Error("offline"))).toBe(false);
  });
});
