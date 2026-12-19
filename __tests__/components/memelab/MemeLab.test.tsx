import {
  getInitialRouterValues,
  sortChanged,
} from "@/components/memelab/MemeLab";
import { printNftContent } from "@/components/memelab/memeLabCardContent";
import type { LabExtendedData, LabNFT } from "@/entities/INFT";
import { VolumeType } from "@/entities/INFT";
import { SortDirection } from "@/entities/ISort";
import { MemeLabSort } from "@/types/enums";
import { t } from "@/i18n/messages";
import { render } from "@testing-library/react";

// Mock helper functions
jest.mock("@/helpers/Helpers", () => ({
  printMintDate: jest.fn((date: Date | string) => {
    if (!date) return "-";
    return "Jan 1, 2023";
  }),
  numberWithCommas: jest.fn((num: number) => num.toLocaleString()),
  getValuesForVolumeType: jest.fn((volumeType: VolumeType, nft: any) => {
    switch (volumeType) {
      case VolumeType.HOURS_24:
        return nft.total_volume_last_24_hours || 0;
      case VolumeType.DAYS_7:
        return nft.total_volume_last_7_days || 0;
      case VolumeType.DAYS_30:
        return nft.total_volume_last_1_month || 0;
      default:
        return nft.total_volume || 0;
    }
  }),
}));

jest.mock("@/components/the-memes/TheMemes", () => ({
  SortButton: (p: any) => (
    <button data-testid="sort" onClick={() => p.select()}>
      {p.sort}
    </button>
  ),
  printVolumeTypeDropdown: () => <div data-testid="volume" />,
}));

describe("MemeLab utilities", () => {
  it("getInitialRouterValues parses router", () => {
    const { initialSortDir, initialSort } = getInitialRouterValues(
      "DESC",
      "edition_size"
    );
    expect(initialSortDir).toBe(SortDirection.DESC);
    expect(initialSort).toBe(MemeLabSort.EDITION_SIZE);
  });

  it("printNftContent shows different text", () => {
    const nft: LabNFT = {
      id: 1,
      mint_date: "2023",
      artist: "a",
      supply: 10,
      floor_price: 1,
      highest_offer: 0,
      market_cap: 1,
      total_volume: 1,
      total_volume_last_24_hours: 2,
      total_volume_last_7_days: 3,
      total_volume_last_1_month: 4,
    } as any;
    const meta: LabExtendedData = {
      id: 1,
      hodlers: 2,
      percent_unique: 0.5,
      percent_unique_cleaned: 0.4,
    } as any;
    const { container, rerender } = render(
      <div>
        {printNftContent(
          nft,
          MemeLabSort.EDITION_SIZE,
          [meta],
          VolumeType.ALL_TIME
        )}
      </div>
    );
    expect(container.textContent).toContain("Edition Size: 10");
    rerender(
      <div>
        {printNftContent(nft, MemeLabSort.HODLERS, [meta], VolumeType.ALL_TIME)}
      </div>
    );
    expect(container.textContent).toContain("Collectors: 2");
  });

  it("printNftContent formats metrics with the requested locale", () => {
    const nft: LabNFT = {
      id: 1,
      supply: 1234,
    } as any;

    const { container } = render(
      <div>
        {printNftContent(
          nft,
          MemeLabSort.EDITION_SIZE,
          [],
          VolumeType.ALL_TIME,
          "de-DE"
        )}
      </div>
    );

    expect(container.textContent).toContain(
      t("de-DE", "memeLab.card.metric.editionSize", { value: "1.234" })
    );
  });

  it("sortChanged sorts and updates router", () => {
    const router = { replace: jest.fn() } as any;
    const nfts: LabNFT[] = [
      { id: 1, supply: 5 } as any,
      { id: 2, supply: 3 } as any,
    ];
    const metas: LabExtendedData[] = [
      { id: 1, hodlers: 1, percent_unique: 0.1, percent_unique_cleaned: 0.1 },
      { id: 2, hodlers: 2, percent_unique: 0.2, percent_unique_cleaned: 0.2 },
    ] as any;
    const setNfts = jest.fn();
    sortChanged(
      router,
      MemeLabSort.AGE,
      SortDirection.ASC,
      VolumeType.ALL_TIME,
      nfts,
      metas,
      setNfts
    );
    expect(router.replace).toHaveBeenCalledWith("?sort=age&sort_dir=asc");
    expect(setNfts).toHaveBeenCalledWith([
      { id: 2, supply: 3 },
      { id: 1, supply: 5 },
    ]);
  });
});
