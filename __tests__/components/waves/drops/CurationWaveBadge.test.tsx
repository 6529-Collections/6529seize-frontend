import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { CurationWaveBadge } from "@/components/waves/drops/CurationWaveBadge";

jest.mock("@/hooks/isMobileDevice", () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));

jest.mock("@/helpers/image.helpers", () => ({
  ImageScale: {
    W_AUTO_H_50: "AUTOx50",
  },
  getScaledImageUri: (url: string) => `scaled:${url}`,
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: ({ src, alt, onError }: any) => (
    <img data-testid="wave-image" src={src} alt={alt} onError={onError} />
  ),
}));

jest.mock("@fortawesome/react-fontawesome", () => ({
  FontAwesomeIcon: () => <span data-testid="wave-fallback-icon" />,
}));

jest.mock("react-tooltip", () => ({
  Tooltip: ({ children, id, isOpen }: any) => (
    <div data-testid="tooltip" id={id} data-open={String(isOpen)}>
      {children}
    </div>
  ),
}));

jest.mock("@/components/waves/drops/CurationWavePreviewCard", () => ({
  CurationWavePreviewCard: () => <div>Wave preview</div>,
}));

describe("CurationWaveBadge", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("refreshes scroll and resize geometry only while the hover preview is open", () => {
    jest.useFakeTimers();
    const { unmount } = render(
      <CurationWaveBadge waveId="wave-1" waveName="Profile Wave" />
    );
    const badge = screen.getByRole("button", { name: "Open Profile Wave" });
    const measure = jest.spyOn(badge, "getBoundingClientRect");

    fireEvent.scroll(globalThis.window);
    fireEvent.resize(globalThis.window);
    act(() => jest.advanceTimersByTime(32));
    expect(measure).not.toHaveBeenCalled();

    fireEvent.mouseEnter(badge);
    act(() => jest.advanceTimersByTime(500));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(32));
    measure.mockClear();
    fireEvent.scroll(globalThis.window);
    act(() => jest.advanceTimersByTime(32));
    expect(measure).toHaveBeenCalled();
    measure.mockClear();
    fireEvent.resize(globalThis.window);
    act(() => jest.advanceTimersByTime(32));
    expect(measure).toHaveBeenCalled();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    measure.mockClear();
    fireEvent.scroll(globalThis.window);
    fireEvent.resize(globalThis.window);
    act(() => jest.advanceTimersByTime(32));
    expect(measure).not.toHaveBeenCalled();
    unmount();
  });

  it("renders the wave image and tooltip copy from the wave name", () => {
    const onBadgeClick = jest.fn();

    render(
      <CurationWaveBadge
        waveId="wave-1"
        waveName="Profile Wave"
        wavePfp="https://example.com/wave.png"
        onBadgeClick={onBadgeClick}
      />
    );

    expect(screen.getByRole("button")).toHaveAttribute(
      "aria-label",
      "Open Profile Wave"
    );
    expect(screen.getByTestId("wave-image")).toHaveAttribute(
      "src",
      "scaled:https://example.com/wave.png"
    );
    expect(screen.getByRole("button")).toHaveAttribute(
      "data-tooltip-id",
      "wave-creator-badge"
    );

    fireEvent.click(screen.getByRole("button"));

    expect(onBadgeClick).toHaveBeenCalledTimes(1);
  });

  it("falls back to featured wave copy and a wave icon without an image", () => {
    render(<CurationWaveBadge waveId="wave-1" />);

    expect(screen.getByRole("button")).toHaveAttribute(
      "aria-label",
      "Open featured wave"
    );
    expect(screen.queryByTestId("wave-image")).toBeNull();
    expect(screen.getByTestId("wave-fallback-icon")).toBeInTheDocument();
  });

  it("falls back to a wave icon when the image fails to load", () => {
    render(
      <CurationWaveBadge
        waveId="wave-1"
        waveName="Profile Wave"
        wavePfp="https://example.com/wave.png"
      />
    );

    fireEvent.error(screen.getByTestId("wave-image"));

    expect(screen.queryByTestId("wave-image")).toBeNull();
    expect(screen.getByTestId("wave-fallback-icon")).toBeInTheDocument();
    expect(screen.getByRole("button")).toHaveAttribute(
      "aria-label",
      "Open Profile Wave"
    );
  });
});
