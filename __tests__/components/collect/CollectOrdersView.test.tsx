import CollectOrdersView from "@/components/collect/CollectOrdersView";
import type { CollectOrderView } from "@/components/collect/collect.types";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

const order: CollectOrderView = {
  id: "order-1",
  title: "Age of Memes",
  tokenLabel: "The Memes #545",
  action: "offer",
  statusLabel: "Live",
  amountLabel: "0.0125 WETH",
  detail: "2 copies",
  makerLabel: "0x1111111111111111111111111111111111111111",
  updatedLabel: "Today at 12:00 PM",
  cancellable: true,
};

function props() {
  return {
    orders: [order],
    loading: false,
    authenticated: true,
    onConnect: jest.fn(),
    onRetry: jest.fn(),
    onInspect: jest.fn(),
    onCancel: jest.fn(),
  };
}

it("labels pagination as orders and requests the next page", () => {
  const onLoadMore = jest.fn();
  render(<CollectOrdersView {...props()} hasMore onLoadMore={onLoadMore} />);
  fireEvent.click(screen.getByRole("button", { name: "Load more orders" }));
  expect(onLoadMore).toHaveBeenCalledTimes(1);
});

it("keeps artwork, exact amount and status visible while order wallet details are disclosed", () => {
  const p = props();
  render(<CollectOrdersView {...p} />);
  const row = screen.getByRole("listitem");
  expect(within(row).getByRole("heading", { name: order.title })).toBeVisible();
  expect(within(row).getByText(order.amountLabel)).toBeVisible();
  expect(within(row).getByText("Live")).toBeVisible();
  expect(within(row).getByText(order.detail)).toBeVisible();
  const wallet = within(row).getByText(`Wallet: ${order.makerLabel}`);
  expect(wallet).not.toBeVisible();
  fireEvent.click(within(row).getByText("Order details"));
  expect(wallet).toBeVisible();
  expect(p.onInspect).not.toHaveBeenCalled();
  expect(p.onCancel).not.toHaveBeenCalled();
  fireEvent.click(within(row).getByRole("button", { name: "View order" }));
  expect(p.onInspect).toHaveBeenCalledWith(order.id);
  fireEvent.click(within(row).getByRole("button", { name: "Cancel order" }));
  expect(p.onCancel).toHaveBeenCalledWith(order.id);
});

it("preserves cancellation gating and never exposes private rows to a guest", () => {
  const p = props();
  const { rerender } = render(
    <CollectOrdersView
      {...p}
      orders={[{ ...order, cancelDisabledReason: "Use the signing wallet." }]}
    />
  );
  expect(screen.getByRole("button", { name: "Cancel order" })).toBeDisabled();
  expect(screen.getByText("Use the signing wallet.")).toBeVisible();
  rerender(<CollectOrdersView {...p} authenticated={false} />);
  expect(screen.queryByText(order.title)).not.toBeInTheDocument();
  expect(screen.queryByText(order.amountLabel)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Connect wallet" }));
  expect(p.onConnect).toHaveBeenCalledTimes(1);
  expect(p.onCancel).not.toHaveBeenCalled();
});

it("waits for auth without exposing either login prompts or private order data", () => {
  const p = props();
  const { rerender } = render(
    <CollectOrdersView {...p} resolvingAuth authenticated={false} />
  );
  expect(screen.getByRole("status")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Connect wallet" })
  ).not.toBeInTheDocument();
  expect(screen.queryByText(order.title)).not.toBeInTheDocument();
  rerender(
    <CollectOrdersView {...p} resolvingAuth={false} authenticated={false} />
  );
  expect(
    screen.getByRole("button", { name: "Connect wallet" })
  ).toBeInTheDocument();
  rerender(<CollectOrdersView {...p} resolvingAuth={false} authenticated />);
  expect(screen.getByText(order.title)).toBeInTheDocument();
});

describe("guest wallet chooser focus", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function chooser(own = true) {
    const guest = { ...props(), authenticated: false, restoreGuestFocus: true };
    type Options = Partial<React.ComponentProps<typeof CollectOrdersView>>;
    const page = (options: Options) => (
      <>
        <button type="button">Other action</button>
        <CollectOrdersView {...guest} {...options} />
      </>
    );
    const { rerender } = render(page({}));
    const trigger = screen.getByRole("button", { name: "Connect wallet" });
    trigger.focus();
    if (own) fireEvent.click(trigger);
    rerender(page({ connectOpen: true }));
    trigger.blur();
    return { guest, trigger, update: (opts: Options) => rerender(page(opts)) };
  }

  function frame() {
    act(() => jest.advanceTimersByTime(17));
  }

  it("returns focus after pointer dismissal and allows another request", () => {
    const { guest, trigger, update } = chooser();
    update({ connectOpen: false });
    frame();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    expect(guest.onConnect).toHaveBeenCalledTimes(2);
  });

  it("leaves the already focused trigger alone on Escape", () => {
    const { trigger, update } = chooser();
    trigger.focus();
    const focus = jest.spyOn(trigger, "focus");
    update({ connectOpen: false });
    frame();
    expect(trigger).toHaveFocus();
    expect(focus).not.toHaveBeenCalled();
  });

  it("does not steal focus from another control while closing", () => {
    const { update } = chooser();
    update({ connectOpen: false });
    const other = screen.getByRole("button", { name: "Other action" });
    other.focus();
    frame();
    expect(other).toHaveFocus();
  });

  it("waits for a failed handoff to settle before returning focus", () => {
    const { trigger, update } = chooser();
    update({ connectPending: true });
    frame();
    expect(trigger).not.toHaveFocus();
    update({ connectPending: false });
    frame();
    expect(trigger).toHaveFocus();
  });

  it("leaves signed-in recovery alone after a successful handoff", () => {
    const { update } = chooser();
    update({ resolvingAuth: true });
    frame();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    update({ authenticated: true, restoreGuestFocus: false });
    frame();
    expect(screen.getByRole("listitem")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Connect wallet" })).toBeNull();
  });

  it("does not let a failed open take over a later unrelated request", () => {
    const guest = { ...props(), authenticated: false, restoreGuestFocus: true };
    const { rerender } = render(<CollectOrdersView {...guest} />);
    const trigger = screen.getByRole("button", { name: "Connect wallet" });
    fireEvent.click(trigger);
    rerender(<CollectOrdersView {...guest} connectPending />);
    rerender(<CollectOrdersView {...guest} connectPending={false} />);
    frame();
    expect(trigger).not.toHaveFocus();
    rerender(<CollectOrdersView {...guest} connectOpen />);
    rerender(<CollectOrdersView {...guest} connectOpen={false} />);
    frame();
    expect(trigger).not.toHaveFocus();
  });

  it("ignores the chooser opened by another surface", () => {
    const { trigger, update } = chooser(false);
    update({});
    frame();
    expect(trigger).not.toHaveFocus();
  });

  it("does not focus a guest prompt for a connected or proxy user", () => {
    const { trigger, update } = chooser();
    update({ restoreGuestFocus: false });
    frame();
    expect(trigger).not.toHaveFocus();
  });
});
