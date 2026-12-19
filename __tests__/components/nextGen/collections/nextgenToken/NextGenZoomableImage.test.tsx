import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import NextGenZoomableImage, {
  MIN_ZOOM_SCALE,
} from "@/components/nextGen/collections/nextgenToken/NextGenZoomableImage";
import useIsMobileDevice from "@/hooks/isMobileDevice";
import useIsMobileScreen from "@/hooks/isMobileScreen";

jest.mock("next/image", () => ({
  __esModule: true,
  default: React.forwardRef((props: any, ref) => (
    <img ref={ref} data-testid="img" {...props} />
  )),
}));

jest.mock("@/hooks/isMobileDevice");
jest.mock("@/hooks/isMobileScreen");

jest.mock(
  "@/components/nextGen/collections/nextgenToken/NextGenTokenImage",
  () => ({
    get8KUrl: jest.fn(() => "8k"),
    get16KUrl: jest.fn(() => "16k"),
  })
);

jest.mock("@/components/dotLoader/DotLoader", () => () => (
  <div data-testid="loader" />
));

describe("NextGenZoomableImage", () => {
  const token = { id: 1, name: "Token" } as any;

  it("uses 8k url on mobile devices and 16k otherwise", () => {
    (useIsMobileDevice as jest.Mock).mockReturnValueOnce(true);
    (useIsMobileScreen as jest.Mock).mockReturnValue(false);
    const setZoomScale = jest.fn();
    const onImageLoaded = jest.fn();
    render(
      <NextGenZoomableImage
        token={token}
        zoom_scale={1}
        setZoomScale={setZoomScale}
        maintain_aspect_ratio={false}
        onImageLoaded={onImageLoaded}
      />
    );
    expect(screen.getByTestId("img")).toHaveAttribute("src", "8k");

    (useIsMobileDevice as jest.Mock).mockReturnValueOnce(false);
    render(
      <NextGenZoomableImage
        token={token}
        zoom_scale={1}
        setZoomScale={setZoomScale}
        maintain_aspect_ratio={false}
        onImageLoaded={onImageLoaded}
      />
    );
    expect(screen.getAllByTestId("img")[1]).toHaveAttribute("src", "16k");
  });

  it("handles wheel zoom events", () => {
    (useIsMobileDevice as jest.Mock).mockReturnValue(false);
    (useIsMobileScreen as jest.Mock).mockReturnValue(false);
    const setZoomScale = jest.fn();
    const onImageLoaded = jest.fn();
    render(
      <NextGenZoomableImage
        token={token}
        zoom_scale={5}
        setZoomScale={setZoomScale}
        maintain_aspect_ratio={false}
        onImageLoaded={onImageLoaded}
      />
    );
    const img = screen.getByTestId("img");
    const viewport = screen.getByTestId("zoom-viewport");
    Object.defineProperty(viewport, "getBoundingClientRect", {
      value: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    });
    fireEvent.wheel(img, { deltaY: -1, clientX: 50, clientY: 60 });
    expect(setZoomScale).toHaveBeenCalledWith(4);
    expect(screen.getByTestId("zoom-canvas")).toHaveClass(
      "tw-h-[500%]",
      "tw-w-[500%]"
    );
    expect(img).toHaveClass("tw-cursor-grab");
    expect(img).not.toHaveAttribute("style");
  });

  it("ends a cancelled touch pan and starts the next pan at the new finger", () => {
    jest.mocked(useIsMobileDevice).mockReturnValue(true);
    jest.mocked(useIsMobileScreen).mockReturnValue(true);
    render(
      <NextGenZoomableImage
        token={token}
        zoom_scale={2}
        setZoomScale={jest.fn()}
        maintain_aspect_ratio={false}
        onImageLoaded={jest.fn()}
      />
    );
    const image = screen.getByTestId("img");
    const viewport = screen.getByTestId("zoom-viewport");
    const at = (clientX: number, clientY: number) => ({
      touches: [{ clientX, clientY }],
    });

    fireEvent.touchStart(image, at(50, 50));
    fireEvent.touchMove(image, at(40, 30));
    expect(image).toHaveClass("tw-cursor-grabbing");
    expect(viewport).toMatchObject({ scrollLeft: 10, scrollTop: 20 });

    fireEvent.touchCancel(image);
    expect(image).toHaveClass("tw-cursor-grab");
    fireEvent.touchMove(image, at(10, 10));
    expect(viewport).toMatchObject({ scrollLeft: 10, scrollTop: 20 });

    fireEvent.touchStart(image, at(80, 90));
    fireEvent.touchMove(image, at(60, 80));
    fireEvent.touchEnd(image);
    expect(viewport).toMatchObject({ scrollLeft: 30, scrollTop: 30 });
    expect(image).toHaveClass("tw-cursor-grab");
  });

  it("runs image load workflow", () => {
    jest.useFakeTimers();
    (useIsMobileDevice as jest.Mock).mockReturnValue(false);
    (useIsMobileScreen as jest.Mock).mockReturnValue(false);
    const setZoomScale = jest.fn();
    const onImageLoaded = jest.fn();
    render(
      <NextGenZoomableImage
        token={token}
        zoom_scale={2}
        setZoomScale={setZoomScale}
        maintain_aspect_ratio={false}
        onImageLoaded={onImageLoaded}
      />
    );
    const img = screen.getByTestId("img");
    fireEvent.load(img);
    expect(setZoomScale).toHaveBeenCalledWith(MIN_ZOOM_SCALE + 1);
    jest.advanceTimersByTime(8000);
    expect(setZoomScale).toHaveBeenCalledWith(MIN_ZOOM_SCALE);
    jest.advanceTimersByTime(5000);
    expect(onImageLoaded).toHaveBeenCalled();
    jest.useRealTimers();
  });
});
