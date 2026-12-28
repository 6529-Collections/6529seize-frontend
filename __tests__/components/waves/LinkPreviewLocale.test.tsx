import "@/i18n/namespaces/wave-link-previews";
import { render, screen } from "@testing-library/react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { loadLocaleMessages, t } from "@/i18n/messages";
import GithubLinkPreview, {
  parseGithubLink,
} from "@/components/waves/github/GithubLinkPreview";
import { fetchGithubPreview } from "@/services/api/github-preview-api";
import { buildMarketplaceCtaLabel } from "@/components/waves/marketplace/MarketplaceItemPreviewCard.utils";
import OpenGraphPreview from "@/components/waves/OpenGraphPreview";

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));
jest.mock("@/services/api/github-preview-api", () => ({
  fetchGithubPreview: jest.fn(),
}));
jest.mock("@/components/waves/ChatItemHrefButtons", () => ({
  __esModule: true,
  default: () => null,
}));

const locale = "fr-FR";
const browserLocale = jest.mocked(useBrowserLocale);

describe("Wave link preview language", () => {
  beforeAll(async () => {
    await loadLocaleMessages(locale);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    browserLocale.mockReturnValue(locale);
  });

  it("updates a GitHub preview in place without refetching or translating the issue title", async () => {
    const href = "https://github.com/example/project/issues/392";
    const title = "Draft";
    browserLocale.mockReturnValue("en-US");
    jest.mocked(fetchGithubPreview).mockResolvedValue({
      type: "github.issue",
      owner: "example",
      repo: "project",
      number: 392,
      title,
      state: "open",
      author: "example",
      updatedAt: "2026-06-16T00:00:00Z",
      comments: 2,
      labels: [{ name: "frontend", color: "0e8a16" }],
      assignees: [],
      url: href,
    });
    const { rerender } = render(<GithubLinkPreview href={href} />);
    await screen.findByText(title);
    expect(screen.getByTestId("github-preview-kind-badge")).toHaveTextContent(
      "Issue"
    );
    browserLocale.mockReturnValue(locale);
    rerender(<GithubLinkPreview href={href} />);
    const kind = t(locale, "waves.linkPreview.gitHub.kind.issue");
    expect(screen.getByTestId("github-preview-kind-badge")).toHaveTextContent(
      kind
    );
    expect(screen.getByTestId("github-preview-status-badge")).toHaveTextContent(
      t(locale, "waves.linkPreview.gitHub.open")
    );
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByText("frontend")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: t(locale, "waves.linkPreview.gitHub.openCard", {
          kind: kind.toLocaleLowerCase(locale),
          title,
        }),
      })
    ).toHaveAttribute("href", href);
    expect(fetchGithubPreview).toHaveBeenCalledTimes(1);
  });

  it("distinguishes a GitHub route label from a file with the same name", () => {
    const base = "https://github.com/example/project";
    expect(parseGithubLink(base + "/tree", locale)?.pathLabel).toBe(
      t(locale, "waves.linkPreview.gitHub.kind.directory")
    );
    expect(parseGithubLink(base + "/tree/Directory", locale)?.pathLabel).toBe(
      "Directory"
    );
  });

  it("preserves the literal marketplace price in the localized link name", () => {
    const price = "1.250 ETH";
    const name = buildMarketplaceCtaLabel({
      locale,
      normalizedPrice: price,
      marketplaceBrand: null,
    });
    expect(name).toBe(
      t(locale, "waves.linkPreview.marketplace.openListingPrice", { price })
    );
    expect(name).toContain(price);
    expect(name).not.toBe("Open listing - 1.250 ETH");
  });

  it("renders the selected language for an unavailable Open Graph preview", () => {
    render(
      <OpenGraphPreview href="https://example.com/article" preview={null} />
    );
    expect(screen.getByTestId("og-preview-unavailable")).toHaveTextContent(
      t(locale, "linkPreview.unavailable")
    );
  });
});
