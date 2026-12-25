import React from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { render, screen, within } from "@testing-library/react";
import CommunityDownloads from "@/components/community-downloads/CommunityDownloads";
import { TitleProvider } from "@/contexts/TitleContext";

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

const renderComponent = () => {
  return render(
    <TitleProvider>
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

  it("shows all the static links", () => {
    (useCapacitor as jest.Mock).mockReturnValue({ isIos: false });

    renderComponent();
    ["Network Metrics", "Rememes", "Team", "Royalties"].forEach((text) => {
      expect(screen.getByText(text)).toBeInTheDocument();
    });
  });

  it("formats both grant file dates in the browser locale", () => {
    (useCapacitor as jest.Mock).mockReturnValue({ isIos: false });
    jest.mocked(useBrowserLocale).mockReturnValue("ja-JP");

    renderComponent();
    const note = screen.getByText(/2026年12月11日.*2026年12月14日/);
    expect(note).toBeInTheDocument();
  });

  it("shows the xTDH grants card first, with the fixed link before the days", () => {
    (useCapacitor as jest.Mock).mockReturnValue({ isIos: false });

    renderComponent();
    const card = screen.getByRole("region", { name: "xTDH grants" });
    const links = within(card).getAllByRole("link");
    expect(
      links.map((link) => [link.textContent, link.getAttribute("href")])
    ).toEqual([
      ["xTDH grants", "/open-data/xtdh-grants.csv"],
      ["11 December", "/open-data/xtdh-grants/2026-12-11.csv"],
      ["12 December", "/open-data/xtdh-grants/2026-12-12.csv"],
      ["13 December", "/open-data/xtdh-grants/2026-12-13.csv"],
      ["14 December", "/open-data/xtdh-grants/2026-12-14.csv"],
    ]);
    for (const link of links) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(screen.getAllByRole("link")[0]).toBe(links[0]);
  });
});
