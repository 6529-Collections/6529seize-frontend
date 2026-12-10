import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createElement, forwardRef, type ComponentProps } from "react";
import WaveDropPartContentMediaImage from "@/components/waves/drops/WaveDropPartContentMediaImage";
import useCapacitor from "@/hooks/useCapacitor";

type MockNextImageProps = ComponentProps<"img"> & {
  readonly fill?: boolean | undefined;
  readonly unoptimized?: boolean | undefined;
};

jest.mock("next/image", () => ({
  __esModule: true,
  default: forwardRef<HTMLImageElement, MockNextImageProps>(
    // eslint-disable-next-line react/display-name
    ({ fill: _fill, unoptimized: _unoptimized, alt, ...rest }, ref) =>
      createElement("img", { ...rest, ref, alt: alt ?? "" })
  ),
}));

jest.mock("@/helpers/image.helpers", () => ({
  getScaledImageUri: (src: string) => {
    const [path, query] = src.split("?");
    return `${path}?scale=auto${query ? `&${query}` : ""}`;
  },
  ImageScale: { AUTOx450: "AUTOx450", AUTOx1080: "AUTOx1080" },
}));

jest.mock("@/helpers/Helpers", () => ({
  fullScreenSupported: () => true,
}));

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: jest.fn(() => ({ isCapacitor: false })),
}));

beforeEach(() => {
  (useCapacitor as jest.Mock).mockReturnValue({ isCapacitor: false });

  (globalThis as any).ResizeObserver = class {
    observe() {
      return undefined;
    }
    disconnect() {
      return undefined;
    }
  };
});

afterEach(() => {
  jest.useRealTimers();
});

const failCurrentPreview = () => {
  fireEvent.error(screen.getByAltText("Drop media"));
};

describe("WaveDropPartContentMediaImage", () => {
  it("shows a GIF loading placeholder until ready and resets it for another source", () => {
    const { rerender } = render(
      <WaveDropPartContentMediaImage src="https://example.com/first.gif" />
    );
    const loader = screen.getByRole("status", { name: "Loading image" });
    expect(loader).toBeInTheDocument();
    expect(loader).toHaveClass(
      "tw-pointer-events-none",
      "tw-left-0",
      "tw-top-0",
      "tw-w-64",
      "tw-max-w-full",
      "tw-max-h-64"
    );
    expect(loader.querySelector('[aria-hidden="true"]')).toHaveClass(
      "motion-safe:tw-animate-pulse"
    );
    fireEvent.load(screen.getByAltText("Drop media"));
    expect(
      screen.queryByRole("status", { name: "Loading image" })
    ).not.toBeInTheDocument();
    rerender(
      <WaveDropPartContentMediaImage src="https://example.com/second.GIF?version=2" />
    );
    expect(
      screen.getByRole("status", { name: "Loading image" })
    ).toBeInTheDocument();
  });

  it("does not add a GIF placeholder to static images", () => {
    const { container } = render(
      <WaveDropPartContentMediaImage src="https://example.com/still.png" />
    );
    expect(container.querySelector("output")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Loading image");
  });

  it("uses the existing processing state between GIF retry attempts", () => {
    jest.useFakeTimers();
    const { container } = render(
      <WaveDropPartContentMediaImage
        src="https://example.com/failure.gif"
        fillContainer
      />
    );
    fireEvent.error(screen.getByAltText("Drop media"));
    expect(container.querySelector("output")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Loading image");
    expect(screen.getByText("Processing image")).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(11_000);
    });
    expect(
      screen.getByRole("status", { name: "Loading image" })
    ).toBeInTheDocument();
    fireEvent.load(screen.getByAltText("Drop media"));
    expect(
      screen.queryByRole("status", { name: "Loading image" })
    ).not.toBeInTheDocument();
  });

  it("fills a reserved-height media container without natural aspect sizing", () => {
    const { container } = render(
      <WaveDropPartContentMediaImage
        src="https://example.com/path/image.png"
        fillContainer
      />
    );

    const outer = container.firstElementChild;
    const button = screen.getByRole("button", { name: /open drop media/i });
    const imageWrapper = container.querySelector("span");

    expect(outer).toHaveClass("tw-h-full");
    expect(button).toHaveClass("tw-absolute", "tw-inset-0");
    expect(imageWrapper).toHaveClass("tw-h-full", "tw-w-full");
    expect(imageWrapper).not.toHaveStyle({ maxHeight: "16rem" });
  });

  it("reserves a natural image frame before the image dimensions are known", () => {
    const { container } = render(
      <WaveDropPartContentMediaImage src="https://example.com/path/image.png" />
    );

    const image = screen.getByAltText("Drop media");
    const imageWrapper = image.parentElement;
    const outer = container.firstElementChild;

    expect(outer).not.toHaveClass("tw-h-full");
    expect(imageWrapper).toHaveClass(
      "tw-min-h-40",
      "tw-rounded-xl",
      "tw-bg-iron-900/40"
    );
    expect(imageWrapper?.getAttribute("style")).toContain(
      "aspect-ratio: 16 / 9"
    );
    expect(imageWrapper?.getAttribute("style")).toContain("max-height: 16rem");
  });

  it("opens and closes the image modal", async () => {
    render(
      <WaveDropPartContentMediaImage src="https://example.com/path/image.png" />
    );

    fireEvent.click(screen.getByRole("button", { name: /open drop media/i }));
    expect(
      await screen.findByAltText("Expanded image preview")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("modal-backdrop"));
    expect(
      screen.queryByAltText("Expanded image preview")
    ).not.toBeInTheDocument();
  });

  it("hides native fullscreen in Capacitor", () => {
    (useCapacitor as jest.Mock).mockReturnValue({ isCapacitor: true });
    const requestFullscreen = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(HTMLImageElement.prototype, "requestFullscreen", {
      configurable: true,
      value: requestFullscreen,
    });

    render(
      <WaveDropPartContentMediaImage src="https://example.com/path/image.png" />
    );

    expect(
      screen.queryByRole("button", { name: /full screen/i })
    ).not.toBeInTheDocument();

    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it("keeps desktop-hover actions mounted when image bounds are unmeasured", () => {
    render(
      <WaveDropPartContentMediaImage src="https://example.com/path/image.png" />
    );

    fireEvent.load(screen.getByAltText("Drop media"));

    expect(
      screen.getByRole("button", { name: "Download media" })
    ).toBeInTheDocument();
  });

  it("auto-retries transient image load failures before showing manual retry", async () => {
    jest.useFakeTimers();

    render(
      <WaveDropPartContentMediaImage src="https://example.com/path/image.png" />
    );

    const image = screen.getByAltText("Drop media");
    expect(image).toHaveAttribute(
      "src",
      "https://example.com/path/image.png?scale=auto"
    );

    failCurrentPreview();

    expect(screen.getByText("Processing image")).toBeInTheDocument();
    expect(screen.queryByText("Preview unavailable")).not.toBeInTheDocument();

    act(() => jest.advanceTimersByTime(10_000));
    expect(screen.getByText("Processing image")).toBeInTheDocument();
    expect(screen.queryByAltText("Drop media")).not.toBeInTheDocument();
    act(() => jest.advanceTimersByTime(1_000));

    await waitFor(() => {
      expect(screen.getByAltText("Drop media")).toHaveAttribute(
        "src",
        "https://example.com/path/image.png?scale=auto&drop_media_retry=1"
      );
    });
  });

  it("shows manual retry after auto-retries are exhausted", async () => {
    jest.useFakeTimers();

    render(
      <WaveDropPartContentMediaImage src="https://example.com/path/image.png" />
    );

    for (let retryAttempt = 1; retryAttempt <= 6; retryAttempt++) {
      failCurrentPreview();

      expect(screen.getByText("Processing image")).toBeInTheDocument();

      act(() => {
        jest.advanceTimersByTime(11_000);
      });

      await waitFor(() => {
        expect(screen.getByAltText("Drop media")).toHaveAttribute(
          "src",
          `https://example.com/path/image.png?scale=auto&drop_media_retry=${retryAttempt}`
        );
      });
    }

    failCurrentPreview();

    expect(screen.getByRole("status")).toHaveTextContent("Preview unavailable");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.getByAltText("Drop media")).toHaveAttribute(
        "src",
        "https://example.com/path/image.png?scale=auto&drop_media_retry=7"
      );
    });
  });
});

it("uses the zoom cursor for the expandable wave image", () => {
  render(<WaveDropPartContentMediaImage src="https://example.com/photo.png" />);
  expect(screen.getByRole("button", { name: "Open drop media" })).toHaveClass(
    "tw-cursor-zoom-in"
  );
});
