import { memeLabCard } from "@/__tests__/fixtures/memeLabFixtures";
import { MemeLabAdditionalDetailsContent } from "@/components/memelab/MemeLabAdditionalDetails";
import { toMemeLabNft } from "@/services/api/meme-lab-card";
import { render, screen } from "@testing-library/react";

it.each([
  ["en-US", "12345", "1,920 x 1,080"],
  ["de-DE", "12.345", "1.920 x 1.080"],
] as const)(
  "formats the edition size and image dimensions in %s",
  (locale, edition, dimensions) => {
    const nft = toMemeLabNft(
      memeLabCard({
        supply: 12345,
        metadata: { image_details: { width: 1920, height: 1080 } },
      })
    );
    render(<MemeLabAdditionalDetailsContent locale={locale} nft={nft} />);
    expect(screen.getByText(edition)).toBeInTheDocument();
    expect(screen.getByText(dimensions)).toBeInTheDocument();
    expect(nft.supply).toBe(12345);
  }
);
