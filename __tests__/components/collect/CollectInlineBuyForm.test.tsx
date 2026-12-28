import { CollectDetailLayout } from "@/components/collect/CollectDetailActionRow";
import { marketAmount } from "@/components/collect/market.adapters";
import {
  MARKET_WETH,
  MARKET_ZERO,
} from "@/components/collect/market-validation";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import CollectInlineBuyForm from "@/components/collect/CollectInlineBuyForm";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));
jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => ({ spaces: { mobileNavSpace: 96 } }),
}));
jest.mock("@/components/collect/CollectRecipientPicker", () => ({
  __esModule: true,
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (value: string) => void;
  }) => (
    <label>
      Delivery address
      <input value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  ),
}));
const payer = "0x1111111111111111111111111111111111111111";
const fren = "0x2222222222222222222222222222222222222222";
function props(): ComponentProps<typeof CollectInlineBuyForm> {
  return {
    action: "buy",
    draft: {
      quantity: "1",
      recipient: payer,
      unitPriceEth: "",
      expiryHours: "168",
    },
    maxQuantity: "1",
    makerLabel: payer,
    currencyLabel: "ETH",
    recipientProfile: {
      id: "profile",
      primary_wallet: payer,
      wallets: [{ wallet: payer, display: "collector.eth", tdh: 1 }],
    } as ApiIdentity,
    amountWei: "100000000000000000",
    loading: false,
    onChange: jest.fn(),
    onPrepare: jest.fn(),
  };
}
it.each([false, true])(
  "uses the French price in the buy button without changing the draft (card layout %s)",
  (detail) => {
    const p = props();
    jest.mocked(useBrowserLocale).mockReturnValue("fr-FR");
    try {
      render(
        <CollectDetailLayout.Provider
          value={
            detail
              ? { offerAction: null, marketLink: null, stickyActions: false }
              : null
          }
        >
          <CollectInlineBuyForm {...p} amountWei="70000000000000000" />
        </CollectDetailLayout.Provider>
      );
      fireEvent.click(screen.getByRole("button", { name: "Acheter 0,07 ETH" }));
      expect(p.onPrepare).toHaveBeenCalledWith(p.draft);
      expect(p.onChange).not.toHaveBeenCalled();
    } finally {
      jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    }
  }
);

it("keeps all 18 decimal places and the listing currency", () => {
  expect(marketAmount("1234000000000000000001", MARKET_WETH, "fr-FR")).toBe(
    "1\u202f234,000000000000000001 WETH"
  );
  expect(marketAmount("1", MARKET_ZERO, "en-US")).toBe(
    "0.000000000000000001 ETH"
  );
});

it.each(MESSAGE_LOCALES)("formats the displayed price in %s", (locale) => {
  expect(marketAmount("70000000000000000", MARKET_ZERO, locale)).toBe(
    `${new Intl.NumberFormat(locale).format(0.07)} ETH`
  );
});

it("shows the bound price and delivery while keeping a single-copy form compact", () => {
  const p = props();
  render(<CollectInlineBuyForm {...p} />);
  expect(screen.getByText("collector.eth")).toHaveAttribute("title", payer);
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  const buy = screen.getByRole("button", { name: /Collect 0\.1 ETH/ });
  expect(buy.compareDocumentPosition(screen.getByText("collector.eth"))).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING
  );
  fireEvent.click(buy);
  expect(p.onPrepare).toHaveBeenCalledWith(p.draft);
});
it("opens the shared recipient control only on Change and clears old external consent", () => {
  const p = props();
  render(
    <CollectInlineBuyForm
      {...p}
      draft={{ ...p.draft, acknowledgeExternalRecipient: true }}
    />
  );
  expect(screen.queryByLabelText("Delivery address")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Change" }));
  fireEvent.change(screen.getByLabelText("Delivery address"), {
    target: { value: fren },
  });
  expect(p.onChange).toHaveBeenCalledWith(
    expect.objectContaining({
      recipient: fren,
      acknowledgeExternalRecipient: false,
    })
  );
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(screen.queryByLabelText("Delivery address")).not.toBeInTheDocument();
});
it("requires explicit acknowledgement for a fren's exact address", () => {
  const p = props();
  const draft = { ...p.draft, recipient: fren };
  const { rerender } = render(<CollectInlineBuyForm {...p} draft={draft} />);
  expect(
    screen.getByRole("button", { name: /Collect 0\.1 ETH/ })
  ).toBeDisabled();
  expect(screen.getByText(fren)).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(p.onChange).toHaveBeenCalledWith(
    expect.objectContaining({ acknowledgeExternalRecipient: true })
  );
  rerender(
    <CollectInlineBuyForm
      {...p}
      draft={{ ...draft, acknowledgeExternalRecipient: true }}
    />
  );
  fireEvent.click(screen.getByRole("button", { name: /Collect 0\.1 ETH/ }));
  expect(p.onPrepare).toHaveBeenCalledWith(
    expect.objectContaining({
      recipient: fren,
      acknowledgeExternalRecipient: true,
    })
  );
});
it("does not prepare an absent price or a disabled trading capability", () => {
  const p = props();
  const { rerender } = render(<CollectInlineBuyForm {...p} amountWei={null} />);
  expect(screen.getByRole("button", { name: /^Collect$/ })).toBeDisabled();
  rerender(
    <CollectInlineBuyForm {...p} disabledReason="Trading unavailable" />
  );
  fireEvent.click(screen.getByRole("button", { name: /Collect 0\.1 ETH/ }));
  expect(p.onPrepare).not.toHaveBeenCalled();
});
it("keeps quantity editable for editions and rejects an excess quantity", () => {
  const p = props();
  render(
    <CollectInlineBuyForm
      {...p}
      maxQuantity="2"
      draft={{ ...p.draft, quantity: "3" }}
    />
  );
  expect(screen.getByRole("textbox", { name: "Quantity" })).toHaveValue("3");
  fireEvent.click(screen.getByRole("button", { name: /Collect 0\.1 ETH/ }));
  expect(screen.getByRole("alert")).toBeVisible();
  expect(p.onPrepare).not.toHaveBeenCalled();
});

it("hides delivery while connection is required without changing the saved draft", () => {
  const p = props();
  const { rerender } = render(
    <CollectInlineBuyForm
      {...p}
      showDelivery={false}
      disabledReason="Connect a wallet in this profile to prepare this action."
    />
  );
  expect(screen.queryByText("Deliver to")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Change" })
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Collect 0\.1 ETH/ }));
  expect(p.onPrepare).not.toHaveBeenCalled();
  expect(p.onChange).not.toHaveBeenCalled();

  rerender(<CollectInlineBuyForm {...p} showDelivery />);
  expect(screen.getByText("collector.eth")).toHaveAttribute("title", payer);
  expect(screen.getByRole("button", { name: "Change" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Collect 0\.1 ETH/ }));
  expect(p.onPrepare).toHaveBeenCalledWith(p.draft);
});
