/**
 * @jest-environment jsdom
 */

import { render, screen } from "@testing-library/react";

import BotGrantPage, { metadata } from "@/app/tools/bot-grant/page";
import { getVisibleToolsNavGroups } from "@/components/tools/tools.routes";
import { PINNED_BOT_GRANTS } from "@/lib/bot-grants/pinned-grants";

const signerProps = jest.fn();

jest.mock("@/components/tools/bot-grant/BotGrantSigner", () => ({
  __esModule: true,
  default: (props: unknown) => {
    signerProps(props);
    return null;
  },
}));

describe("bot grant page", () => {
  it("is kept out of search", () => {
    expect(metadata.title).toBe("Bot posting key | Tools");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("renders its heading and signs only the pinned grants", () => {
    render(<BotGrantPage />);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Approve a bot's posting key",
      })
    ).toBeInTheDocument();
    // It promises a review, not every signed field.
    expect(
      screen.getByText(
        "For the holders of 6529.io's bot wallets. Connect a bot's wallet, then review what you're asked to sign before you approve it."
      )
    ).toBeInTheDocument();
    expect(signerProps).toHaveBeenCalledWith({ grants: PINNED_BOT_GRANTS });
  });

  it("has no entry in the Tools menu", () => {
    const hrefs = getVisibleToolsNavGroups({
      appWalletsSupported: true,
      hideSubscriptions: false,
    }).flatMap((group) => group.items.map((item) => item.href));
    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs).not.toContain("/tools/bot-grant");
  });
});
