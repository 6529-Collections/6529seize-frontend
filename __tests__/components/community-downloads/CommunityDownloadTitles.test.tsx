import CommunityDownloadsRememes from "@/components/community-downloads/CommunityDownloadsRememes";
import CommunityDownloadsSubscriptions from "@/components/community-downloads/CommunityDownloadsSubscriptions";
import CommunityDownloadsTDH from "@/components/community-downloads/CommunityDownloadsTDH";
import CommunityDownloadsTeam from "@/components/community-downloads/CommunityDownloadsTeam";
import { VIEW } from "@/components/community-downloads/views";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { act, screen } from "@testing-library/react";
import { renderWithQueryClient } from "../../utils/reactQuery";

jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));
jest.mock("@/services/6529api", () => ({
  fetchUrl: jest.fn().mockResolvedValue({ count: 0, data: [] }),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn().mockResolvedValue({ count: 0, data: [] }),
}));

const datasets = [
  {
    name: "Network Metrics",
    key: "networkBrowse.headingNetworkMetrics",
    page: <CommunityDownloadsTDH view={VIEW.WALLET} />,
  },
  {
    name: "Consolidated Network Metrics",
    key: "networkBrowse.headingConsolidatedNetworkMetrics",
    page: <CommunityDownloadsTDH view={VIEW.CONSOLIDATION} />,
  },
  {
    name: "Meme Subscriptions",
    key: "emma.labelMemeSubscriptions",
    page: <CommunityDownloadsSubscriptions />,
  },
  {
    name: "Rememes",
    key: "artBrowse.labelRememes",
    page: <CommunityDownloadsRememes />,
  },
  {
    name: "Team",
    key: "networkBrowse.downloads.teamLabel",
    page: <CommunityDownloadsTeam />,
  },
] as const;

describe("Open Data dataset titles", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each(datasets)("keeps $name in English", async ({ name, page }) => {
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    await act(async () => {
      renderWithQueryClient(page);
    });
    expect(useSetTitle).toHaveBeenCalledWith(`${name} | Open Data`);
    expect(
      screen.getByRole("heading", { level: 1, name: `${name} Downloads` })
    ).toBeInTheDocument();
  });

  it.each(datasets)(
    "uses the same German dataset label in the title and heading for $name",
    async ({ key, page }) => {
      jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
      await act(async () => {
        renderWithQueryClient(page);
      });
      const title = t("de-DE", key);
      expect(useSetTitle).toHaveBeenCalledWith(`${title} | Offene Daten`);
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: t("de-DE", "openData.downloads.pageTitle", { title }),
        })
      ).toBeInTheDocument();
    }
  );
});
