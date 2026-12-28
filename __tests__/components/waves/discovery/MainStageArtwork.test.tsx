import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ImgHTMLAttributes, ReactNode } from "react";
import { MainStageArtwork } from "@/components/waves/discovery/MainStageArtwork";
import { PROD_MEDIA_ORIGIN } from "@/lib/media/first-party-media";

const mockNextMint = jest.fn();
const mockSettings = jest.fn();
const mockImageRender = jest.fn();
jest.mock("@/hooks/useNextMintDrop", () => ({
  useNextMintDrop: (options: unknown) => mockNextMint(options),
}));
jest.mock("@/contexts/SeizeSettingsContext", () => ({
  useSeizeSettings: () => mockSettings(),
}));
jest.mock("next/image", () => ({
  __esModule: true,
  default: ({
    src,
    className,
    alt,
    onLoad,
    onError,
  }: ImgHTMLAttributes<HTMLImageElement>) => {
    mockImageRender(src);
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className={className}
        alt={alt ?? ""}
        src={src}
        onLoad={onLoad}
        onError={onError}
      />
    );
  },
}));
jest.mock("@/components/mobile-wrapper-dialog/MobileWrapperDialog", () => ({
  __esModule: true,
  default: ({
    isOpen,
    title,
    children,
    onClose,
  }: {
    isOpen: boolean;
    title: string;
    children: ReactNode;
    onClose: () => void;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label={title}>
        <button type="button" onClick={onClose}>
          Close
        </button>
        {children}
      </div>
    ) : null,
}));

const main = {
  id: "main",
  picture: PROD_MEDIA_ORIGIN + "/waves/main.jpg",
  isPrivate: false,
  isDirectMessage: false,
};
const cover = <span>Wave cover</span>;
const settings = { isLoaded: true, seizeSettings: { memes_wave_id: main.id } };
const winner = {
  waveId: main.id,
  decisionsUpdatedAt: Date.now(),
  nextDecisionTime: null,
  nextMintTitle: "Original artwork",
  nextMint: {
    author: { handle: "Artist" },
    parts: [
      {
        media: [
          { url: PROD_MEDIA_ORIGIN + "/drops/art.png", mime_type: "image/png" },
        ],
      },
    ],
  },
};

beforeEach(() => {
  sessionStorage.clear();
  mockImageRender.mockClear();
  winner.decisionsUpdatedAt = Date.now();
  mockNextMint.mockReset().mockReturnValue(winner);
  mockSettings.mockReset().mockReturnValue(settings);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  sessionStorage.clear();
});

function showWinner(wave = main) {
  const view = render(<MainStageArtwork wave={wave} fallback={cover} />);
  fireEvent.load(screen.getByRole("presentation"));
  view.unmount();
  mockNextMint.mockReturnValue({
    waveId: main.id,
    decisionsUpdatedAt: null,
    nextMint: null,
  });
}

const grid = <MainStageArtwork wave={main} fallback={cover} cacheOnly />;

it("shortens the saved lifetime when the schedule arrives after the image without rendering it again", () => {
  const now = winner.decisionsUpdatedAt;
  const clock = jest.spyOn(Date, "now").mockReturnValue(now);
  const artwork = () => <MainStageArtwork wave={main} fallback={cover} />;
  const view = render(artwork());
  fireEvent.load(screen.getByRole("presentation"));
  mockImageRender.mockClear();
  mockNextMint.mockReturnValue({
    ...winner,
    nextMint: { ...winner.nextMint },
    nextDecisionTime: now + 30_000,
  });
  view.rerender(artwork());
  expect(mockImageRender).not.toHaveBeenCalled();
  view.unmount();
  mockNextMint.mockReturnValue({ waveId: main.id, decisionsUpdatedAt: null });
  clock.mockReturnValue(now + 29_999);
  const restored = render(grid);
  expect(screen.getByRole("presentation")).toBeInTheDocument();
  restored.unmount();
  clock.mockReturnValue(now + 30_000);
  render(grid);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
});

it("does not renew the lifetime of an in-memory winner on tab changes", () => {
  const now = winner.decisionsUpdatedAt;
  const clock = jest.spyOn(Date, "now").mockReturnValue(now + 14 * 60_000);
  const view = render(grid);
  fireEvent.load(screen.getByRole("presentation"));
  view.unmount();
  clock.mockReturnValue(now + 15 * 60_000);
  const expired = render(grid);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
  expired.unmount();
  mockNextMint.mockReturnValue({ waveId: main.id, decisionsUpdatedAt: null });
  render(grid);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
});

it("expires restored artwork while the tab stays open", () => {
  jest.useFakeTimers({ now: winner.decisionsUpdatedAt });
  mockNextMint.mockReturnValue({
    ...winner,
    nextDecisionTime: winner.decisionsUpdatedAt + 30_000,
  });
  showWinner();
  render(grid);
  fireEvent.load(screen.getByRole("presentation"));
  act(() => jest.advanceTimersByTime(30_000));
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
});

it.each([true, false])(
  "keeps the open dialog and its focus target through expiry (cacheOnly=%s)",
  (cacheOnly) => {
    jest.useFakeTimers({ now: winner.decisionsUpdatedAt });
    mockNextMint.mockReturnValue({
      ...winner,
      nextDecisionTime: winner.decisionsUpdatedAt + 30_000,
    });
    render(
      <MainStageArtwork wave={main} fallback={cover} cacheOnly={cacheOnly} />
    );
    fireEvent.load(screen.getByRole("presentation"));
    const trigger = screen.getByRole("button", { name: "Open preview image" });
    fireEvent.click(trigger);
    const close = screen.getByRole("button", { name: "Close" });
    act(() => close.focus());
    act(() => jest.advanceTimersByTime(30_000));
    expect(close).toHaveFocus();
    expect(screen.getByText("Wave cover")).toBeInTheDocument();
    expect(sessionStorage.getItem("6529:discover:main-stage:v1")).toBeNull();
    fireEvent.click(close);
    // The real dialog restores focus to its opener after the transition.
    act(() => trigger.focus());
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(trigger);
    expect(screen.queryByRole("dialog")).toBeNull();
    jest.spyOn(document, "hasFocus").mockReturnValue(false);
    fireEvent.blur(trigger, { relatedTarget: null });
    expect(trigger).toBeInTheDocument();
    fireEvent.blur(trigger, { relatedTarget: document.body });
    expect(trigger).not.toBeInTheDocument();
  }
);

it("restores a loaded public winner and credits on desktop without fetching", () => {
  showWinner();
  render(grid);
  expect(mockNextMint).toHaveBeenLastCalledWith({ enabled: false });
  expect(screen.queryByText("Wave cover")).not.toBeInTheDocument();
  const image = screen.getByRole("presentation");
  expect(image).toHaveAttribute("src", expect.stringContaining("art.png"));
  fireEvent.load(image);
  fireEvent.click(screen.getByRole("button", { name: "Open preview image" }));
  expect(
    screen.getByRole("dialog", { name: winner.nextMintTitle })
  ).toHaveTextContent("Artist");
});

it("does not extend the saved preview on reload or past the next decision", () => {
  const now = Date.now();
  const clock = jest.spyOn(Date, "now").mockReturnValue(now);
  mockNextMint.mockReturnValue({ ...winner, nextDecisionTime: now + 60_000 });
  showWinner();
  clock.mockReturnValue(now + 30_000);
  const view = render(grid);
  fireEvent.load(screen.getByRole("presentation"));
  view.unmount();
  clock.mockReturnValue(now + 60_000);
  render(grid);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
});

it("expires the preview even when no decision is scheduled", () => {
  const now = Date.now();
  jest.spyOn(Date, "now").mockReturnValue(now);
  showWinner();
  jest.mocked(Date.now).mockReturnValue(now + 15 * 60_000);
  render(grid);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
});

it.each([{ isPrivate: true }, { isDirectMessage: true }])(
  "never saves a restricted Wave (%#)",
  (flags) => {
    showWinner({ ...main, ...flags });
    render(grid);
    expect(screen.getByText("Wave cover")).toBeInTheDocument();
  }
);

it("discards a saved winner when the new result is empty", () => {
  showWinner();
  mockNextMint.mockReturnValueOnce({ ...winner, nextMint: null });
  const view = render(grid);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
  view.unmount();
  render(grid);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
});

it("discards a broken image instead of retrying it on every refresh", () => {
  showWinner();
  const view = render(grid);
  fireEvent.error(screen.getByRole("presentation"));
  view.unmount();
  render(grid);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
});

it("works when tab storage is unavailable", () => {
  jest.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
    throw new Error("storage disabled");
  });
  showWinner();
  render(grid);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
});

it("shows only cached artwork in the grid and uses the cover on a cache miss", () => {
  mockNextMint.mockReturnValueOnce({ waveId: main.id, nextMint: null });
  const artwork = () => (
    <MainStageArtwork wave={main} fallback={cover} cacheOnly />
  );
  const { rerender } = render(artwork());
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
  expect(mockNextMint).toHaveBeenLastCalledWith({ enabled: false });
  rerender(artwork());
  expect(mockNextMint).toHaveBeenLastCalledWith({ enabled: false });
  expect(screen.queryByText("Wave cover")).not.toBeInTheDocument();
  expect(screen.getByAltText("")).toHaveAttribute(
    "src",
    expect.stringContaining("art.png")
  );
});

it("does not fetch winners for other Waves", () => {
  render(<MainStageArtwork wave={{ ...main, id: "other" }} fallback={cover} />);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
  expect(mockNextMint).not.toHaveBeenCalled();
});

it("waits for settings and the winner without mounting the cover", () => {
  mockSettings.mockReturnValue({
    isLoaded: false,
    seizeSettings: { memes_wave_id: null },
  });
  const artwork = () => <MainStageArtwork wave={main} fallback={cover} />;
  const { container, rerender } = render(artwork());
  expect(container).toBeEmptyDOMElement();
  expect(mockNextMint).not.toHaveBeenCalled();

  mockSettings.mockReturnValue(settings);
  mockNextMint.mockReturnValue({
    isLoading: true,
    nextMint: null,
    waveId: main.id,
  });
  rerender(artwork());
  expect(container).toBeEmptyDOMElement();

  mockNextMint.mockReturnValue({ ...winner, isFetching: true });
  rerender(artwork());
  expect(screen.queryByText("Wave cover")).not.toBeInTheDocument();
  expect(screen.getByRole("presentation")).toHaveAttribute(
    "src",
    expect.stringContaining("art.png")
  );
});

it("uses the cover when settings fail", () => {
  mockSettings.mockReturnValue({
    isLoaded: false,
    loadError: new Error("offline"),
    seizeSettings: { memes_wave_id: null },
  });
  render(<MainStageArtwork wave={main} fallback={cover} />);
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
  expect(mockNextMint).not.toHaveBeenCalled();
});

it.each([
  { isError: true },
  { nextMint: null },
  { waveId: "previous" },
  { nextMint: { parts: [], metadata: [] } },
  {
    nextMint: {
      parts: [
        {
          media: [
            { url: "https://example.com/image.jpg", mime_type: "image/jpeg" },
          ],
        },
      ],
    },
  },
])(
  "leaves the cover alone when the winner is unavailable (%#)",
  (overrides) => {
    mockNextMint.mockReturnValue({ ...winner, ...overrides });
    render(<MainStageArtwork wave={main} fallback={cover} />);
    expect(screen.getByText("Wave cover")).toBeInTheDocument();
    expect(screen.queryByRole("presentation")).not.toBeInTheDocument();
  }
);

it("shows the Wave emblem and credits only when the winning artwork loads", () => {
  render(<MainStageArtwork wave={main} fallback={cover} />);
  const image = screen.getByRole("presentation");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  fireEvent.load(image);
  expect(screen.getAllByRole("presentation")[1]).toHaveAttribute(
    "src",
    expect.stringContaining("main.jpg")
  );
  const info = screen.getByRole("button", { name: "Open preview image" });
  expect(info).toHaveAccessibleDescription(winner.nextMintTitle);
  fireEvent.click(info);
  expect(
    screen.getByRole("dialog", { name: winner.nextMintTitle })
  ).toHaveTextContent("Artist");
  fireEvent.error(image);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(image).not.toBeInTheDocument();
  expect(screen.getByText("Wave cover")).toBeInTheDocument();
});
