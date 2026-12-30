import { render, screen } from "@testing-library/react";
import MediaDisplayAudio from "@/components/drops/view/item/content/media/MediaDisplayAudio";

test.each(["", "about:blank", "data:text/plain,not-audio"])(
  "renders the localized fallback instead of playing an unsupported source (%s)",
  (src) => {
    const { container } = render(<MediaDisplayAudio src={src} showControls />);
    expect(container.querySelector("source")).toBeNull();
    expect(
      screen.getByText("Your browser does not support the audio element.")
    ).toBeVisible();
  }
);

test.each([
  "blob:https://example.org/audio-id",
  "/clips/sound.mp3?track=1&part=2",
])("preserves the supplied media reference %s", (src) => {
  const { container } = render(<MediaDisplayAudio src={src} showControls />);
  expect(container.querySelector("source")).toHaveAttribute("src", src);
});

test("renders placeholder when controls hidden", () => {
  render(<MediaDisplayAudio src="a.mp3" />);
  expect(screen.getByText("Audio")).toBeInTheDocument();
});

test("renders audio element when controls shown", () => {
  const { container } = render(<MediaDisplayAudio src="a.mp3" showControls />);
  const audioEl = container.querySelector("audio");

  expect(audioEl).toBeInTheDocument();
  expect(audioEl).toHaveAttribute("controls");
  expect(audioEl).toHaveAttribute("preload", "metadata");
  expect(audioEl).toHaveClass("tw-w-full");
  expect(audioEl).not.toHaveClass("tw-max-h-10");
  expect(audioEl?.querySelector("source")?.getAttribute("src")).toBe("a.mp3");
});
