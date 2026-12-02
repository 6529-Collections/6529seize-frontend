import {
  getCompetitionSignatureFailureKey,
  toCompetitionSignatureError,
} from "@/hooks/competitions/useCompetitionSignature";
import {
  getSubmissionSigningOutcome,
  toChainWalletSigningError,
} from "@/components/waves/memes/submission/utils/submissionSigningOutcome";

const declined = Object.assign(new Error("User rejected the request."), {
  code: 4001,
});
const walletFailure = Object.assign(new Error("Internal JSON-RPC error."), {
  code: -32603,
});
const walletRequired = (() => {
  const ErrorClass = toCompetitionSignatureError(new Error("x"))
    .constructor as new (reason: "walletNotConnected") => Error;
  return new ErrorClass("walletNotConnected");
})();

describe("getSubmissionSigningOutcome", () => {
  it("maps a declined signature to cancelled", () => {
    expect(getSubmissionSigningOutcome(declined)).toBe("cancelled");
    expect(
      getSubmissionSigningOutcome(toCompetitionSignatureError(declined))
    ).toBe("cancelled");
  });

  it("maps a failed signature step to failed", () => {
    expect(
      getSubmissionSigningOutcome(toCompetitionSignatureError(walletFailure))
    ).toBe("failed");
  });

  it("maps a missing wallet to walletRequired", () => {
    expect(getSubmissionSigningOutcome(walletRequired)).toBe("walletRequired");
  });

  it("leaves every other error alone", () => {
    expect(getSubmissionSigningOutcome(walletFailure)).toBeNull();
    expect(getSubmissionSigningOutcome(new Error("API down"))).toBeNull();
    expect(getSubmissionSigningOutcome("text")).toBeNull();
  });
});

describe("toChainWalletSigningError", () => {
  it("marks a wallet failure raised while waiting for the wallet", () => {
    const wrapped = toChainWalletSigningError(walletFailure, {
      waitingForWallet: true,
      isKnownChainFailure: false,
    });
    expect(getCompetitionSignatureFailureKey(wrapped)).toBe(
      "competitions.signatureFailed"
    );
    expect(wrapped?.cause).toBe(walletFailure);
  });

  it("keeps a declined signature, a known chain refusal, and later-stage errors as they are", () => {
    expect(
      toChainWalletSigningError(declined, {
        waitingForWallet: true,
        isKnownChainFailure: false,
      })
    ).toBeNull();
    expect(
      toChainWalletSigningError(walletFailure, {
        waitingForWallet: true,
        isKnownChainFailure: true,
      })
    ).toBeNull();
    expect(
      toChainWalletSigningError(walletFailure, {
        waitingForWallet: false,
        isKnownChainFailure: false,
      })
    ).toBeNull();
  });
});
