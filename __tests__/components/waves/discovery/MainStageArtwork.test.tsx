import { fireEvent, render, screen } from "@testing-library/react";
import type { ImgHTMLAttributes, ReactNode } from "react";
import { MainStageArtwork } from "@/components/waves/discovery/MainStageArtwork";
import { PROD_MEDIA_ORIGIN } from "@/lib/media/first-party-media";

const mockNextMint = jest.fn();
const mockSettings = jest.fn();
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
  }: ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className}
      alt={alt ?? ""}
      src={src}
      onLoad={onLoad}
      onError={onError}
    />
  ),
}));
jest.mock("@/components/mobile-wrapper-dialog/MobileWrapperDialog", () => ({
  __esModule: true,
  default: ({
    isOpen,
    title,
    children,
  }: {
    isOpen: boolean;
    title: string;
    children: ReactNode;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}));

const main = { id: "main", picture: PROD_MEDIA_ORIGIN + "/waves/main.jpg" };
const cover = <span>Wave cover</span>;
const settings = { isLoaded: true, seizeSettings: { memes_wave_id: main.id } };
const winner = {
  waveId: main.id,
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
  mockNextMint.mockReset().mockReturnValue(winner);
  mockSettings.mockReset().mockReturnValue(settings);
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
