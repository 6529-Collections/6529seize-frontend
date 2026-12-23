import { fireEvent, render, screen } from "@testing-library/react";
import type { ImgHTMLAttributes, ReactNode } from "react";
import { MainStageArtwork } from "@/components/waves/discovery/MainStageArtwork";
import { PROD_MEDIA_ORIGIN } from "@/lib/media/first-party-media";

const mockNextMint = jest.fn();
jest.mock("@/hooks/useNextMintDrop", () => ({
  useNextMintDrop: () => mockNextMint(),
}));
jest.mock("@/contexts/SeizeSettingsContext", () => ({
  useSeizeSettings: () => ({ seizeSettings: { memes_wave_id: "main" } }),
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
});

it("does not fetch winners for other Waves", () => {
  const { container } = render(
    <MainStageArtwork wave={{ ...main, id: "other" }} />
  );
  expect(container).toBeEmptyDOMElement();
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
    const { container } = render(<MainStageArtwork wave={main} />);
    expect(container).toBeEmptyDOMElement();
  }
);

it("shows the Wave emblem and credits only when the winning artwork loads", () => {
  render(<MainStageArtwork wave={main} />);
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
  expect(image).toHaveClass("tw-opacity-0");
});
