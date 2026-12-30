import { render, screen } from "@testing-library/react";
import MemesLeaderboardDropRank from "@/components/memes/drops/MemesLeaderboardDropRank";
import { SingleWaveDropPosition } from "@/components/waves/drop/SingleWaveDropPosition";
import { SubmissionPosition } from "@/components/waves/drops/SubmissionPosition";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { loadLocaleMessages } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));

it.each([
  ["en-US", 11, "11th"],
  ["en-GB", 22, "22nd"],
  ["de-DE", 1234, "#1.234"],
  ["ja-JP", 21, "#21"],
] as const)(
  "formats all three rank badges for %s",
  async (locale, rank, label) => {
    await loadLocaleMessages(locale);
    jest.mocked(useBrowserLocale).mockReturnValue(locale);
    render(
      <>
        <SingleWaveDropPosition variant="simple" rank={rank} />
        <SubmissionPosition drop={{ rank } as ApiDrop} />
        <MemesLeaderboardDropRank rank={rank} />
      </>
    );
    expect(screen.getAllByText(label)).toHaveLength(3);
    if (locale === "de-DE") {
      expect(screen.getByText("Rang 1.234")).toHaveClass("tw-sr-only");
    }
  }
);
