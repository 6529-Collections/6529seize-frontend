import { render, screen, within } from "@testing-library/react";
import BrowserWalletDetails from "@/components/desktop/BrowserWalletDetails";

describe("BrowserWalletDetails", () => {
  it("attributes a submission notice and preserves the signed text", () => {
    const notice = "Submission only.\nReviewed on Monday.";
    render(
      <BrowserWalletDetails
        locale="en-US"
        description={{
          kind: "typedData",
          schema: "memesSubmission",
          summary: { artwork: "My Meme", destination: "Main Stage" },
          statement: notice,
          details: [{ label: "Notice", value: notice }],
        }}
      />
    );

    const attribution = within(screen.getByRole("figure"));
    expect(attribution.getByText("Notice from the requester")).toBeVisible();
    expect(
      attribution.getByText(notice, {
        selector: "blockquote",
        collapseWhitespace: false,
      })
    ).toBeVisible();
    expect(screen.getByText("Notice")).toBeInTheDocument();
    expect(
      screen.getByText(notice, { selector: "dd", collapseWhitespace: false })
    ).toBeInTheDocument();
  });

  it("omits the notice when the submission carries none", () => {
    render(
      <BrowserWalletDetails
        locale="en-US"
        description={{
          kind: "typedData",
          schema: "memesSubmission",
          summary: { artwork: "My Meme", destination: "Main Stage" },
          statement: null,
          details: [],
        }}
      />
    );

    expect(screen.queryByRole("figure")).not.toBeInTheDocument();
    expect(screen.getByText("Everything you sign")).toBeVisible();
  });

  it("keeps the grant statement separate from submission notices", () => {
    render(
      <BrowserWalletDetails
        locale="en-US"
        description={{
          kind: "typedData",
          schema: "signedMessagesGrant",
          summary: {},
          statement: "Enable signed messages on this computer.",
          details: [],
        }}
      />
    );

    expect(screen.queryByRole("figure")).not.toBeInTheDocument();
    expect(
      screen.getByText("Enable signed messages on this computer.")
    ).toBeVisible();
  });
});
