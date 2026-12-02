import { render, screen } from "@testing-library/react";
import React from "react";
import * as videoConfig from "@/components/drops/view/item/content/media/SeizeVideoPlayer.config";
import RememeImage from "@/components/nft-image/RememeImage";

jest.mock("next/image", () => ({
  __esModule: true,
  default: (p: any) => React.createElement("img", p),
}));
jest.mock("@/helpers/Helpers", () => ({
  parseIpfsUrl: (url: string) => `parsed-${url}`,
  parseIpfsUrlToGateway: (url: string) => `gateway-${url}`,
}));

describe("RememeImage", () => {
  beforeEach(() => {
    // Existing source-selection assertions model visible artwork.
    jest.spyOn(videoConfig, "useElementInView").mockReturnValue(true);
    jest.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  });
  afterEach(() => jest.restoreAllMocks());
  const nftBase = {
    id: "1",
    contract: "0xabc",
    image: "ipfs://image.jpg",
    animation: "",
    metadata: {
      name: "test",
      image: "ipfs://meta.jpg",
      animation: "ipfs://anim.mp4",
      animation_details: { format: "MP4" },
    },
    contract_opensea_data: { imageUrl: "opensea.jpg" },
    s3_image_thumbnail: "thumb.jpg",
    s3_image_scaled: "scaled.jpg",
    s3_image_original: "orig.jpg",
  } as any;

  it("renders video when mp4 animation requested", () => {
    const nft = { ...nftBase, image: "file.mp4", animation: "file.mp4" };
    const { container } = render(
      <RememeImage nft={nft} animation height={300} />
    );
    const video = container.querySelector("video");
    expect(video).toBeTruthy();
    expect(video).toHaveAttribute("src", expect.stringContaining("parsed-"));
    expect(video).toHaveAttribute("poster", "thumb.jpg");
  });

  it("retains its poster and defers the selected animation until visible", () => {
    const visibility = jest.mocked(videoConfig.useElementInView);
    visibility.mockReturnValue(false);
    const nft = { ...nftBase, image: "file.mp4", animation: "file.mp4" };
    const { container, rerender } = render(
      <RememeImage nft={nft} animation height={300} />
    );
    const video = container.querySelector("video")!;
    expect(video).toHaveAttribute("poster", "thumb.jpg");
    expect(video).not.toHaveAttribute("src");
    visibility.mockReturnValue(true);
    rerender(<RememeImage nft={nft} animation height={300} />);
    expect(video).toHaveAttribute("src", "parsed-file.mp4");
  });

  it("uses scaled artwork as the poster in the detail view", () => {
    const nft = { ...nftBase, animation: "file.mp4" };
    const { container } = render(
      <RememeImage nft={nft} animation height={650} />
    );
    expect(container.querySelector("video")).toHaveAttribute(
      "poster",
      "scaled.jpg"
    );
  });

  it("skips video-valued image fields and resolves metadata artwork through the gateway", () => {
    const nft = {
      ...nftBase,
      image: "file.mp4",
      animation: "file.mp4",
      s3_image_thumbnail: "",
      s3_image_scaled: "",
      s3_image_original: "",
    };
    const { container } = render(
      <RememeImage nft={nft} animation height={300} />
    );
    expect(container.querySelector("video")).toHaveAttribute(
      "poster",
      "gateway-ipfs://meta.jpg"
    );
  });

  it("keeps the video playable without a poster when all image fields are empty", () => {
    const nft = {
      ...nftBase,
      image: "file.mp4",
      animation: "file.mp4",
      s3_image_thumbnail: "",
      s3_image_scaled: "",
      s3_image_original: "",
      metadata: { ...nftBase.metadata, image: "" },
      contract_opensea_data: { imageUrl: "" },
    };
    const { container } = render(
      <RememeImage nft={nft} animation height={300} />
    );
    expect(container.querySelector("video")).not.toHaveAttribute("poster");
    expect(container.querySelector("video")).toHaveAttribute(
      "src",
      "parsed-file.mp4"
    );
  });

  it("uses the thumbnail in a detail view when no larger poster exists", () => {
    const nft = {
      ...nftBase,
      image: "file.mp4",
      animation: "file.mp4",
      s3_image_scaled: "",
      s3_image_original: "",
      metadata: { ...nftBase.metadata, image: "" },
      contract_opensea_data: { imageUrl: "" },
    };
    const { container } = render(
      <RememeImage nft={nft} animation height={650} />
    );
    expect(container.querySelector("video")).toHaveAttribute(
      "poster",
      "thumb.jpg"
    );
  });

  it("uses top-level animation as a video fallback when metadata animation is empty", () => {
    const nft = {
      ...nftBase,
      image: "ipfs://poster.jpg",
      animation: "ipfs://top-level-animation.mp4",
      metadata: {
        ...nftBase.metadata,
        animation: "",
        animation_details: { format: "MP4" },
      },
    };

    const { container } = render(
      <RememeImage nft={nft} animation height={300} />
    );

    const video = container.querySelector("video");
    expect(video).toHaveAttribute(
      "src",
      "parsed-ipfs://top-level-animation.mp4"
    );
  });

  it("renders still image with first fallback", () => {
    const nft = { ...nftBase };
    render(<RememeImage nft={nft} animation={false} height={300} />);
    const img = screen.getByRole("img");
    expect(img).toHaveAttribute("src", "thumb.jpg");
  });

  it("uses the still image for legacy text animation details", () => {
    const nft = {
      ...nftBase,
      image: "poster.jpg",
      animation: "file.mp4",
      metadata: { ...nftBase.metadata, animation_details: "mp4" },
    };

    render(<RememeImage nft={nft} animation height={300} />);

    expect(screen.getByRole("img")).toHaveAttribute("src", "thumb.jpg");
  });

  it("uses data image URLs when no hosted fallback exists", () => {
    const nft = {
      ...nftBase,
      image: "data:image/png;base64,abc123",
      metadata: {
        ...nftBase.metadata,
        image: "",
      },
      contract_opensea_data: { imageUrl: "" },
      s3_image_thumbnail: "",
      s3_image_scaled: "",
      s3_image_original: "",
    };

    render(<RememeImage nft={nft} animation={false} height={300} />);

    expect(screen.getByRole("img")).toHaveAttribute(
      "src",
      "data:image/png;base64,abc123"
    );
  });

  it("renders a named placeholder when no image fallback exists", () => {
    const nft = {
      ...nftBase,
      image: "",
      metadata: {
        ...nftBase.metadata,
        name: "Missing ReMeme",
        image: "",
        animation: "",
      },
      contract_opensea_data: { imageUrl: "" },
      s3_image_thumbnail: "",
      s3_image_scaled: "",
      s3_image_original: "",
    };

    render(<RememeImage nft={nft} animation={false} height={300} />);

    const placeholder = screen.getByRole("img", { name: "Missing ReMeme" });
    expect(placeholder).toHaveAttribute(
      "src",
      expect.stringMatching(/^data:image\/gif;base64,/)
    );
  });

  it("lazy-loads grid images without high priority", () => {
    render(<RememeImage nft={nftBase} animation={false} height={300} />);
    const image = screen.getByRole("img");
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).toHaveAttribute("fetchPriority", "auto");
    expect(image).not.toHaveAttribute("priority");
  });

  it("loads the single-rememe hero image eagerly at high priority", () => {
    render(<RememeImage nft={nftBase} animation={false} height={650} />);
    const image = screen.getByRole("img");
    expect(image).toHaveAttribute("loading", "eager");
    expect(image).toHaveAttribute("fetchPriority", "high");
  });
});
