import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import MarketplaceUnavailableCard from "@/components/waves/marketplace/MarketplaceUnavailableCard";

const href =
  "https://www.foundation.app/mint/eth/0x330e35276fc1f8cd4f6e4039dd0e3ebe7389d86f/1?source=wave#original";

it("shows an identifiable Foundation token with one quiet unavailable label", () => {
  render(<MarketplaceUnavailableCard href={href} />);
  expect(screen.getByText("Foundation · Token #1")).toBeVisible();
  expect(screen.getByText("Ethereum · 0x330e…d86f")).toBeVisible();
  expect(screen.getAllByText("Preview unavailable")).toHaveLength(1);
  expect(
    screen.queryByTestId("marketplace-preview-unavailable-media")
  ).toBeNull();
  expect(screen.getByRole("link", { name: /Open Foundation/ })).toHaveAttribute(
    "href",
    href
  );
});

it("prefers a known artwork title over the URL-derived identity", () => {
  render(
    <MarketplaceUnavailableCard href={href} title="Known artwork title" />
  );
  expect(screen.getByText("Known artwork title")).toBeVisible();
  expect(screen.queryByText("Foundation · Token #1")).toBeNull();
});

it("copies the complete original URL without opening the link or bubbling to the drop", async () => {
  const copy = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: copy },
  });
  const parent = jest.fn();
  render(
    <div onClick={parent}>
      <MarketplaceUnavailableCard href={href} compact />
    </div>
  );
  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Link copied")
  );
  expect(screen.getByRole("button", { name: "Copy link" })).toBeVisible();
  expect(screen.getByTestId("marketplace-copy-confirmation")).toBeVisible();
  expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  expect(copy).toHaveBeenCalledWith(href);
  expect(parent).not.toHaveBeenCalled();
});

it("keeps copy confirmation available past one second and clears its timer on unmount", async () => {
  jest.useFakeTimers();
  const copy = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: copy },
  });
  try {
    const { unmount } = render(<MarketplaceUnavailableCard href={href} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    });
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByRole("status")).toHaveTextContent("Link copied");
    expect(screen.getByTestId("marketplace-copy-confirmation")).toBeVisible();
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});

it("keeps the normal copy state when clipboard access fails", async () => {
  const copy = jest.fn().mockRejectedValue(new Error("permission denied"));
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: copy },
  });
  render(<MarketplaceUnavailableCard href={href} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
  });
  expect(copy).toHaveBeenCalledWith(href);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  expect(screen.queryByTestId("marketplace-copy-confirmation")).toBeNull();
});

it("does not expose active content as an openable fallback", () => {
  render(<MarketplaceUnavailableCard href="javascript:alert(1)" />);
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByText("NFT link")).toBeVisible();
});
