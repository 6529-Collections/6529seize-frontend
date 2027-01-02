import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { render, screen } from "@testing-library/react";
import CommunityDownloads from "@/components/community-downloads/CommunityDownloads";
import { TitleProvider, useTitleText } from "@/contexts/TitleContext";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(),
}));

// Mock the SCSS module
jest.mock(
  "@/components/community-downloads/CommunityDownloads.module.css",
  () => ({
    downloadLink: "downloadLink",
  })
);

// Mock useCapacitor
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: jest.fn(),
}));

import useCapacitor from "@/hooks/useCapacitor";

function TitleProbe() {
  const { title } = useTitleText();
  return <span data-testid="page-title">{title}</span>;
}

const renderComponent = () => {
  return render(
    <TitleProvider>
      <TitleProbe />
      <CommunityDownloads />
    </TitleProvider>
  );
};

describe("CommunityDownloads", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  });

  it("shows 'Meme Subscriptions' if not iOS", () => {
    (useCapacitor as jest.Mock).mockReturnValue({ isIos: false });

    renderComponent();
    expect(screen.getByText("Meme Subscriptions")).toBeInTheDocument();
  });

  it("hides 'Meme Subscriptions' in the iOS app", () => {
    (useCapacitor as jest.Mock).mockReturnValue({ isIos: true });

    renderComponent();
    expect(screen.queryByText("Meme Subscriptions")).not.toBeInTheDocument();
  });

  it("uses the translated dataset names for the same download links", () => {
    (useCapacitor as jest.Mock).mockReturnValue({ isIos: false });
    jest.mocked(useBrowserLocale).mockReturnValue("de-DE");

    renderComponent();

    expect(screen.getByTestId("page-title").textContent).toBe("Offene Daten");
    expect(
      screen.getByRole("link", { name: "Meme-Abonnements" })
    ).toHaveAttribute("href", "/open-data/meme-subscriptions");
    expect(
      screen.getByRole("link", { name: "Netzwerk-Metriken" })
    ).toHaveAttribute("href", "/open-data/network-metrics");
  });

  it("shows all the static links", () => {
    (useCapacitor as jest.Mock).mockReturnValue({ isIos: false });

    renderComponent();
    ["Network Metrics", "Rememes", "Team", "Royalties"].forEach((text) => {
      expect(screen.getByText(text)).toBeInTheDocument();
    });
  });

  it.each(["en-US", "ja-JP"] as const)(
    "keeps retired grants out of downloads for %s",
    (locale) => {
      (useCapacitor as jest.Mock).mockReturnValue({ isIos: false });
      jest.mocked(useBrowserLocale).mockReturnValue(locale);
      renderComponent();
      expect(
        screen.getAllByRole("link").map((link) => link.getAttribute("href"))
      ).not.toEqual(
        expect.arrayContaining([expect.stringContaining("xtdh-grants")])
      );
      expect(screen.queryByText(/xTDH/i)).toBeNull();
    }
  );
});
