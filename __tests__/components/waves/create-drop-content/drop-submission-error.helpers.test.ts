import { getDropSubmissionErrorContent } from "@/components/waves/create-drop-content/drop-submission-error.helpers";
import {
  toCompetitionSignatureError,
  walletNotConnectedSignatureError,
} from "@/hooks/competitions/useCompetitionSignature";

it("shows the consumed-approval explanation instead of generic retry guidance", () => {
  const error = Object.assign(new Error("approval used"), {
    response: { body: { code: "MODERATION_PERMIT_CONSUMED" } },
  });
  expect(
    getDropSubmissionErrorContent({
      error,
      locale: "en-US",
      isContentModerationRejection: false,
      isProfileSuspendedRejection: false,
    })
  ).toEqual({
    description:
      "This approval has already been used. Only a retry of the original submission can return the saved result.",
  });
});

describe("a decision entry that stopped at the wallet signature", () => {
  const content = (error: unknown) =>
    getDropSubmissionErrorContent({
      error,
      locale: "en-US",
      isContentModerationRejection: false,
      isProfileSuspendedRejection: false,
    });

  it("explains a failed signature without a details line", () => {
    expect(
      content(
        toCompetitionSignatureError(
          Object.assign(new Error("Internal JSON-RPC error."), {
            code: -32603,
          })
        )
      )
    ).toEqual({
      description:
        "Your wallet didn’t complete the signature. Your input has been preserved. Open your wallet, finish or reject any waiting request (including one from another 6529 tab or app), then try again.",
    });
  });

  it("asks for a wallet when none is connected", () => {
    expect(content(walletNotConnectedSignatureError())).toEqual({
      description:
        "This decision needs a signature from your wallet, and no wallet is connected in this window. Connect your wallet, then try again. Your input has been preserved.",
    });
  });
});
