import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  createElement,
  forwardRef,
  StrictMode,
  type ComponentProps,
} from "react";
import {
  DropImagePreview,
  getDropImagePreviewSources,
  getGiphyVideoPreviewSources,
} from "@/components/drops/view/item/content/media/DropImagePreview";
import { LocalImagePreviewContext } from "@/components/drops/view/item/content/media/LocalImagePreviewContext";
import { ImageScale } from "@/helpers/image.helpers";
import { usePrefersReducedMotion } from "@/components/drops/view/item/content/media/SeizeVideoPlayer.config";

type MockImageProps = ComponentProps<"img"> & {
  readonly fill?: boolean;
  readonly unoptimized?: boolean;
  readonly quality?: number;
};
jest.mock("next/image", () => ({
  __esModule: true,
  default: forwardRef<HTMLImageElement, MockImageProps>(
    // eslint-disable-next-line react/display-name
    ({ fill: _fill, unoptimized, quality, alt, ...props }, ref) =>
      createElement("img", {
        ...props,
        ref,
        alt,
        "data-unoptimized": String(unoptimized),
        "data-quality": quality,
      })
  ),
}));
jest.mock("@/components/ipfs/IPFSContext", () => ({
  resolveIpfsUrlSync: (src: string) =>
    src.replace("ipfs://", "https://gateway.example/"),
}));

jest.mock(
  "@/components/drops/view/item/content/media/SeizeVideoPlayer.config",
  () => ({
    usePrefersReducedMotion: jest.fn(),
  })
);

let reducedMotion = false;
let onMotionChange: ((matches: boolean) => void) | undefined;

beforeEach(() => {
  reducedMotion = false;
  onMotionChange = undefined;
  jest.mocked(usePrefersReducedMotion).mockImplementation((onChange) => {
    onMotionChange = onChange;
    return reducedMotion;
  });
});

function setReducedMotion(matches: boolean) {
  reducedMotion = matches;
  onMotionChange?.(matches);
}

const original = "https://d3lqz0a4bldqgf.cloudfront.net/drops/author/file.jpg";
const preview = (size: string) =>
  original.replace("file.jpg", `${size}/file.jpg`);

it.each(["JPG", "jpeg", "png", "webp", "avif"])(
  "allows first-party %s artwork as a high-quality optimizer source",
  (extension) => {
    const src = original.replace("jpg", extension) + "?version=2";
    render(
      <DropImagePreview
        originalSrc={src}
        imageScale={ImageScale.AUTOx1080}
        alt="Artwork"
        fill
        preferHighQuality
      />
    );
    const image = screen.getByAltText("Artwork");
    expect(image).toHaveAttribute("src", src);
    expect(image).toHaveAttribute("data-unoptimized", "false");
    expect(image).toHaveAttribute("data-quality", "100");
  }
);

it.each([
  original.replace("jpg", "gif"),
  original.replace("jpg", "svg"),
  "https://example.com/drops/file.jpg",
  "https://d3lqz0a4bldqgf.cloudfront.net/images/file.jpg",
  "https://d3lqz0a4bldqgf.cloudfront.net.evil.test/drops/file.jpg",
  "http://d3lqz0a4bldqgf.cloudfront.net/drops/file.jpg",
  "javascript:photo.jpg",
])("leaves other media and hosts on the existing preview path: %s", (src) => {
  render(
    <DropImagePreview
      originalSrc={src}
      imageScale={ImageScale.AUTOx1080}
      alt="Artwork"
      fill
      preferHighQuality
    />
  );
  const image = screen.queryByAltText("Artwork");
  expect(image?.getAttribute("src")).not.toBe(src);
  if (image) {
    expect(image).toHaveAttribute("data-unoptimized", "true");
    expect(image).not.toHaveAttribute("data-quality");
  }
});

it("tries only bounded previews and reports exhaustion once", () => {
  const onError = jest.fn();
  render(
    <DropImagePreview
      originalSrc={original}
      imageScale={ImageScale.AUTOx1080}
      alt="Artwork"
      fill
      onError={onError}
    />
  );
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();
  expect(screen.getByAltText("Artwork")).toHaveAttribute(
    "src",
    preview("AUTOx1080")
  );
  fireEvent.error(screen.getByAltText("Artwork"));
  expect(screen.getByAltText("Artwork")).toHaveAttribute(
    "src",
    preview("AUTOx450")
  );
  expect(onError).not.toHaveBeenCalled();
  fireEvent.error(screen.getByAltText("Artwork"));
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toBe(status);
  expect(status).toHaveTextContent("Preview unavailable");
  expect(onError).toHaveBeenCalledTimes(1);
});

it("counts repeated errors from the same rendered preview only once", () => {
  const onError = jest.fn();
  render(
    <DropImagePreview
      originalSrc={original}
      imageScale={ImageScale.AUTOx1080}
      alt="Artwork"
      fill
      onError={onError}
    />
  );
  const failTwice = () => {
    const image = screen.getByAltText("Artwork");
    act(() => {
      fireEvent.error(image);
      fireEvent.error(image);
    });
  };
  failTwice();
  expect(screen.getByAltText("Artwork")).toHaveAttribute(
    "src",
    preview("AUTOx450")
  );
  expect(onError).not.toHaveBeenCalled();
  failTwice();
  expect(onError).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

it.each([
  "http://unknown.example/huge.jpg",
  "https://localhost/private.png",
  "data:image/png;base64,AAAA",
])("does not fetch unbounded source %s", (src) => {
  render(
    <DropImagePreview
      originalSrc={src}
      imageScale={ImageScale.AUTOx450}
      alt="Artwork"
      fill
    />
  );
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Preview unavailable");
});

it("resets failed previews when the gallery source changes", () => {
  const { rerender } = render(
    <DropImagePreview
      originalSrc={original}
      imageScale={ImageScale.AUTOx450}
      alt="Artwork"
      fill
    />
  );
  fireEvent.error(screen.getByAltText("Artwork"));
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  rerender(
    <DropImagePreview
      originalSrc={original.replace("file.jpg", "next.gif")}
      imageScale={ImageScale.AUTOx450}
      alt="Artwork"
      fill
    />
  );
  expect(screen.getByAltText("Artwork")).toHaveAttribute(
    "src",
    preview("AUTOx450_gifv2").replace("file.jpg", "next.gif")
  );
});

it.each([
  "https://external.example/image.jpg",
  "ipfs://artwork/image.gif",
  original.replace("jpg", "svg"),
])(
  "uses a server-generated preview for %s instead of hiding the image or loading its original",
  (src) => {
    render(
      <DropImagePreview
        originalSrc={src}
        imageScale={ImageScale.AUTOx450}
        alt="Artwork"
        fill
      />
    );
    const imageSrc = screen.getByAltText("Artwork").getAttribute("src")!;
    expect(imageSrc).toMatch(/^\/api\/og-metadata\/image\?/);
    const query = new URL(imageSrc, "https://6529.io").searchParams;
    expect(query.get("url")).toBe(
      src.replace("ipfs://", "https://gateway.example/")
    );
    expect(query.get("w")).toBe("800");
    fireEvent.error(screen.getByAltText("Artwork"));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  }
);

it("tries both animated sizes and the original upload before showing a still", () => {
  const gif = original.replace("file.jpg", "artwork.gif");
  render(
    <DropImagePreview
      originalSrc={gif}
      imageScale={ImageScale.AUTOx1080}
      alt="GIF"
      fill
    />
  );
  expect(screen.getByAltText("GIF")).toHaveAttribute(
    "src",
    gif.replace("artwork.gif", "AUTOx1080_gifv2/artwork.gif")
  );
  fireEvent.error(screen.getByAltText("GIF"));
  expect(screen.getByAltText("GIF")).toHaveAttribute(
    "src",
    gif.replace("artwork.gif", "AUTOx450_gifv2/artwork.gif")
  );
  fireEvent.error(screen.getByAltText("GIF"));
  expect(screen.getByAltText("GIF")).toHaveAttribute("src", gif);
  expect(screen.getByAltText("GIF")).toHaveAttribute(
    "data-unoptimized",
    "true"
  );
  fireEvent.error(screen.getByAltText("GIF"));
  expect(screen.getByAltText("GIF")).toHaveAttribute(
    "src",
    gif.replace("artwork.gif", "AUTOx1080/artwork.gif")
  );
});

it.each([true, false])(
  "reports the first visible GIF rendition once even when animation success is %s",
  (animationAvailable) => {
    const onLoad = jest.fn();
    const onError = jest.fn();
    const onAnimatedPreviewUnavailable = jest.fn();
    render(
      <DropImagePreview
        originalSrc={original.replace("file.jpg", "artwork.gif")}
        imageScale={ImageScale.AUTOx600}
        alt="Artwork"
        fill
        preferGifPoster
        onLoad={onLoad}
        onError={onError}
        onAnimatedPreviewUnavailable={onAnimatedPreviewUnavailable}
      />
    );

    const poster = screen.getByAltText("Artwork");
    fireEvent.load(poster);
    expect(onAnimatedPreviewUnavailable).not.toHaveBeenCalled();
    const animation = screen.getByAltText("");
    if (animationAvailable) {
      fireEvent.load(animation);
      expect(screen.getByAltText("Artwork")).toBe(animation);
      expect(onAnimatedPreviewUnavailable).not.toHaveBeenCalled();
    } else {
      fireEvent.error(animation);
      fireEvent.error(animation);
      expect(screen.getByAltText("Artwork")).toBe(poster);
      expect(onAnimatedPreviewUnavailable).toHaveBeenCalledTimes(1);
    }
    expect(onLoad).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  }
);

it("keeps the poster visible when a restarted animation is pending or fails", () => {
  const props = {
    originalSrc: original.replace("file.jpg", "artwork.gif"),
    imageScale: ImageScale.AUTOx600,
    alt: "Artwork",
    preferGifPoster: true,
  };
  const { rerender } = render(<DropImagePreview {...props} />);
  const poster = screen.getByAltText("Artwork");
  fireEvent.load(poster);
  const firstAnimation = screen.getByAltText("");
  fireEvent.load(firstAnimation);
  expect(screen.getByAltText("Artwork")).toBe(firstAnimation);

  setReducedMotion(true);
  rerender(<DropImagePreview {...props} />);
  expect(screen.getByAltText("Artwork")).toBe(poster);
  expect(firstAnimation).not.toBeInTheDocument();

  setReducedMotion(false);
  rerender(<DropImagePreview {...props} />);
  const restartedAnimation = screen.getByAltText("");
  expect(restartedAnimation).not.toBe(firstAnimation);
  expect(screen.getByAltText("Artwork")).toBe(poster);
  fireEvent.error(restartedAnimation);
  fireEvent.error(restartedAnimation);
  expect(screen.getByAltText("Artwork")).toBe(poster);
});

it("reports an unavailable preview when reduced motion removes its only rendition", () => {
  const onError = jest.fn();
  const onLoad = jest.fn();
  const props = {
    originalSrc: original.replace("file.jpg", "artwork.gif"),
    imageScale: ImageScale.AUTOx600,
    alt: "Artwork",
    preferGifPoster: true,
    onError,
    onLoad,
  };
  const { rerender } = render(<DropImagePreview {...props} />);
  const poster = screen.getByAltText("Artwork");
  fireEvent.error(poster);
  fireEvent.error(poster);
  fireEvent.load(screen.getByAltText(""));
  expect(screen.getByAltText("Artwork")).toBeVisible();
  expect(onLoad).toHaveBeenCalledTimes(1);

  setReducedMotion(true);
  rerender(<DropImagePreview {...props} />);
  expect(screen.queryByAltText("Artwork")).not.toBeInTheDocument();
  expect(onError).toHaveBeenCalledTimes(1);

  setReducedMotion(false);
  rerender(<DropImagePreview {...props} />);
  fireEvent.load(screen.getByAltText(""));
  expect(screen.getByAltText("Artwork")).toBeVisible();
  expect(onLoad).toHaveBeenCalledTimes(2);
});

it("keeps non-upload GIFs on bounded preview URLs", () => {
  const gif = original.replace("/drops/", "/images/").replace(".jpg", ".gif");
  expect(getDropImagePreviewSources(gif, ImageScale.AUTOx450)).toEqual([
    gif.replace("file.gif", "AUTOx450_gifv2/file.gif"),
    gif.replace("file.gif", "AUTOx450/file.gif"),
  ]);
  expect(
    getDropImagePreviewSources(gif, ImageScale.AUTOx1080, {
      preferAnimation: true,
      allowOriginalGif: false,
    })
  ).toEqual([
    gif.replace("file.gif", "AUTOx1080_gifv2/file.gif"),
    gif.replace("file.gif", "AUTOx450_gifv2/file.gif"),
    gif.replace("file.gif", "AUTOx1080/file.gif"),
    gif.replace("file.gif", "AUTOx450/file.gif"),
  ]);
});

it("reports unavailable animated previews once across legacy load and error events", () => {
  const gif = original.replace("file.jpg", "artwork.gif");
  const onAnimatedPreviewUnavailable = jest.fn();
  const { rerender } = render(
    <DropImagePreview
      originalSrc={gif}
      imageScale={ImageScale.AUTOx1080}
      alt="GIF"
      fill
      onAnimatedPreviewUnavailable={onAnimatedPreviewUnavailable}
    />
  );
  const image = screen.getByAltText("GIF");
  fireEvent.error(image);
  expect(image).toHaveAttribute(
    "src",
    gif.replace("artwork.gif", "AUTOx450_gifv2/artwork.gif")
  );
  fireEvent.load(image);
  expect(onAnimatedPreviewUnavailable).not.toHaveBeenCalled();
  fireEvent.error(image);
  expect(image).toHaveAttribute(
    "src",
    gif.replace("artwork.gif", "AUTOx1080/artwork.gif")
  );
  expect(onAnimatedPreviewUnavailable).toHaveBeenCalledTimes(1);
  fireEvent.load(image);
  fireEvent.error(image);
  fireEvent.load(image);
  fireEvent.error(image);
  expect(onAnimatedPreviewUnavailable).toHaveBeenCalledTimes(1);
  rerender(
    <DropImagePreview
      originalSrc={gif.replace("artwork", "next")}
      imageScale={ImageScale.AUTOx1080}
      alt="GIF"
      fill
      onAnimatedPreviewUnavailable={onAnimatedPreviewUnavailable}
    />
  );
  fireEvent.error(screen.getByAltText("GIF"));
  fireEvent.error(screen.getByAltText("GIF"));
  expect(onAnimatedPreviewUnavailable).toHaveBeenCalledTimes(2);
});

it("reports an unverified external GIF preview once without claiming it is static", () => {
  const onAnimatedPreviewUnavailable = jest.fn();
  render(
    <DropImagePreview
      originalSrc="https://external.example/art.gif"
      imageScale={ImageScale.AUTOx1080}
      alt="GIF"
      fill
      onAnimatedPreviewUnavailable={onAnimatedPreviewUnavailable}
    />
  );
  fireEvent.load(screen.getByAltText("GIF"));
  fireEvent.load(screen.getByAltText("GIF"));
  fireEvent.error(screen.getByAltText("GIF"));
  expect(onAnimatedPreviewUnavailable).toHaveBeenCalledTimes(1);
});

it("reports a missing GIF preview once across strict effects and rerenders", () => {
  const onUnavailable = jest.fn();
  const view = (src: string) => (
    <StrictMode>
      <DropImagePreview
        originalSrc={src}
        imageScale={ImageScale.AUTOx1080}
        alt="GIF"
        onAnimatedPreviewUnavailable={() => onUnavailable()}
      />
    </StrictMode>
  );
  const src = "http://external.example/art.gif";
  const { rerender } = render(view(src));
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(onUnavailable).toHaveBeenCalledTimes(1);
  rerender(view(src));
  expect(onUnavailable).toHaveBeenCalledTimes(1);
  rerender(view(src.replace("art.gif", "next.gif")));
  expect(onUnavailable).toHaveBeenCalledTimes(2);
  rerender(view(src.replace("art.gif", "still.jpg")));
  expect(onUnavailable).toHaveBeenCalledTimes(2);
});

it("renders only the opted-in local raster preview without a proxy request", () => {
  const src = "data:image/png;base64,AAAA";
  const { rerender } = render(
    <LocalImagePreviewContext.Provider value={src}>
      <DropImagePreview
        originalSrc={src}
        imageScale={ImageScale.AUTOx450}
        alt="Draft"
        fill
      />
    </LocalImagePreviewContext.Provider>
  );
  expect(screen.getByAltText("Draft")).toHaveAttribute("src", src);
  expect(screen.getByAltText("Draft")).toHaveAttribute(
    "data-unoptimized",
    "true"
  );
  rerender(
    <LocalImagePreviewContext.Provider value={src}>
      <DropImagePreview
        originalSrc="data:image/png;base64,BBBB"
        imageScale={ImageScale.AUTOx450}
        alt="Draft"
        fill
      />
    </LocalImagePreviewContext.Provider>
  );
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

it.each(["data:image/svg+xml;base64,AAAA", "https://localhost/private.png"])(
  "does not opt non-raster or remote sources into local previews: %s",
  (src) => {
    render(
      <LocalImagePreviewContext.Provider value={src}>
        <DropImagePreview
          originalSrc={src}
          imageScale={ImageScale.AUTOx450}
          alt="Draft"
          fill
        />
      </LocalImagePreviewContext.Provider>
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  }
);

describe("guarded proxy preview URLs", () => {
  const proxy = (params: Record<string, string>) =>
    `/api/og-metadata/image?${new URLSearchParams(params).toString()}`;

  it("keeps an external source URL byte-for-byte when there is no retry", () => {
    const src = "https://cdn.example.com/a.gif?v=1";
    expect(getDropImagePreviewSources(src, ImageScale.AUTOx450)).toEqual([
      proxy({ url: src, animated: "1", w: "800" }),
    ]);
  });

  it("moves the retry marker from the source URL onto the proxy URL", () => {
    expect(
      getDropImagePreviewSources(
        "https://cdn.example.com/a.gif?v=1&drop_media_retry=3",
        ImageScale.AUTOx1080
      )
    ).toEqual([
      proxy({
        url: "https://cdn.example.com/a.gif?v=1",
        animated: "1",
        w: "1200",
        drop_media_retry: "3",
      }),
    ]);
  });

  it("builds proxied MP4 and still URLs only for Giphy GIF renditions", () => {
    expect(
      getGiphyVideoPreviewSources(
        "https://media2.giphy.com/media/abc123/200w.gif?cid=1"
      )
    ).toEqual({
      videoSrc: proxy({
        url: "https://media2.giphy.com/media/abc123/200w.mp4",
        format: "mp4",
      }),
      posterSrc: proxy({
        url: "https://media2.giphy.com/media/abc123/480w_s.jpg",
        w: "800",
      }),
    });
    expect(
      getGiphyVideoPreviewSources(
        "https://cdn.example.com/media/abc123/giphy.gif"
      )
    ).toBeNull();
  });
});
