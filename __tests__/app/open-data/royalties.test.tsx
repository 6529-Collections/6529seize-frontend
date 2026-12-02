import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import React from "react";
import { screen } from "@testing-library/react";
import RoyaltiesDownloads, {
  generateMetadata,
} from "@/app/open-data/royalties/page";
import { fetchUrl } from "@/services/6529api";
import { renderWithQueryClient } from "../../utils/reactQuery";

// Mock TitleContext
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: () => ({
    title: "Test Title",
    setTitle: jest.fn(),
    notificationCount: 0,
    setNotificationCount: jest.fn(),
    setWaveData: jest.fn(),
  }),
  useSetTitle: jest.fn(),
  useSetNotificationCount: jest.fn(),
  useSetWaveData: jest.fn(),
  TitleProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock("@/services/6529api", () => ({
  fetchUrl: jest.fn().mockResolvedValue({ count: 0, data: [] }),
  fetchAllPages: jest.fn(),
}));

jest.mock("@/components/providers/metadata", () => ({
  getAppMetadata: jest.fn((customMetadata: unknown) => customMetadata),
}));

describe("Open Data royalties page", () => {
  it("loads and displays exports from the paginated royalties endpoint", async () => {
    const url = "https://example.com/royalties.csv";
    jest.mocked(fetchUrl).mockResolvedValueOnce({
      count: 1,
      page: 1,
      next: null,
      data: [
        {
          created_at: "2026-10-10T02:00:00.000Z",
          date: "2026-10-11T00:00:00.000Z",
          url,
        },
      ],
    });

    renderWithQueryClient(<RoyaltiesDownloads />);

    expect(
      screen.getByRole("heading", { name: "Royalties Downloads" })
    ).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: url })).toHaveAttribute(
      "href",
      url
    );
    expect(fetchUrl).toHaveBeenCalledWith(
      "https://api.test.6529.io/api/royalties/uploads?page_size=25&page=1"
    );
  });

  it("exposes metadata", async () => {
    await expect(generateMetadata()).resolves.toEqual({
      title: "Royalties | Open Data",
      description: t(
        DEFAULT_LOCALE,
        "pageMetadata.openDataRoyalties.description"
      ),
    });
  });
});
