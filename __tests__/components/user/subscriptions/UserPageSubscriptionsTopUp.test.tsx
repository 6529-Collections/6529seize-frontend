import NftPurchasingGate from "@/components/common/NftPurchasingGate";
import { useCookieConsent } from "@/components/cookies/CookieConsentContext";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import {
  displayedSeasonNumberFromIndex,
  displayedYearNumberFromIndex,
  getCardsRemainingUntilEndOf,
} from "@/components/meme-calendar/meme-calendar.helpers";
import { useSubscriptionDisclosure } from "@/components/user/subscriptions/useSubscriptionDisclosure";
import UserPageSubscriptionsTopUp from "@/components/user/subscriptions/UserPageSubscriptionsTopUp";
import {
  MEMES_MINT_PRICE,
  SUBSCRIPTIONS_ADDRESS,
  SUBSCRIPTIONS_CHAIN,
} from "@/constants/constants";
import type { ApiSubscriptionCoverage } from "@/generated/models/ApiSubscriptionCoverage";
import useCapacitor from "@/hooks/useCapacitor";
import { subscriptionCoverageFixture } from "@/tests/support/subscriptionFixtures";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parseEther } from "viem";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";

jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: jest.fn(() => false),
}));

const sendTransaction: {
  data: `0x${string}` | undefined;
  sendTransaction: jest.Mock;
  reset: jest.Mock;
  isPending: boolean;
  error: Error | undefined;
} = {
  data: undefined,
  sendTransaction: jest.fn(),
  reset: jest.fn(),
  isPending: false,
  error: undefined,
};
const waitSendTransaction: {
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
  error: Error | undefined;
} = {
  isLoading: false,
  isSuccess: false,
  isError: false,
  error: undefined,
};

jest.mock("wagmi", () => ({
  useSendTransaction: () => sendTransaction,
  useWaitForTransactionReceipt: jest.fn(() => waitSendTransaction),
}));

jest.mock("@/components/meme-calendar/meme-calendar.helpers", () => ({
  __esModule: true,
  displayedEonNumberFromIndex: jest.fn(() => 1),
  displayedEpochNumberFromIndex: jest.fn(() => 1),
  displayedEraNumberFromIndex: jest.fn(() => 1),
  displayedPeriodNumberFromIndex: jest.fn(() => 1),
  displayedSeasonNumberFromIndex: jest.fn(() => 1),
  displayedYearNumberFromIndex: jest.fn(() => 2024),
  getCardsRemainingUntilEndOf: jest.fn(() => 0),
  getSeasonIndexForDate: jest.fn(() => 0),
  nextMintDateOnOrAfter: jest.fn(() => new Date("2024-01-01T00:00:00Z")),
}));

const wallet = {
  isConnected: true,
  isWalletConnectionPending: false,
  seizeConnectOpen: false,
  seizeConnectFresh: jest.fn<Promise<void>, []>(),
};

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => wallet,
}));

jest.mock("@/components/distribution-plan-tool/common/CircleLoader", () => ({
  __esModule: true,
  default: () => <span data-testid="circle-loader" />,
  CircleLoaderSize: {
    SMALL: "SMALL",
    MEDIUM: "MEDIUM",
    LARGE: "LARGE",
    XLARGE: "XLARGE",
    XXLARGE: "XXLARGE",
  },
}));

jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: jest.fn(() => ({
    showCookieConsent: false,
    country: "US",
    consent: jest.fn(),
    reject: jest.fn(),
  })),
}));

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: jest.fn(() => ({ isIos: false })),
}));

describe("UserPageSubscriptionsTopUp", () => {
  beforeEach(() => {
    sendTransaction.data = undefined;
    sendTransaction.isPending = false;
    sendTransaction.error = undefined;
    waitSendTransaction.isLoading = false;
    waitSendTransaction.isSuccess = false;
    waitSendTransaction.isError = false;
    waitSendTransaction.error = undefined;
    jest.clearAllMocks();
    wallet.isConnected = true;
    wallet.isWalletConnectionPending = false;
    wallet.seizeConnectOpen = false;
    wallet.seizeConnectFresh.mockReset().mockResolvedValue(undefined);
  });

  it.each([
    {
      locale: "en-US",
      toggle: "Show Deep Time Subscriptions",
      suffix: "2 Cards",
      labels: [
        "Remaining SZN 17",
        "Remaining Year 4",
        "Remaining Epoch 1",
        "Remaining Period 1",
        "Remaining Era 1",
        "Remaining Eon 1",
      ],
    },
    {
      locale: "fr-FR",
      toggle: "Afficher les abonnements Deep Time",
      suffix: "2 cartes",
      labels: [
        "Reste de la saison 17",
        "Reste de l’année 4",
        "Reste de l’époque 1",
        "Reste de la période 1",
        "Reste de l’ère 1",
        "Reste de l’éon 1",
      ],
    },
  ] as const)(
    "uses full $locale period names for remaining-card options",
    ({ locale, toggle, suffix, labels }) => {
      jest.mocked(getCardsRemainingUntilEndOf).mockReturnValue(2);
      jest.mocked(displayedSeasonNumberFromIndex).mockReturnValue(17);
      jest.mocked(displayedYearNumberFromIndex).mockReturnValue(4);
      try {
        render(
          <RouteLanguageContext.Provider value={locale}>
            <UserPageSubscriptionsTopUp />
          </RouteLanguageContext.Provider>
        );
        fireEvent.click(screen.getByRole("button", { name: toggle }));
        for (const label of labels) {
          expect(screen.getByText(label)).toBeVisible();
          expect(
            screen.getByRole("radio", { name: `${label} - ${suffix}` })
          ).toHaveAttribute("value", "2");
        }
        expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
      } finally {
        jest.mocked(getCardsRemainingUntilEndOf).mockReturnValue(0);
        jest.mocked(displayedSeasonNumberFromIndex).mockReturnValue(1);
        jest.mocked(displayedYearNumberFromIndex).mockReturnValue(2024);
      }
    }
  );

  it("keeps the original radio choices keyboard-selectable without sending ETH", async () => {
    const user = userEvent.setup();
    render(<UserPageSubscriptionsTopUp />);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Top up" })).toHaveFocus()
    );
    const oneCard = screen.getByRole("radio", { name: "1 Card" });
    await user.click(oneCard);
    expect(oneCard).toBeChecked();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Other" })).toBeChecked();
    expect(oneCard).not.toBeChecked();
    expect(
      screen.getByRole("spinbutton", { name: "Other card count" })
    ).toHaveFocus();
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
  });

  it("sends the selected amount from the top-up dialog", async () => {
    const user = userEvent.setup();
    render(<UserPageSubscriptionsTopUp />);

    const oneCardOption = screen.getByRole("radio", {
      name: "1 Card",
    });
    await user.click(oneCardOption);

    const sendButton = screen.getByRole("button", {
      name: "Top up 0.06529 ETH",
    });
    expect(sendButton).not.toBeDisabled();
    await user.click(sendButton);

    expect(sendTransaction.sendTransaction).toHaveBeenCalledWith({
      chainId: SUBSCRIPTIONS_CHAIN.id,
      to: SUBSCRIPTIONS_ADDRESS,
      value: parseEther(MEMES_MINT_PRICE.toString()),
    });
  });

  it("preserves the draft amount when closing and reopening the dialog", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<UserPageSubscriptionsTopUp expanded />);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Top up" })).toHaveFocus()
    );
    await user.type(
      screen.getByRole("spinbutton", { name: "Other card count" }),
      "2"
    );
    expect(
      screen.getByRole("button", { name: "Top up 0.13058 ETH" })
    ).toBeEnabled();
    rerender(<UserPageSubscriptionsTopUp expanded={false} />);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    rerender(<UserPageSubscriptionsTopUp expanded />);
    expect(screen.getByRole("dialog", { name: "Top up" })).toBeInTheDocument();
    expect(
      screen.getByRole("spinbutton", { name: "Other card count" })
    ).toHaveValue(2);
    expect(screen.getByRole("radio", { name: "Other" })).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Top up 0.13058 ETH" })
    ).toBeEnabled();
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
  });

  it("shows success message when transaction succeeded", async () => {
    sendTransaction.data = "0x123";
    waitSendTransaction.isSuccess = true;

    render(<UserPageSubscriptionsTopUp />);

    await waitFor(() => {
      expect(screen.getByText("Top Up Successful!")).toBeInTheDocument();
    });
    expect(screen.getByRole("dialog", { name: "Top up" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View Tx" })).toHaveAttribute(
      "href",
      expect.stringContaining("/tx/0x123")
    );
  });

  it("shows the shared non-closable wallet confirmation state", () => {
    sendTransaction.isPending = true;

    render(<UserPageSubscriptionsTopUp />);

    expect(screen.getByRole("dialog", { name: "Top up" })).toBeInTheDocument();
    expect(screen.getByText("Confirm in your wallet")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Close modal" })
    ).not.toBeInTheDocument();
  });

  it("normalizes wallet submission failures in the shared error modal", () => {
    sendTransaction.error = new Error(
      "User rejected the request\n\nRequest Arguments:\nfrom: 0xabc"
    );

    render(<UserPageSubscriptionsTopUp />);

    expect(
      screen.getByRole("textbox", { name: "Transaction error details" })
    ).toHaveValue("Error - User rejected the request");
  });

  it("keeps receipt failures visible in a closable error modal", () => {
    sendTransaction.data = "0x123";
    waitSendTransaction.isError = true;
    waitSendTransaction.error = new Error(
      "Transaction receipt failed\n\nRequest Arguments:\nfrom: 0xabc"
    );

    render(<UserPageSubscriptionsTopUp />);

    expect(screen.getByRole("dialog", { name: "Top up" })).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Transaction error details" })
    ).toHaveValue("Error - Transaction receipt failed");
    expect(
      screen.getByRole("button", { name: "Close modal" })
    ).toBeInTheDocument();
  });

  it("uses a useful fallback for an empty receipt error", () => {
    sendTransaction.data = "0x123";
    waitSendTransaction.isError = true;
    waitSendTransaction.error = new Error("");

    render(<UserPageSubscriptionsTopUp />);

    expect(
      screen.getByRole("textbox", { name: "Transaction error details" })
    ).toHaveValue("Transaction failed");
  });

  it("submits custom count when Other option is selected", async () => {
    const user = userEvent.setup();
    render(<UserPageSubscriptionsTopUp />);

    const otherOption = screen.getByRole("spinbutton", {
      name: "Other card count",
    });
    await user.click(otherOption);

    const countInput = screen.getByPlaceholderText("count");
    await user.type(countInput, "2");

    expect(screen.getByRole("status")).toHaveTextContent("0.13058 ETH");
    expect(screen.getByText("0.13058 ETH", { exact: true })).toBeVisible();
    expect(countInput).toHaveAccessibleDescription("0.13058 ETH");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");

    const sendButton = screen.getByRole("button", {
      name: "Top up 0.13058 ETH",
    });
    expect(sendButton).not.toBeDisabled();
    await user.click(sendButton);

    expect(sendTransaction.sendTransaction).toHaveBeenCalledWith({
      chainId: SUBSCRIPTIONS_CHAIN.id,
      to: SUBSCRIPTIONS_ADDRESS,
      value: parseEther((2 * MEMES_MINT_PRICE).toString()),
    });
  });

  it("treats a decimal custom count as whole cards without throwing", async () => {
    const user = userEvent.setup();
    render(<UserPageSubscriptionsTopUp />);

    await user.click(
      screen.getByRole("spinbutton", {
        name: "Other card count",
      })
    );
    await user.type(screen.getByPlaceholderText("count"), "1.8");
    await user.click(
      screen.getByRole("button", {
        name: "Top up 0.06529 ETH",
      })
    );

    expect(sendTransaction.sendTransaction).toHaveBeenCalledWith({
      chainId: SUBSCRIPTIONS_CHAIN.id,
      to: SUBSCRIPTIONS_ADDRESS,
      value: parseEther(MEMES_MINT_PRICE.toString()),
    });
  });

  it.each([new Date("2026-11-19T17:00:00Z"), null])(
    "omits the extra deadline paragraph in Top up (deadline: %s)",
    (deadline) => {
      const coverage = {
        ...subscriptionCoverageFixture(),
        next_unfunded: { token_id: 577, top_up_deadline: deadline },
      } as ApiSubscriptionCoverage;
      render(<UserPageSubscriptionsTopUp coverage={coverage} />);
      expect(screen.queryByText(/Top up by/)).not.toBeInTheDocument();
      expect(
        screen.queryByText("No authoritative top-up deadline is available yet.")
      ).not.toBeInTheDocument();
      expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    }
  );

  it("omits stale projections while retaining a generic choice", async () => {
    const clock = jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse("2026-10-12T14:29:00Z"));
    try {
      const user = userEvent.setup();
      const coverage = subscriptionCoverageFixture();
      const { rerender } = render(
        <UserPageSubscriptionsTopUp coverage={coverage} />
      );
      expect(
        screen.getByRole("radio", { name: /^Minimum for next drop/ })
      ).toBeVisible();
      expect(screen.getByRole("radio", { name: /^Recommended/ })).toBeVisible();
      await user.click(screen.getByRole("radio", { name: "1 Card" }));
      rerender(
        <UserPageSubscriptionsTopUp coverage={coverage} isCoverageStale />
      );
      expect(
        screen.queryByRole("radio", { name: /^Minimum for next drop/ })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("radio", { name: /^Recommended/ })
      ).not.toBeInTheDocument();
      expect(screen.getByRole("radio", { name: "1 Card" })).toBeChecked();
      expect(
        screen.getByRole("button", { name: "Top up 0.06529 ETH" })
      ).toBeEnabled();
      expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    } finally {
      clock.mockRestore();
    }
  });

  it("preserves a valid projected choice on close and rechecks its cutoff on reopen", async () => {
    const deadline = Date.parse("2026-10-12T14:30:00Z");
    const clock = jest.spyOn(Date, "now").mockReturnValue(deadline - 60_000);
    try {
      const user = userEvent.setup();
      const coverage = subscriptionCoverageFixture();
      const { rerender } = render(
        <UserPageSubscriptionsTopUp coverage={coverage} expanded />
      );
      await user.click(
        screen.getByRole("radio", { name: /^Minimum for next drop/ })
      );
      rerender(
        <UserPageSubscriptionsTopUp coverage={coverage} expanded={false} />
      );
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      );
      rerender(<UserPageSubscriptionsTopUp coverage={coverage} expanded />);
      expect(
        screen.getByRole("radio", { name: /^Minimum for next drop/ })
      ).toBeChecked();
      expect(
        screen.getByRole("button", { name: "Top up 0.01587 ETH" })
      ).toBeEnabled();
      rerender(
        <UserPageSubscriptionsTopUp coverage={coverage} expanded={false} />
      );
      clock.mockReturnValue(deadline);
      act(() => globalThis.dispatchEvent(new Event("focus")));
      rerender(<UserPageSubscriptionsTopUp coverage={coverage} expanded />);
      expect(
        screen.queryByRole("radio", { name: /^Minimum for next drop/ })
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Choose a top-up amount" })
      ).toBeDisabled();
      expect(screen.getByRole("radio", { name: "1 Card" })).toBeVisible();
      expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    } finally {
      clock.mockRestore();
    }
  });

  it("requires a new projected choice after stale coverage recovers", async () => {
    const clock = jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse("2026-10-12T14:29:00Z"));
    try {
      const user = userEvent.setup();
      const coverage = subscriptionCoverageFixture();
      const { rerender } = render(
        <UserPageSubscriptionsTopUp coverage={coverage} />
      );
      await user.click(
        screen.getByRole("radio", { name: /^Minimum for next drop/ })
      );
      rerender(
        <UserPageSubscriptionsTopUp coverage={coverage} isCoverageStale />
      );
      const fresh = {
        ...coverage,
        minimum_top_up: { ...coverage.minimum_top_up!, amount_eth: "0.02587" },
      };
      rerender(<UserPageSubscriptionsTopUp coverage={fresh} />);
      expect(
        screen.getByRole("radio", { name: /^Minimum for next drop/ })
      ).not.toBeChecked();
      expect(
        screen.getByRole("button", { name: "Choose a top-up amount" })
      ).toBeDisabled();
      await user.click(
        screen.getByRole("radio", { name: /^Minimum for next drop/ })
      );
      expect(
        screen.getByRole("button", { name: "Top up 0.02587 ETH" })
      ).toBeEnabled();
      expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    } finally {
      clock.mockRestore();
    }
  });

  it("rejects a projection whose cutoff passes before the clock notification", async () => {
    const deadline = Date.parse("2026-10-12T14:30:00Z");
    const clock = jest.spyOn(Date, "now").mockReturnValue(deadline - 1000);
    try {
      const user = userEvent.setup();
      render(
        <UserPageSubscriptionsTopUp coverage={subscriptionCoverageFixture()} />
      );
      await user.click(
        screen.getByRole("radio", { name: /^Minimum for next drop/ })
      );
      const submit = screen.getByRole("button", { name: "Top up 0.01587 ETH" });
      clock.mockReturnValue(deadline);
      fireEvent.click(submit);
      expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
      expect(screen.getByText("Select a top-up option")).toBeVisible();
      await user.click(screen.getByRole("button", { name: /^Close modal$/ }));
      await waitFor(() =>
        expect(screen.getByRole("heading", { name: "Top up" })).toBeVisible()
      );
      expect(
        screen.getByRole("button", { name: "Choose a top-up amount" })
      ).toBeDisabled();
      expect(screen.getByRole("radio", { name: "1 Card" })).toBeVisible();
    } finally {
      clock.mockRestore();
    }
  });

  it("invalidates a selected coverage projection when its cutoff passes", async () => {
    const deadline = Date.parse("2026-10-12T14:30:00Z");
    const clock = jest.spyOn(Date, "now").mockReturnValue(deadline - 1000);
    try {
      const user = userEvent.setup();
      render(
        <UserPageSubscriptionsTopUp coverage={subscriptionCoverageFixture()} />
      );
      await user.click(
        screen.getByRole("radio", { name: /^Minimum for next drop/ })
      );
      expect(
        screen.getByRole("button", { name: "Top up 0.01587 ETH" })
      ).toBeEnabled();
      clock.mockReturnValue(deadline);
      act(() => globalThis.dispatchEvent(new Event("focus")));
      expect(
        screen.queryByRole("radio", { name: /^Minimum for next drop/ })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("radio", { name: /^Recommended/ })
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Choose a top-up amount" })
      ).toBeDisabled();
      expect(screen.getByRole("radio", { name: "1 Card" })).toBeVisible();
      expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    } finally {
      clock.mockRestore();
    }
  });

  it("uses the exact backend recommendation for the primary top-up", async () => {
    const user = userEvent.setup();
    const coverage = {
      recommended_top_up: {
        target_fully_funded_drops: 7,
        additional_mints: 3,
        amount_eth: "0.17087",
        projected_through: {
          token_id: 560,
          mint_at: new Date("2026-10-12T15:40:00Z"),
        },
      },
      minimum_top_up: {
        additional_mints: 1,
        amount_eth: "0.04029",
        resulting_fully_funded_drops: 1,
        projected_through: {
          token_id: 554,
          mint_at: new Date("2026-09-30T15:40:00Z"),
        },
      },
    } as ApiSubscriptionCoverage;

    render(<UserPageSubscriptionsTopUp coverage={coverage} />);

    const recommendation = screen.getByText(
      "Funds 7 intended drops through The Memes #560"
    );
    const minimum = screen.getByText(
      "Funds 1 intended drop through The Memes #554"
    );
    expect(recommendation).toBeVisible();
    expect(minimum).toBeVisible();
    expect(
      screen.getByRole("radio", { name: /^Recommended/ })
    ).toHaveAccessibleDescription(`0.17087 ETH ${recommendation.textContent}`);
    expect(
      screen.getByRole("radio", { name: /^Minimum for next drop/ })
    ).toHaveAccessibleDescription(`0.04029 ETH ${minimum.textContent}`);
    await user.click(
      screen.getByRole("radio", { name: "Recommended - 3 Cards" })
    );
    expect(minimum).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Top up 0.17087 ETH" })
    );

    expect(
      screen.getByText("Funds 7 intended drops through The Memes #560")
    ).toBeInTheDocument();
    expect(sendTransaction.sendTransaction).toHaveBeenCalledWith({
      chainId: SUBSCRIPTIONS_CHAIN.id,
      to: SUBSCRIPTIONS_ADDRESS,
      value: parseEther("0.17087"),
    });
  });

  it("keeps the custom amount through cancellation and connection, then waits for a new tap to send", async () => {
    wallet.isConnected = false;
    const user = userEvent.setup();
    const { rerender } = render(<UserPageSubscriptionsTopUp />);
    const connect = () =>
      screen.getByRole("button", { name: "Connect Wallet" });
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Top up" })).toHaveFocus()
    );
    expect(connect()).toBeEnabled();
    await user.type(screen.getByRole("spinbutton"), "2");
    expect(screen.getByRole("spinbutton")).toHaveValue(2);
    expect(connect()).toHaveAccessibleDescription("Next Top up 0.13058 ETH");
    expect(screen.queryByText("Sending to")).toBeNull();
    await user.click(connect());
    expect(wallet.seizeConnectFresh).toHaveBeenCalledTimes(1);
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("textbox", { name: "Transaction error details" })
    ).toBeNull();

    wallet.seizeConnectOpen = true;
    rerender(<UserPageSubscriptionsTopUp />);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Top up" })).toBeNull()
    );
    wallet.seizeConnectOpen = false;
    rerender(<UserPageSubscriptionsTopUp />);
    expect(screen.getByRole("spinbutton")).toHaveValue(2);
    expect(screen.getByRole("radio", { name: "Other" })).toBeChecked();
    await waitFor(() => expect(connect()).toHaveFocus());
    await user.click(connect());
    wallet.seizeConnectOpen = true;
    rerender(<UserPageSubscriptionsTopUp />);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Top up" })).toBeNull()
    );
    wallet.isConnected = true;
    wallet.seizeConnectOpen = false;
    rerender(<UserPageSubscriptionsTopUp />);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Top up 0.13058 ETH" })
      ).toHaveFocus()
    );
    expect(screen.getByText("Sending to")).toBeVisible();
    expect(screen.getByRole("spinbutton")).toHaveValue(2);
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Top up 0.13058 ETH" })
    );
    expect(sendTransaction.sendTransaction).toHaveBeenCalledTimes(1);
    expect(sendTransaction.sendTransaction).toHaveBeenCalledWith({
      chainId: SUBSCRIPTIONS_CHAIN.id,
      to: SUBSCRIPTIONS_ADDRESS,
      value: parseEther("0.13058"),
    });
  });

  it("keeps focus and clears a previous failure when the wallet connects elsewhere", async () => {
    wallet.isConnected = false;
    wallet.seizeConnectFresh.mockRejectedValueOnce(new Error("unavailable"));
    const user = userEvent.setup();
    const { rerender } = render(<UserPageSubscriptionsTopUp />);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Top up" })).toHaveFocus()
    );
    screen.getByRole("button", { name: "Connect Wallet" }).focus();
    wallet.isConnected = true;
    rerender(<UserPageSubscriptionsTopUp />);
    expect(
      screen.getByText("Choose a top-up amount", { selector: "p" })
    ).toHaveFocus();
    wallet.isConnected = false;
    rerender(<UserPageSubscriptionsTopUp />);
    await user.click(screen.getByRole("radio", { name: "1 Card" }));
    const connect = screen.getByRole("button", { name: "Connect Wallet" });
    await user.click(connect);
    expect(screen.getByRole("alert")).toBeVisible();

    await user.pointer({ target: connect, keys: "[MouseLeft>]" });
    expect(connect).toHaveFocus();
    wallet.isConnected = true;
    rerender(<UserPageSubscriptionsTopUp />);
    const topUp = screen.getByRole("button", { name: "Top up 0.06529 ETH" });
    expect(topUp).toHaveFocus();
    await user.pointer({ target: topUp, keys: "[/MouseLeft]" });
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();

    wallet.isConnected = false;
    rerender(<UserPageSubscriptionsTopUp />);
    expect(
      screen.getByRole("button", { name: "Connect Wallet" })
    ).toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("radio", { name: "1 Card" })).toBeChecked();
  });

  it("ignores a late wallet failure after closing and reopening the form", async () => {
    wallet.isConnected = false;
    let rejectLaunch: (error: Error) => void = () => {};
    wallet.seizeConnectFresh.mockReturnValueOnce(
      new Promise<void>((_, reject) => {
        rejectLaunch = reject;
      })
    );
    const user = userEvent.setup();
    const { rerender } = render(<UserPageSubscriptionsTopUp />);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Top up" })).toHaveFocus()
    );
    const connect = screen.getByRole("button", { name: "Connect Wallet" });
    connect.focus();
    await user.keyboard("{Enter}");
    expect(connect).toHaveAccessibleName("Opening account connection");
    expect(connect).toHaveAttribute("aria-disabled", "true");
    expect(connect).toHaveAttribute("aria-busy", "true");
    expect(connect).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.click(connect);
    expect(wallet.seizeConnectFresh).toHaveBeenCalledTimes(1);
    rerender(<UserPageSubscriptionsTopUp expanded={false} />);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Top up" })).toBeNull()
    );
    rerender(<UserPageSubscriptionsTopUp />);
    await act(async () => rejectLaunch(new Error("unavailable")));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Top up" })).toHaveFocus()
    );
    expect(
      screen.getByRole("button", { name: "Connect Wallet" })
    ).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
  });

  it("keeps the selected card after a disconnect, a pending connection and a failed wallet launch", async () => {
    wallet.seizeConnectFresh.mockRejectedValueOnce(new Error("unavailable"));
    const user = userEvent.setup();
    const { rerender } = render(<UserPageSubscriptionsTopUp />);
    await user.click(screen.getByRole("radio", { name: "1 Card" }));
    wallet.isConnected = false;
    wallet.isWalletConnectionPending = true;
    rerender(<UserPageSubscriptionsTopUp />);
    const opening = screen.getByRole("button", {
      name: "Opening account connection",
    });
    expect(opening).toHaveAttribute("aria-disabled", "true");
    await user.click(opening);
    expect(wallet.seizeConnectFresh).not.toHaveBeenCalled();
    wallet.isWalletConnectionPending = false;
    rerender(<UserPageSubscriptionsTopUp />);
    const connect = screen.getByRole("button", { name: "Connect Wallet" });
    connect.focus();
    await user.keyboard("{Enter}");
    expect(connect).toHaveFocus();
    expect(connect).toHaveAttribute("aria-disabled", "false");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Failed to open wallet connection. Please try again."
    );
    expect(screen.getByRole("radio", { name: "1 Card" })).toBeChecked();
    await user.keyboard("{Enter}");
    expect(wallet.seizeConnectFresh).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
  });

  it.each([
    ["more than the selected cards cost", 1, "1.5"],
    ["less than the selected cards need", 3, "0.01"],
    ["not an ETH amount", 1, "lots"],
  ])(
    "refuses a backend top-up that is %s",
    async (_label, additionalMints, amountEth) => {
      const coverage = {
        recommended_top_up: {
          target_fully_funded_drops: 2,
          additional_mints: additionalMints,
          amount_eth: amountEth,
          projected_through: {
            token_id: 560,
            mint_at: new Date("2026-10-12T15:40:00Z"),
          },
        },
      } as ApiSubscriptionCoverage;
      render(<UserPageSubscriptionsTopUp coverage={coverage} />);
      const user = userEvent.setup();
      await user.click(screen.getByRole("radio", { name: /^Recommended/ }));
      await user.click(screen.getByRole("button", { name: /^Top up / }));

      expect(
        screen.getByRole("textbox", { name: "Transaction error details" })
      ).toHaveValue(
        "This top-up amount does not match the selected number of cards, so nothing was sent. Refresh the page and try again."
      );
      expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["1 Card", /^Top up 0.06529 ETH$/],
    ["Recommended", /^Top up /],
  ])(
    "refuses to send %s when the server card price differs from the shown price",
    async (option, buttonName) => {
      const coverage = {
        mint_price_eth: "0.07",
        recommended_top_up: {
          target_fully_funded_drops: 1,
          additional_mints: 1,
          amount_eth: "0.06529",
          projected_through: {
            token_id: 560,
            mint_at: new Date("2026-10-12T15:40:00Z"),
          },
        },
      } as ApiSubscriptionCoverage;
      render(<UserPageSubscriptionsTopUp coverage={coverage} />);
      const user = userEvent.setup();
      await user.click(
        screen.getByRole("radio", { name: new RegExp(`^${option}`) })
      );
      await user.click(screen.getByRole("button", { name: buttonName }));

      expect(
        screen.getByRole("textbox", { name: "Transaction error details" })
      ).toHaveValue(
        "The server lists a card price of 0.07 ETH but this page uses 0.06529 ETH, so nothing was sent. Refresh the page and try again."
      );
      expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    }
  );

  it("sends when the server card price matches the shown price", async () => {
    const coverage = {
      mint_price_eth: "0.06529",
    } as ApiSubscriptionCoverage;
    render(<UserPageSubscriptionsTopUp coverage={coverage} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: "1 Card" }));
    await user.click(
      screen.getByRole("button", { name: "Top up 0.06529 ETH" })
    );

    expect(sendTransaction.sendTransaction).toHaveBeenCalledWith({
      chainId: SUBSCRIPTIONS_CHAIN.id,
      to: SUBSCRIPTIONS_ADDRESS,
      value: parseEther("0.06529"),
    });
  });

  it("sends a backend top-up that needs exactly the selected cards", async () => {
    const coverage = {
      recommended_top_up: {
        target_fully_funded_drops: 2,
        additional_mints: 2,
        amount_eth: "0.13058",
        projected_through: {
          token_id: 560,
          mint_at: new Date("2026-10-12T15:40:00Z"),
        },
      },
    } as ApiSubscriptionCoverage;
    render(<UserPageSubscriptionsTopUp coverage={coverage} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: /^Recommended/ }));
    await user.click(
      screen.getByRole("button", { name: "Top up 0.13058 ETH" })
    );

    expect(sendTransaction.sendTransaction).toHaveBeenCalledWith({
      chainId: SUBSCRIPTIONS_CHAIN.id,
      to: SUBSCRIPTIONS_ADDRESS,
      value: parseEther("0.13058"),
    });
  });

  it("sends the exact minimum for partial funding, and omits a duplicate option", async () => {
    const point = { token_id: 571, mint_at: new Date("2026-11-06T15:40:00Z") };
    const coverage = {
      minimum_top_up: {
        additional_mints: 1,
        amount_eth: "0.01587",
        resulting_fully_funded_drops: 1,
        projected_through: point,
      },
    } as ApiSubscriptionCoverage;
    const { rerender } = render(
      <UserPageSubscriptionsTopUp coverage={coverage} />
    );
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("radio", { name: /^Minimum for next drop/ })
    );
    expect(
      screen.getByText("Funds 1 intended drop through The Memes #571")
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Top up 0.01587 ETH" })
    );
    expect(sendTransaction.sendTransaction).toHaveBeenCalledWith({
      chainId: SUBSCRIPTIONS_CHAIN.id,
      to: SUBSCRIPTIONS_ADDRESS,
      value: parseEther("0.01587"),
    });
    rerender(
      <UserPageSubscriptionsTopUp
        coverage={{
          ...coverage,
          recommended_top_up: {
            amount_eth: "0.01587",
            additional_mints: 1,
            target_fully_funded_drops: 1,
            projected_through: point,
          },
        }}
      />
    );
    expect(
      screen.queryByRole("radio", { name: /^Minimum for next drop/ })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Recommended/ })).toBeVisible();
  });

  it("refreshes coverage after the submitted transaction is confirmed", async () => {
    const onTransactionConfirmed = jest.fn();
    sendTransaction.data = "0x123";
    waitSendTransaction.isSuccess = true;

    render(
      <UserPageSubscriptionsTopUp
        onTransactionConfirmed={onTransactionConfirmed}
      />
    );

    await waitFor(() => {
      expect(onTransactionConfirmed).toHaveBeenCalledTimes(1);
    });
  });

  it("hands focus to transaction status and returns to the picker after success", async () => {
    const user = userEvent.setup();
    const onTransactionConfirmed = jest.fn();
    const view = () => (
      <UserPageSubscriptionsTopUp
        onCancel={jest.fn()}
        onTransactionConfirmed={onTransactionConfirmed}
      />
    );
    const { rerender } = render(view());
    await user.click(screen.getByRole("radio", { name: "1 Card" }));
    await user.click(
      screen.getByRole("button", { name: "Top up 0.06529 ETH" })
    );
    sendTransaction.isPending = true;
    rerender(view());
    await waitFor(() =>
      expect(screen.queryByRole("radio")).not.toBeInTheDocument()
    );
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByText("Confirm in your wallet")).toBeVisible();
    expect(screen.getByRole("dialog")).toContainElement(
      document.activeElement as HTMLElement
    );

    sendTransaction.isPending = false;
    sendTransaction.data = "0x123";
    waitSendTransaction.isSuccess = true;
    rerender(view());
    expect(screen.getByText("Top Up Successful!")).toBeVisible();
    sendTransaction.reset.mockClear();
    await user.click(screen.getByRole("button", { name: "Close modal" }));
    expect(sendTransaction.reset).toHaveBeenCalledTimes(1);
    sendTransaction.data = undefined;
    waitSendTransaction.isSuccess = false;
    rerender(view());
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Top up" })).toHaveFocus()
    );
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Choose a top-up amount" })
    ).toBeDisabled();
    expect(sendTransaction.sendTransaction).toHaveBeenCalledTimes(1);
    expect(onTransactionConfirmed).toHaveBeenCalledTimes(1);
  });
});

describe("UserPageSubscriptionsTopUp hash anchor", () => {
  const TOP_UP_ID = "profile-subscriptions-top-up";
  let scrollIntoView: jest.SpyInstance;

  function setHash(hash: string): void {
    globalThis.history.replaceState(null, "", `/handle/subscriptions${hash}`);
  }

  function setEnvironment({
    isIos,
    country,
    isCountryPending = false,
  }: Readonly<{
    isIos: boolean;
    country: string;
    isCountryPending?: boolean;
  }>): void {
    jest
      .mocked(useCapacitor)
      .mockReturnValue({ isIos } as ReturnType<typeof useCapacitor>);
    jest.mocked(useCookieConsent).mockReturnValue({
      country,
      isCountryPending,
    } as ReturnType<typeof useCookieConsent>);
  }

  function TopUpHarness() {
    const topUp = useSubscriptionDisclosure(TOP_UP_ID);
    return (
      <>
        <button type="button" onClick={() => topUp.setExpanded(true)}>
          Top up
        </button>
        <a href={`#${TOP_UP_ID}`}>Open top-up link</a>
        <UserPageSubscriptionsTopUp
          expanded={topUp.expanded}
          onCancel={() => topUp.setExpanded(false)}
        />
      </>
    );
  }

  function renderGated() {
    return (
      <NftPurchasingGate>
        <TopUpHarness />
      </NftPurchasingGate>
    );
  }

  async function settleFrames(): Promise<void> {
    await act(async () => {
      await new Promise<void>((resolve) => {
        globalThis.requestAnimationFrame(() => {
          globalThis.requestAnimationFrame(() => resolve());
        });
      });
    });
  }

  beforeEach(() => {
    sendTransaction.data = undefined;
    sendTransaction.isPending = false;
    sendTransaction.error = undefined;
    waitSendTransaction.isLoading = false;
    waitSendTransaction.isSuccess = false;
    waitSendTransaction.isError = false;
    waitSendTransaction.error = undefined;
    jest.clearAllMocks();
    scrollIntoView = jest
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(() => undefined);
    setEnvironment({ isIos: false, country: "US" });
    setHash("");
  });

  afterEach(() => {
    scrollIntoView.mockRestore();
    setHash("");
  });

  it("opens the notification hash as a focused dialog without scrolling the page", async () => {
    setHash(`#${TOP_UP_ID}`);
    render(renderGated());
    const dialog = await screen.findByRole("dialog", { name: "Top up" });
    expect(dialog).toHaveAttribute("id", TOP_UP_ID);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Top up" })).toHaveFocus()
    );
    await settleFrames();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it.each(["", "#profile-subscriptions-history"])(
    "keeps the dialog closed and focus unchanged for an unrelated hash %s",
    async (hash) => {
      setHash(hash);
      render(renderGated());
      await settleFrames();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(document.body).toHaveFocus();
    }
  );

  it("retains the custom amount and restores the opener after Close and Escape", async () => {
    render(renderGated());
    const user = userEvent.setup();
    const opener = screen.getByRole("button", { name: "Top up" });
    await user.click(opener);
    await user.type(
      screen.getByRole("spinbutton", { name: "Other card count" }),
      "2"
    );
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(opener).toHaveFocus();
    await user.click(opener);
    expect(
      screen.getByRole("spinbutton", { name: "Other card count" })
    ).toHaveValue(2);
    expect(
      screen.getByRole("button", { name: "Top up 0.13058 ETH" })
    ).toBeEnabled();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(opener).toHaveFocus();
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
  });

  it("opens repeated same-page hash links without scrolling or sending ETH", async () => {
    render(renderGated());
    const user = userEvent.setup();
    const link = screen.getByRole("link", { name: "Open top-up link" });
    for (let attempt = 0; attempt < 2; attempt++) {
      await user.click(link);
      expect(
        await screen.findByRole("dialog", { name: "Top up" })
      ).toBeVisible();
      expect(window.location.hash).toBe(`#${TOP_UP_ID}`);
      await user.click(screen.getByRole("button", { name: "Close" }));
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      );
      expect(link).toHaveFocus();
    }
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
  });

  it("never scrolls to or reveals the section on restricted iOS", async () => {
    setEnvironment({ isIos: true, country: "FR" });
    setHash(`#${TOP_UP_ID}`);
    render(<UserPageSubscriptionsTopUp />);
    await settleFrames();

    expect(document.getElementById(TOP_UP_ID)).toBeNull();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
  });

  it("keeps the gated page unmounted and unscrolled before a non-US lookup settles", async () => {
    setEnvironment({ isIos: true, country: "", isCountryPending: true });
    setHash(`#${TOP_UP_ID}`);
    const { rerender } = render(renderGated());
    await settleFrames();

    expect(document.getElementById(TOP_UP_ID)).toBeNull();
    expect(scrollIntoView).not.toHaveBeenCalled();

    setEnvironment({ isIos: true, country: "FR" });
    rerender(renderGated());
    await settleFrames();

    expect(document.getElementById(TOP_UP_ID)).toBeNull();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
  });

  it("keeps the dialog closed when the country check resolves to US on iOS", async () => {
    setEnvironment({ isIos: true, country: "", isCountryPending: true });
    setHash(`#${TOP_UP_ID}`);
    const { rerender } = render(renderGated());
    await settleFrames();
    expect(scrollIntoView).not.toHaveBeenCalled();

    setEnvironment({ isIos: true, country: "US" });
    rerender(renderGated());

    await settleFrames();
    expect(screen.queryByRole("dialog", { name: "Top up" })).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Top-up on 6529.io" })
    ).toBeNull();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it.each(["US", "FR", ""])(
    "omits the recommendation and payment controls on iOS (country: %s)",
    async (country) => {
      setEnvironment({ isIos: true, country });
      const coverage = {
        recommended_top_up: {
          amount_eth: "0.78348",
          additional_mints: 12,
          target_fully_funded_drops: 7,
          projected_through: {
            token_id: 577,
            mint_at: new Date("2026-11-20T17:00:00Z"),
          },
        },
      } as ApiSubscriptionCoverage;
      render(
        <NftPurchasingGate>
          <UserPageSubscriptionsTopUp expanded coverage={coverage} />
        </NftPurchasingGate>
      );
      expect(screen.queryByText(/Recommended:/)).not.toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.queryByRole("radio")).not.toBeInTheDocument();
      expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
    }
  );

  it("opens the dialog for a late-mounting section on Android and web", async () => {
    setHash(`#${TOP_UP_ID}`);
    const { rerender } = render(<p>Loading profile</p>);
    await settleFrames();
    expect(scrollIntoView).not.toHaveBeenCalled();

    rerender(renderGated());

    expect(await screen.findByRole("dialog", { name: "Top up" })).toBeVisible();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("offers the website instead of sending with 6529 Desktop browser forwarding", async () => {
    jest.mocked(useIsDesktopBrowserWallet).mockReturnValue(true);
    const user = userEvent.setup();
    render(<UserPageSubscriptionsTopUp />);
    await user.click(screen.getByRole("radio", { name: "1 Card" }));
    expect(
      screen.queryByRole("button", { name: "Top up 0.06529 ETH" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Continue in your browser" })
    ).toBeInTheDocument();
    expect(sendTransaction.sendTransaction).not.toHaveBeenCalled();
  });
});
