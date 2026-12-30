import { render, screen } from "@testing-library/react";
import AboutMemes from "@/components/about/AboutMemes";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));

jest.mock("@/hooks/useNftPurchasingVisibility", () => ({
  useNftPurchasingVisibility: jest.fn(() => ({
    hideNftPurchasing: false,
    shouldRedirect: false,
  })),
}));

jest.mock("next/image", () => {
  const React = jest.requireActual<typeof import("react")>("react");

  return {
    __esModule: true,
    default: React.forwardRef<
      HTMLImageElement,
      React.ImgHTMLAttributes<HTMLImageElement>
    >((props, ref) => <img alt={props.alt ?? ""} ref={ref} {...props} />),
  };
});

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

describe("AboutMemes", () => {
  afterEach(() =>
    jest
      .mocked(useNftPurchasingVisibility)
      .mockReturnValue({
        hideNftPurchasing: false,
        shouldRedirect: false,
        reservesNftPurchasingSpace: false,
      })
  );
  it("omits the minting resource while retaining collection browsing", () => {
    jest
      .mocked(useNftPurchasingVisibility)
      .mockReturnValue({
        hideNftPurchasing: true,
        shouldRedirect: true,
        reservesNftPurchasingSpace: false,
      });
    const { container } = render(<AboutMemes />);
    expect(container.querySelector('a[href="/about/minting"]')).toBeNull();
    expect(container.querySelector('a[href="/the-memes"]')).toBeInTheDocument();
  });
  it("renders the heading and production preview artwork", () => {
    render(<AboutMemes />);
    expect(
      screen.getByRole("heading", {
        name: /Memes Are The Most Important Thing In The World/i,
      })
    ).toBeInTheDocument();

    const artwork = screen.getByRole("img", {
      name: "The Memes",
    });
    expect(artwork).toHaveAttribute("src", "/memes-preview.png");
  });

  it("uses the browser language for the article and the rendered language for fallback copy", () => {
    const locale = "es-ES";
    jest.mocked(useBrowserLocale).mockReturnValueOnce(locale);
    render(<AboutMemes />);

    expect(screen.getByRole("article")).toHaveAttribute("lang", locale);
    const title = t(locale, "about.memes.title");
    expect(title).not.toBe(t("en-US", "about.memes.title"));
    expect(screen.getByRole("heading", { name: title })).toBeVisible();
    const key = "about.memes.openMetaverse.body";
    expect(screen.getByText(t(locale, key))).toHaveAttribute(
      "lang",
      getMessageLocale(locale, key)
    );
  });

  it("preserves resource destinations and new-tab behavior", () => {
    render(<AboutMemes />);

    const collection = screen.getByRole("link", {
      name: "Open All The Memes: in a new tab",
    });
    expect(collection).toHaveAttribute("href", "/the-memes");
    expect(collection).toHaveAttribute("target", "_blank");
    expect(collection).toHaveAttribute("rel", "noopener noreferrer");

    const network = screen.getByRole("link", {
      name: "Open The Memes Network: in a new tab",
    });
    expect(network).toHaveAttribute("href", "/network");
    expect(network).toHaveAttribute("target", "_blank");

    const chat = screen.getByRole("link", {
      name: /The Memes chat on Brain/,
    });
    expect(chat).toHaveAttribute(
      "href",
      "/waves/0849642f-1770-4de2-9cbc-70aae59c17ff"
    );
    expect(chat).not.toHaveAttribute("target");
  });
});
