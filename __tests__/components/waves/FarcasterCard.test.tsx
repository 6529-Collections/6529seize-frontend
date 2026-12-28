import { render, screen } from "@testing-library/react";

import FarcasterCard from "@/components/waves/FarcasterCard";
import { fetchFarcasterPreview } from "@/services/api/farcaster";

jest.mock("@/components/waves/ChatItemHrefButtons", () => ({
  __esModule: true,
  default: () => <div data-testid="href-buttons" />,
}));

jest.mock("@/services/api/farcaster", () => ({
  fetchFarcasterPreview: jest.fn(),
}));

const mockedFetchFarcasterPreview =
  fetchFarcasterPreview as jest.MockedFunction<typeof fetchFarcasterPreview>;

describe("FarcasterCard", () => {
  beforeEach(() => {
    mockedFetchFarcasterPreview.mockReset();
  });

  it("reserves a stable frame for single cast images", async () => {
    mockedFetchFarcasterPreview.mockResolvedValue({
      type: "cast",
      canonicalUrl: "https://warpcast.com/alice/0x123",
      cast: {
        author: {
          username: "alice",
          displayName: "Alice",
        },
        text: "A cast with an image",
        embeds: [
          {
            type: "image",
            url: "https://example.com/cast-image.jpg",
          },
        ],
      },
    });

    render(<FarcasterCard href="https://warpcast.com/alice/0x123" />);

    const image = await screen.findByRole("img", {
      name: "Image from Alice's cast",
    });

    expect(image.parentElement).toHaveClass("tw-aspect-video", "tw-min-h-40");
    expect(image).toHaveClass("tw-h-full", "tw-w-full", "tw-object-cover");
  });

  it("preserves the author's image description in a multi-image cast", async () => {
    mockedFetchFarcasterPreview.mockResolvedValue({
      type: "cast",
      cast: {
        author: { username: "alice" },
        embeds: [
          {
            type: "image",
            url: "https://example.com/a.jpg",
            alt: "A blue sunrise",
          },
          { type: "image", url: "https://example.com/b.jpg", alt: " " },
        ],
      },
    });

    render(<FarcasterCard href="https://warpcast.com/alice/0xabc" />);
    expect(
      await screen.findByRole("img", { name: "A blue sunrise" })
    ).toHaveAttribute("src", "https://example.com/a.jpg");
    expect(
      screen.getByRole("img", { name: "Image from alice's cast" })
    ).toHaveAttribute("src", "https://example.com/b.jpg");
  });

  it("loads the original channel icon with the channel name", async () => {
    const iconUrl = "https://example.com/channel.png?size=48";
    mockedFetchFarcasterPreview.mockResolvedValue({
      type: "channel",
      channel: { name: "Art", iconUrl },
    });

    render(<FarcasterCard href="https://warpcast.com/~/channel/art" />);

    const image = await screen.findByRole("img", { name: "Art icon" });
    expect(image).toHaveAttribute("src", iconUrl);
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).toHaveAttribute("decoding", "async");
    expect(image).toHaveClass("tw-h-12", "tw-w-12", "tw-object-cover");
  });

  it.each([
    { name: "Art", alt: "Icône Art" },
    { name: undefined, alt: "Icône du canal" },
  ])("localizes the channel image name as $alt", async ({ name, alt }) => {
    const languages = jest.spyOn(globalThis.navigator, "languages", "get");
    try {
      languages.mockReturnValue(["fr-FR"]);
      const iconUrl = "https://example.com/channel.png";
      mockedFetchFarcasterPreview.mockResolvedValue({
        type: "channel",
        channel: { name, iconUrl },
      });
      render(<FarcasterCard href="https://warpcast.com/~/channel/art" />);
      const image = await screen.findByRole("img", { name: alt });
      expect(image).toHaveAttribute("src", iconUrl);
    } finally {
      languages.mockRestore();
    }
  });

  it.each([
    { channel: {}, label: "/canal" },
    { channel: { id: "open-art" }, label: "/open-art" },
    { channel: { id: "art", name: "Open Art" }, label: "Open Art" },
  ])(
    "uses $label for the French channel preview",
    async ({ channel, label }) => {
      const languages = jest.spyOn(globalThis.navigator, "languages", "get");
      try {
        languages.mockReturnValue(["fr-FR"]);
        mockedFetchFarcasterPreview.mockResolvedValue({
          type: "channel",
          channel,
        });
        render(<FarcasterCard href="https://warpcast.com/~/channel/art" />);
        expect(await screen.findAllByText(label)).not.toHaveLength(0);
        if (label !== "/canal") {
          expect(screen.queryByText("/canal")).not.toBeInTheDocument();
        }
      } finally {
        languages.mockRestore();
      }
    }
  );

  it("reserves a stable frame for Farcaster frame images", async () => {
    const imageUrl = "https://example.com/frame-image.jpg";
    mockedFetchFarcasterPreview.mockResolvedValue({
      type: "frame",
      canonicalUrl: "https://warpcast.com/alice/0x123",
      frame: {
        frameUrl: "https://example.com/frame",
        title: "Frame title",
        imageUrl,
        buttons: ["Open"],
      },
    });

    render(<FarcasterCard href="https://warpcast.com/alice/0x123" />);

    const image = await screen.findByRole("img", { name: "Frame title" });

    expect(image).toHaveAttribute("src", imageUrl);
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).toHaveAttribute("decoding", "async");
    expect(image.parentElement).toHaveClass(
      "tw-relative",
      "tw-aspect-video",
      "tw-min-h-40"
    );
    expect(image).toHaveClass("tw-h-full", "tw-w-full", "tw-object-cover");
  });
});
