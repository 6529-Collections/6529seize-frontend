import CollectDeliveryControl from "@/components/collect/CollectDeliveryControl";
import CollectTradeForm from "@/components/collect/CollectTradeForm";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useIdentity } from "@/hooks/useIdentity";
import useCollectPageMobileLayout from "@/components/collect/useCollectPageMobileLayout";
import { commonApiFetch } from "@/services/api/common-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { getAddress } from "viem";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/useIdentity", () => ({ useIdentity: jest.fn() }));
jest.mock("@/components/collect/useCollectPageMobileLayout", () => jest.fn());
jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));
jest.mock("@/helpers/server.helpers", () => ({ getUserProfile: jest.fn() }));
jest.mock("@/components/nft-transfer/TransferModalPfp", () => () => null);

const payer = "0x2222222222222222222222222222222222222222";
const custody = "0xde709f2102306220921060314715629080e2fb77";
const profile = {
  id: "profile",
  primary_wallet: payer,
  handle: "collector",
  level: 12,
  tdh: 1500,
  wallets: [
    { wallet: payer, display: "collector.eth", tdh: 1000 },
    { wallet: custody, display: "custody.collector.eth", tdh: 500 },
  ],
} as ApiIdentity;
function setup(disabled = false, mobileSheet = false) {
  const props: ComponentProps<typeof CollectDeliveryControl> = {
    profile,
    payingWallet: payer,
    value: payer,
    onChange: jest.fn(),
    errorId: "delivery-error",
    disabled,
    mobileSheet,
  };
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <CollectDeliveryControl {...props} />
    </QueryClientProvider>
  );
  return props;
}
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useCollectPageMobileLayout).mockReturnValue(false);
  jest.mocked(useIdentity).mockReturnValue({ profile: null, isLoading: false });
  jest.mocked(commonApiFetch).mockResolvedValue([]);
});

it("uses a mobile sheet for the same wallet selection and returns focus after Done", async () => {
  jest.mocked(useCollectPageMobileLayout).mockReturnValue(true);
  const user = userEvent.setup();
  const props = setup(false, true);
  const change = screen.getByRole("button", { name: "Change" });
  expect(change).toHaveAttribute("aria-haspopup", "dialog");
  await user.click(change);
  const dialog = await screen.findByRole("dialog", { name: "Deliver to" });
  expect(dialog).toHaveAttribute("id", change.getAttribute("aria-controls"));
  await user.click(
    within(dialog).getByRole("button", { name: /^custody.collector.eth / })
  );
  expect(props.onChange).toHaveBeenCalledWith(getAddress(custody));
  await user.click(within(dialog).getByRole("button", { name: "Done" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(change).toHaveFocus();
});

it("dismisses the mobile picker with Escape without changing the destination", async () => {
  jest.mocked(useCollectPageMobileLayout).mockReturnValue(true);
  const user = userEvent.setup();
  const props = setup(false, true);
  const change = screen.getByRole("button", { name: "Change" });
  await user.click(change);
  const dialog = await screen.findByRole("dialog", { name: "Deliver to" });
  await user.keyboard("{Escape}");
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(change).toHaveFocus();
  expect(props.onChange).not.toHaveBeenCalled();
});

it("uses the same compact profile and wallet context before review and restores Change focus", async () => {
  const user = userEvent.setup();
  const props = setup();
  await user.click(screen.getByRole("button", { name: "Change" }));
  expect(screen.getByText("Profile level 12")).toBeVisible();
  expect(screen.getByText("Profile TDH: 1,500")).toBeVisible();
  const destination = screen.getByRole("button", {
    name: /^custody.collector.eth /,
  });
  expect(destination).toHaveAccessibleDescription("Wallet TDH: 500");
  await user.click(destination);
  expect(props.onChange).toHaveBeenCalledWith(getAddress(custody));
  expect(commonApiFetch).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Done" }));
  expect(screen.getByRole("button", { name: "Change" })).toHaveFocus();
  expect(screen.queryByText("Profile level 12")).not.toBeInTheDocument();
});

it("does not mount or change a destination while the form is disabled", async () => {
  const user = userEvent.setup();
  const props = setup(true);
  await user.click(screen.getByRole("button", { name: "Change" }));
  expect(screen.queryByText("Profile level 12")).not.toBeInTheDocument();
  expect(props.onChange).not.toHaveBeenCalled();
});

it("gives the single purchase entry form the same profile and wallet context without preparing on selection", async () => {
  const user = userEvent.setup();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const onChange = jest.fn();
  const onPrepare = jest.fn();
  render(
    <QueryClientProvider client={client}>
      <CollectTradeForm
        action="buy"
        draft={{
          recipient: payer,
          quantity: "2",
          unitPriceEth: "",
          expiryHours: "168",
        }}
        maxQuantity="5"
        makerLabel={payer}
        currencyLabel="ETH"
        recipientProfile={profile}
        loading={false}
        onChange={onChange}
        onPrepare={onPrepare}
      />
    </QueryClientProvider>
  );
  expect(screen.getByText("Profile level 12")).toBeVisible();
  expect(screen.getByText("Profile TDH: 1,500")).toBeVisible();
  const destination = screen.getByRole("button", {
    name: /^custody.collector.eth /,
  });
  expect(destination).toHaveAccessibleDescription("Wallet TDH: 500");
  await user.click(destination);
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({
      recipient: getAddress(custody),
      quantity: "2",
      acknowledgeExternalRecipient: false,
    })
  );
  expect(onPrepare).not.toHaveBeenCalled();
  expect(commonApiFetch).not.toHaveBeenCalled();
  expect(screen.getByText(`Paying wallet: ${payer}`)).toBeVisible();
});
