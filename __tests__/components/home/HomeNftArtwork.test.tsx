import { fireEvent, render, screen } from "@testing-library/react";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { isDesktopApp } from "@/helpers/desktop-shell";
import NowMintingSection from "@/components/home/now-minting/NowMintingSection";
import HomeNftArtwork from "@/components/home/now-minting/HomeNftArtwork";
import NFTImage from "@/components/nft-image/NFTImage";
import type { LatestMeme } from "@/services/api/memes-latest";

jest.mock("@/components/home/now-minting/NowMintingDetails", () => ({
  __esModule: true,
  default: () => <div>Details</div>,
}));

jest.mock("@/helpers/desktop-shell", () => ({
  isDesktopApp: jest.fn(() => false),
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: jest.fn(() => ({ hasTouchScreen: false })),
}));

jest.mock("@/components/nft-image/NFTImage", () => ({
  __esModule: true,
  default: jest.fn(
    ({ artworkLayout }: { readonly artworkLayout?: boolean }) => (
      <div data-testid="artwork" data-fill={String(artworkLayout)} />
    )
  ),
}));

function artworkNft(
  fields: Pick<LatestMeme, "id" | "image" | "animation" | "metadata">
): LatestMeme {
  return fields as LatestMeme;
}

const interactive = (id: number) =>
  artworkNft({
    id,
    image: "poster.png",
    animation: "artwork.html",
    metadata: {
      animation_url: "https://example.com/artwork.html",
      animation_details: { format: "HTML" },
    },
  });

it("keeps intentional Desktop playback for the same artwork only", () => {
  jest.mocked(isDesktopApp).mockReturnValue(true);
  try {
    const { rerender } = render(<HomeNftArtwork nft={interactive(551)} />);
    const play = () => screen.getByRole("button", { name: "Play artwork" });
    const animated = () =>
      jest.mocked(NFTImage).mock.calls.at(-1)?.[0].animation;
    expect(animated()).toBe(false);
    fireEvent.click(play());
    rerender(<HomeNftArtwork nft={interactive(551)} />);
    expect(animated()).toBe(true);
    rerender(<HomeNftArtwork nft={interactive(552)} />);
    expect(play()).toBeInTheDocument();
    expect(animated()).toBe(false);
  } finally {
    jest.mocked(isDesktopApp).mockReturnValue(false);
  }
});

it.each([
  ["en-US", "Play artwork", "Stop artwork"],
  ["en-GB", "Play artwork", "Stop artwork"],
  ["de-DE", "Kunstwerk abspielen", "Kunstwerk stoppen"],
  ["fr-FR", "Lire l’œuvre", "Arrêter l’œuvre"],
  ["es-ES", "Reproducir obra", "Detener obra"],
])(
  "keeps focus on the localized Desktop toggle in %s",
  (locale, play, stop) => {
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue([locale]);
    jest.mocked(isDesktopApp).mockReturnValue(true);
    try {
      render(<HomeNftArtwork nft={interactive(551)} />);
      const control = screen.getByRole("button", { name: play });
      control.focus();
      fireEvent.click(control);
      expect(screen.getByRole("button", { name: stop })).toHaveFocus();
      expect(jest.mocked(NFTImage).mock.calls.at(-1)?.[0].animation).toBe(true);
      fireEvent.click(control);
      expect(screen.getByRole("button", { name: play })).toHaveFocus();
      expect(jest.mocked(NFTImage).mock.calls.at(-1)?.[0].animation).toBe(
        false
      );
    } finally {
      languages.mockRestore();
      jest.mocked(isDesktopApp).mockReturnValue(false);
    }
  }
);

it("retains the existing touch browser gate", () => {
  const info = jest.mocked(useDeviceInfo);
  info.mockReturnValue({ ...info(), hasTouchScreen: true });
  try {
    render(<HomeNftArtwork nft={interactive(551)} />);
    expect(jest.mocked(NFTImage).mock.calls.at(-1)?.[0].animation).toBe(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Load interactive artwork" })
    );
    expect(jest.mocked(NFTImage).mock.calls.at(-1)?.[0].animation).toBe(true);
  } finally {
    info.mockReturnValue({ ...info(), hasTouchScreen: false });
  }
});

it("asks again when the same artwork returns to touch mode", () => {
  const info = jest.mocked(useDeviceInfo);
  const gate = () =>
    screen.getByRole("button", { name: "Load interactive artwork" });
  const animated = () =>
    jest.mocked(NFTImage).mock.calls.at(-1)?.[0].animation;
  const nft = interactive(551);
  const initial = info();
  try {
    info.mockReturnValue({ ...initial, hasTouchScreen: true });
    const { rerender } = render(<HomeNftArtwork nft={nft} />);
    fireEvent.click(gate());
    expect(animated()).toBe(true);
    info.mockReturnValue({ ...initial, hasTouchScreen: false });
    rerender(<HomeNftArtwork nft={nft} />);
    expect(animated()).toBe(true);
    info.mockReturnValue({ ...initial, hasTouchScreen: true });
    rerender(<HomeNftArtwork nft={nft} />);
    expect(animated()).toBe(false);
    expect(gate()).toBeInTheDocument();
  } finally {
    info.mockReturnValue(initial);
  }
});

it("retains non-touch browser interactive autoplay", () => {
  render(<HomeNftArtwork nft={interactive(551)} />);
  expect(jest.mocked(NFTImage).mock.calls.at(-1)?.[0].animation).toBe(true);
});

it.each(["MP4", "MOV"])("fits %s artwork into the homepage frame", (format) => {
  const nft = artworkNft({
    id: 1,
    image: "poster.png",
    animation: "video.mp4",
    metadata: { animation_details: { format } },
  });
  render(<HomeNftArtwork nft={nft} />);
  expect(screen.getByTestId("artwork")).toHaveAttribute("data-fill", "true");
  const frame = screen.getByTestId("artwork").parentElement!;
  expect(frame).not.toHaveClass("lg:tw-absolute", "lg:tw-h-full");
  expect(frame.parentElement).not.toHaveClass("lg:tw-h-full");
  const lastProps = jest.mocked(NFTImage).mock.calls.at(-1)?.[0];
  expect(lastProps).toMatchObject({
    animation: true,
    artworkLayout: true,
    showBalance: false,
  });
});

it("centers Latest Drop artwork in its column without stretching the frame", () => {
  const nft = artworkNft({
    id: 1,
    image: "poster.png",
    animation: "video.mp4",
    metadata: { animation_details: { format: "MP4" } },
  });
  render(<NowMintingSection nft={nft} />);
  const artwork = screen.getByTestId("artwork");
  expect(artwork.closest("[data-home-artwork-column]")).toHaveClass(
    "tw-flex",
    "tw-items-center"
  );
  expect(artwork.parentElement?.parentElement).not.toHaveClass(
    "tw-h-full",
    "lg:tw-h-full"
  );
});

it("lets the details determine the homepage still-image height", () => {
  render(
    <HomeNftArtwork
      nft={artworkNft({
        id: 551,
        image: "portrait.png",
        animation: "",
        metadata: {
          image_details: { format: "PNG", width: 1000, height: 1400 },
        },
      })}
    />
  );
  expect(
    screen.getByTestId("artwork").parentElement?.parentElement
  ).toHaveClass("homeImageFrame");
  expect(jest.mocked(NFTImage).mock.calls.at(-1)?.[0]).toMatchObject({
    artworkLayout: true,
  });
});

it.each([
  ["PNG", "", "true"],
  ["MP4", "video.mp4", "false"],
])(
  "identifies %s homepage media even without a rendered image",
  (format, animation, isImage) => {
    const nft = artworkNft({
      id: 551,
      image: "poster.png",
      animation,
      metadata: { animation_details: { format } },
    });
    const { container } = render(<NowMintingSection nft={nft} />);
    // The mocked renderer contains no img, so eligibility must come from the NFT.
    expect(container.querySelector("img")).toBeNull();
    const column = container.querySelector("[data-home-artwork-column]");
    expect(column).toHaveAttribute("data-home-artwork-is-image", isImage);
    if (isImage === "true") {
      expect(column?.parentElement).not.toHaveClass("tw-gap-y-6");
    } else {
      expect(column?.parentElement).toHaveClass("tw-gap-y-6");
    }
  }
);

it.each(["GIF", "SVG"])("fits %s animation artwork as an image", (format) => {
  render(
    <HomeNftArtwork
      nft={artworkNft({
        id: 551,
        image: "poster.png",
        animation: `artwork.${format.toLowerCase()}`,
        metadata: { animation_details: { format } },
      })}
    />
  );
  expect(
    screen.getByTestId("artwork").parentElement?.parentElement
  ).toHaveClass("homeImageFrame");
  expect(jest.mocked(NFTImage).mock.calls.at(-1)?.[0]).toMatchObject({
    animation: true,
    artworkLayout: true,
  });
});
