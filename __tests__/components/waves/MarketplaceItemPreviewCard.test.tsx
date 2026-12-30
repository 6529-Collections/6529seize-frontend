import { Capacitor } from "@capacitor/core";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { LinkPreviewProvider } from "@/components/waves/LinkPreviewContext";
import MarketplaceItemPreviewCard from "@/components/waves/MarketplaceItemPreviewCard";

const mockClipboardWriteText = jest.fn<Promise<void>, [string]>();

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: any) => <img {...props} />,
}));

jest.mock("@/components/drops/view/item/content/media/MediaDisplay", () => ({
  __esModule: true,
  default: (props: any) => (
    <div
      data-testid="media-display"
      data-mime={props.media_mime_type}
      data-url={props.media_url}
      data-disable={String(props.disableMediaInteraction)}
    />
  ),
}));

function getAnchorLink(name: string): HTMLAnchorElement {
  const link = screen
    .getAllByRole("link", { name })
    .find((element) => element instanceof HTMLAnchorElement);
  expect(link).toBeDefined();
  return link as HTMLAnchorElement;
}

describe("MarketplaceItemPreviewCard", () => {
  beforeEach(() => {
    mockClipboardWriteText.mockReset();
    mockClipboardWriteText.mockResolvedValue(undefined);
    jest.spyOn(globalThis, "open").mockImplementation(() => null);

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: mockClipboardWriteText,
      },
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    { compact: true, mediaUrl: "onchain:text/html", mime: "text/html" },
    { compact: false, mediaUrl: "onchain:text/html", mime: "image/*" },
    {
      compact: true,
      mediaUrl: "web3://0x" + "1".repeat(40) + "/video/7",
      mime: "video/mp4",
    },
  ])(
    "rejects $mediaUrl as $mime outside marketplace links (compact $compact)",
    ({ compact, mediaUrl, mime }) => {
      const href =
        "https://opensea.io/item/ethereum/0x" + "1".repeat(40) + "/7";
      render(
        <LinkPreviewProvider variant="home">
          <MarketplaceItemPreviewCard
            href={href}
            compact={compact}
            mediaUrl={mediaUrl}
            mediaMimeType={mime}
            title="Artwork"
          />
        </LinkPreviewProvider>
      );
      const button = screen.getByRole("button", { name: "Open preview image" });
      expect(button.closest('a,[role="link"]')).toBeNull();
      fireEvent.click(button);
      expect(screen.getByText("Preview unavailable")).toBeVisible();
      expect(
        screen.getByTestId("manifold-item-media").querySelector("iframe")
      ).toBeNull();
      expect(globalThis.open).not.toHaveBeenCalled();
    }
  );

  it("renders full-mode footer layout with title, price, and actions", () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";

    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href={href}
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          title="  Wave Artifact  "
          price=" 1.25 "
          priceCurrency=" ETH "
        />
      </LinkPreviewProvider>
    );

    const media = screen.getByTestId("manifold-item-media");
    const mediaDisplay = screen.getByTestId("media-display");
    const mediaLink = screen.getByTestId("marketplace-item-media-link");
    const ctaLink = screen.getByTestId("marketplace-item-cta-link");

    expect(mediaLink).not.toHaveAttribute("href");
    expect(screen.getByTestId("manifold-item-card")).toHaveAttribute(
      "role",
      "link"
    );
    expect(ctaLink).toHaveAttribute("href", href);
    expect(ctaLink).toHaveAttribute("target", "_blank");
    expect(ctaLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(mediaDisplay).toHaveAttribute(
      "data-url",
      "https://arweave.net/test-image"
    );
    expect(mediaDisplay).toHaveAttribute("data-mime", "image/*");
    expect(mediaDisplay).toHaveAttribute("data-disable", "true");
    expect(media).toContainElement(mediaDisplay);
    expect(media).toHaveClass("tw-h-64");
    expect(media).toHaveClass("tw-p-4");
    expect(screen.getByTestId("marketplace-item-footer")).toBeInTheDocument();
    expect(screen.getByTestId("marketplace-item-title")).toHaveTextContent(
      "Wave Artifact"
    );
    expect(screen.getByText("1.25")).toBeInTheDocument();
    expect(
      screen.getByTestId("marketplace-item-price-currency")
    ).toHaveTextContent("ETH");
    expect(
      screen.getByTestId("marketplace-item-copy-button")
    ).toBeInTheDocument();
    expect(ctaLink).toHaveAttribute(
      "aria-label",
      "Open on Manifold - 1.25 ETH"
    );
    expect(screen.queryByTestId("marketplace-item-cta-open-icon")).toBeNull();
    expect(ctaLink.className).toContain("tw-bg-[#E5E5E5]");
    expect(ctaLink.className).toContain("tw-text-[#0A0A0A]");
    expect(ctaLink.className).toContain("tw-border-white");
    expect(ctaLink).not.toHaveClass("tw-size-8");
    expect(ctaLink).not.toHaveClass("tw-absolute");
    expect(screen.getByAltText("Manifold logo")).toBeInTheDocument();
    expect(screen.queryByTestId("marketplace-item-title-row")).toBeNull();
  });

  it("opens the marketplace when clicking the card body", () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";

    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href={href}
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          title="Wave Artifact"
        />
      </LinkPreviewProvider>
    );

    fireEvent.click(screen.getByTestId("manifold-item-card"));

    expect(globalThis.open).toHaveBeenCalledWith(
      href,
      "_blank",
      "noopener,noreferrer"
    );
  });

  it("opens the marketplace when pressing Enter on the card", () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";

    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href={href}
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          title="Wave Artifact"
        />
      </LinkPreviewProvider>
    );

    fireEvent.keyDown(screen.getByTestId("manifold-item-card"), {
      key: "Enter",
    });

    expect(globalThis.open).toHaveBeenCalledWith(
      href,
      "_blank",
      "noopener,noreferrer"
    );
  });

  it("does not open the marketplace when pressing Space on the card", () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";

    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href={href}
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          title="Wave Artifact"
        />
      </LinkPreviewProvider>
    );

    fireEvent.keyDown(screen.getByTestId("manifold-item-card"), { key: " " });

    expect(globalThis.open).not.toHaveBeenCalled();
  });

  it("does not hijack copy button clicks", async () => {
    const href = "https://manifold.xyz/@andrew-hooker/id/4098474224";

    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href={href}
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          title="Wave Artifact"
        />
      </LinkPreviewProvider>
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("marketplace-item-copy-button"));
      await Promise.resolve();
    });

    expect(globalThis.open).not.toHaveBeenCalled();
    expect(mockClipboardWriteText).toHaveBeenCalledWith(href);
  });

  it("renders Foundation logo and price in full mode CTA", () => {
    const href =
      "https://foundation.app/mint/eth/0x5847Eaef547F1B01C0a23d8af615AB2f0bB235A4/8";

    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href={href}
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          price=" 0.77 "
          priceCurrency=" ETH "
        />
      </LinkPreviewProvider>
    );

    const foundationLogo = screen.getByAltText("Foundation logo");
    expect(foundationLogo).toHaveAttribute("src", "/foundation.png");
    expect(screen.getByTestId("marketplace-item-price")).toHaveTextContent(
      "0.77"
    );
    expect(
      screen.getByTestId("marketplace-item-price-currency")
    ).toHaveTextContent("ETH");
    expect(screen.getByTestId("marketplace-item-cta-link")).toHaveAttribute(
      "aria-label",
      "Open on Foundation - 0.77 ETH"
    );
  });

  it("renders Gamma.io branding in the CTA", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://gamma.io/collections/example-collection/123"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
        />
      </LinkPreviewProvider>
    );

    expect(screen.getByAltText("Gamma.io logo")).toHaveAttribute(
      "src",
      "/gammaio.jpg"
    );
    expect(screen.getByTestId("marketplace-item-cta-link")).toHaveAttribute(
      "aria-label",
      "Open on Gamma.io"
    );
  });

  it("uses fallback title in full mode and copies link from footer action", async () => {
    const href = "https://example.com/item/1";

    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href={href}
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
        />
      </LinkPreviewProvider>
    );

    expect(screen.getByTestId("marketplace-item-title")).toHaveTextContent(
      "Untitled item"
    );
    expect(screen.getByTestId("marketplace-item-cta-link")).toHaveAttribute(
      "aria-label",
      "Open listing"
    );
    expect(screen.getByTestId("marketplace-item-cta-link")).toHaveClass(
      "tw-size-8",
      "tw-bg-black/50"
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("marketplace-item-copy-button"));
      await Promise.resolve();
    });
    expect(mockClipboardWriteText).toHaveBeenCalledWith(href);
  });

  it("renders full-mode light price CTA without marketplace logo when marketplace is unknown", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://example.com/item/3"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          price=" 0.42 "
          priceCurrency=" USDC "
        />
      </LinkPreviewProvider>
    );

    const ctaLink = screen.getByTestId("marketplace-item-cta-link");
    expect(ctaLink.className).toContain("tw-bg-[#E5E5E5]");
    expect(ctaLink.className).toContain("tw-text-[#0A0A0A]");
    expect(ctaLink.className).toContain("tw-border-white");
    expect(ctaLink).toHaveAttribute("aria-label", "Open listing - 0.42 USDC");
    expect(screen.queryByTestId("marketplace-item-cta-open-icon")).toBeNull();
    expect(screen.getByText("0.42")).toBeInTheDocument();
    expect(
      screen.getByTestId("marketplace-item-price-currency")
    ).toHaveTextContent("USDC");
    expect(screen.queryByAltText(/logo$/i)).toBeNull();
  });

  it("strips trailing currency token from price when price_currency matches", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://example.com/item/eth-cleanup"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          price=" 1.25 ETH "
          priceCurrency=" ETH "
        />
      </LinkPreviewProvider>
    );

    const ctaLink = screen.getByTestId("marketplace-item-cta-link");
    expect(ctaLink).toHaveAttribute("aria-label", "Open listing - 1.25 ETH");
    expect(screen.getByText("1.25")).toBeInTheDocument();
    expect(
      screen.getByTestId("marketplace-item-price-currency")
    ).toHaveTextContent("ETH");
  });

  it("renders full-mode light brand CTA when price is missing but marketplace is known", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://manifold.xyz/@andrew-hooker/id/4098474224"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
        />
      </LinkPreviewProvider>
    );

    const ctaLink = getAnchorLink("Open on Manifold");
    expect(ctaLink).toHaveAttribute("aria-label", "Open on Manifold");
    expect(ctaLink.className).toContain("tw-bg-[#E5E5E5]");
    expect(ctaLink.className).toContain("tw-text-[#0A0A0A]");
    expect(ctaLink.className).toContain("tw-border-white");
    expect(ctaLink).not.toHaveClass("tw-size-8");
    expect(screen.getByAltText("Manifold logo")).toBeInTheDocument();
    expect(screen.queryByTestId("marketplace-item-price")).toBeNull();
  });

  it("hides copy action in full mode when hideActions is true", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://manifold.xyz/@andrew-hooker/id/4098474224"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          hideActions={true}
        />
      </LinkPreviewProvider>
    );

    expect(screen.queryByTestId("marketplace-item-copy-button")).toBeNull();
    expect(screen.getByTestId("marketplace-item-cta-link")).toBeInTheDocument();
  });

  it("keeps full-mode dark fallback button when marketplace and price are both missing", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://example.com/item/no-price"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
        />
      </LinkPreviewProvider>
    );

    const ctaLink = screen.getByTestId("marketplace-item-cta-link");
    expect(ctaLink).toHaveAttribute("aria-label", "Open listing");
    expect(ctaLink).toHaveClass("tw-size-8", "tw-bg-black/50", "tw-text-white");
    expect(screen.queryByAltText(/logo$/i)).toBeNull();
    expect(screen.queryByTestId("marketplace-item-price")).toBeNull();
  });

  it("keeps compact mode CTA style with overlay actions when hideActions is false", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://manifold.xyz/@andrew-hooker/id/4098474224"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          compact={true}
          price=" 1.25 "
          priceCurrency=" ETH "
        />
      </LinkPreviewProvider>
    );

    expect(screen.queryByTestId("marketplace-item-footer")).toBeNull();

    const ctaLink = getAnchorLink("Open on Manifold - 1.25 ETH");
    expect(ctaLink).toHaveClass("tw-absolute", "tw-right-3", "tw-top-[5.5rem]");
    expect(ctaLink).toHaveAttribute(
      "aria-label",
      "Open on Manifold - 1.25 ETH"
    );
    expect(screen.getByAltText("Manifold logo")).toBeInTheDocument();
    expect(screen.getByText("1.25")).toBeInTheDocument();
    expect(
      screen.getByTestId("marketplace-item-price-currency")
    ).toHaveTextContent("ETH");
    expect(
      screen.getByTestId("marketplace-item-overlay-copy-button")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("marketplace-item-overlay-open-link")
    ).toBeInTheDocument();
  });

  it("keeps compact mode CTA and hides overlay actions when hideActions is true", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://manifold.xyz/@andrew-hooker/id/4098474224"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          compact={true}
          hideActions={true}
        />
      </LinkPreviewProvider>
    );

    expect(
      screen.queryByTestId("marketplace-item-overlay-copy-button")
    ).toBeNull();
    expect(
      screen.queryByTestId("marketplace-item-overlay-open-link")
    ).toBeNull();
    expect(getAnchorLink("Open on Manifold")).toHaveClass("tw-top-3");
  });

  it("renders compact fallback icon CTA when marketplace cannot be resolved", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://example.com/item/2"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          compact={true}
          price=" 0.42 "
          priceCurrency=" ETH "
        />
      </LinkPreviewProvider>
    );

    expect(
      screen.getByTestId("marketplace-item-cta-fallback-icon")
    ).toBeInTheDocument();
    expect(getAnchorLink("Open listing - 0.42 ETH")).toBeInTheDocument();
    expect(screen.getByText("0.42")).toBeInTheDocument();
    expect(
      screen.getByTestId("marketplace-item-price-currency")
    ).toHaveTextContent("ETH");
    expect(screen.queryByAltText(/logo$/i)).toBeNull();
  });

  it("renders subtle data-health icon with state details when provided", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://example.com/item/health"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          dataHealth={{
            state: "stale",
            details:
              "NFT data stale: last successful update 4 days ago (1/1/2026, 10:00:00 AM)",
          }}
        />
      </LinkPreviewProvider>
    );

    const icon = screen.getByTestId("marketplace-data-health-icon");
    expect(icon).toHaveAttribute("data-state", "stale");
    expect(icon).toHaveAttribute(
      "title",
      "NFT data stale: last successful update 4 days ago (1/1/2026, 10:00:00 AM)"
    );
    expect(icon).toHaveAttribute(
      "aria-label",
      "NFT data stale: last successful update 4 days ago (1/1/2026, 10:00:00 AM)"
    );
  });

  it("hides data-health icon when state is fresh in full mode", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://example.com/item/fresh"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          dataHealth={{
            state: "fresh",
            details:
              "NFT data fresh: last successful update just now (1/1/2026, 10:00:00 AM)",
          }}
        />
      </LinkPreviewProvider>
    );

    expect(screen.queryByTestId("marketplace-data-health-icon")).toBeNull();
  });

  it("hides data-health icon when state is fresh in compact mode", () => {
    render(
      <LinkPreviewProvider variant="home">
        <MarketplaceItemPreviewCard
          href="https://example.com/item/fresh-compact"
          mediaUrl="https://arweave.net/test-image"
          mediaMimeType="image/*"
          compact={true}
          dataHealth={{
            state: "fresh",
            details:
              "NFT data fresh: last successful update just now (1/1/2026, 10:00:00 AM)",
          }}
        />
      </LinkPreviewProvider>
    );

    expect(screen.queryByTestId("marketplace-data-health-icon")).toBeNull();
  });
});

it.each([false, true])(
  "opens and copies the shared artwork link without a price action on iOS (compact=%s)",
  (compact) => {
    const platform = jest
      .spyOn(Capacitor, "getPlatform")
      .mockReturnValue("ios");
    const open = jest.spyOn(globalThis, "open").mockImplementation(() => null);
    try {
      render(
        <MarketplaceItemPreviewCard
          href="https://manifold.xyz/@creator/id/123"
          mediaUrl="https://example.com/art.png"
          mediaMimeType="image/png"
          title="Sample artwork"
          price="1 ETH"
          priceCurrency="ETH"
          compact={compact}
        />
      );
      const card = screen.getByTestId("manifold-item-card");
      expect(screen.getByTestId("manifold-item-media")).toBeVisible();
      expect(card).toHaveAttribute("tabindex", "0");
      expect(card).toHaveAccessibleName("Open on Manifold");
      expect(within(card).getByRole("button", { name: /copy/i })).toBeVisible();
      expect(
        within(card).queryByTestId("marketplace-item-cta-link")
      ).toBeNull();
      expect(
        within(card).queryByText(/^(1(?: ETH)?|ETH)$/)
      ).not.toBeInTheDocument();
      fireEvent.click(card);
      fireEvent.keyDown(card, { key: "Enter" });
      expect(open).toHaveBeenCalledTimes(2);
      expect(open).toHaveBeenCalledWith(
        "https://manifold.xyz/@creator/id/123",
        "_blank",
        "noopener,noreferrer"
      );
    } finally {
      platform.mockRestore();
      open.mockRestore();
    }
  }
);
