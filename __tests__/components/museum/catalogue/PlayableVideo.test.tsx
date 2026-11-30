import { renderToStaticMarkup } from "react-dom/server";
import { PlayableVideo } from "@/components/museum/catalogue/PlayableVideo";

function sourceTag(mediaType: string | null): string {
  const html = renderToStaticMarkup(
    <PlayableVideo
      src="https://media.6529.io/ipfs/QmTLUSwVsFS1SdsBQ3rLfwhWurusRjHB6JHs9bMmmk1g6J/nft.mp4"
      mediaType={mediaType}
      caption="An artist, A work"
      poster={null}
    />
  );
  return /<source[^>]*>/u.exec(html)?.[0] ?? "";
}

describe("PlayableVideo", () => {
  it("declares the media type the browser can match", () => {
    expect(sourceTag("video/mp4")).toContain('type="video/mp4"');
  });

  it("lets the browser sniff a QuickTime file instead of skipping it", () => {
    const tag = sourceTag("video/quicktime");
    expect(tag).toContain("nft.mp4");
    expect(tag).not.toContain("type=");
    expect(sourceTag(null)).not.toContain("type=");
  });
});
