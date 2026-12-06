import {
  SeizeVideoMinimalControls,
  type SeizeVideoLabels,
} from "@/components/drops/view/item/content/media/SeizeVideoPlayer.view";
import { act, type CSSProperties } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

const labels: SeizeVideoLabels = {
  captions: "Captions",
  download: "Download",
  downloading: "Downloading",
  exitFullscreen: "Exit fullscreen",
  fullscreen: "Fullscreen",
  mute: "Mute",
  pause: "Pause",
  play: "Play",
  player: "Video player",
  playPreview: "Play preview",
  seek: "Seek",
  share: "Share media",
  unmute: "Unmute",
  unsupported: "Unsupported",
};

function renderControls() {
  return (
    <SeizeVideoMinimalControls
      isAnyFullscreen={false}
      isDownloading={false}
      isMuted
      isPaused
      labels={labels}
      onControlsFocus={jest.fn()}
      onFullscreenClick={jest.fn()}
      onMuteClick={jest.fn()}
      onPlaybackClick={jest.fn()}
      onSeekChange={jest.fn()}
      onScrubStart={jest.fn()}
      onScrubEnd={jest.fn()}
      currentTimeLabel="0:00"
      durationLabel="0:10"
      seekValueText="0:00 of 0:10"
      progress={0}
      seekDisabled={false}
      showControls
      showActions={false}
      showFullscreen
    />
  );
}

describe("SeizeVideoMinimalControls seek slider", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("detects the mismatch on a range input without the suppression (control)", async () => {
    // Proves the harness below catches this class of mismatch, so the main
    // test fails if the seek slider loses suppressHydrationWarning.
    const renderPlainSlider = () => (
      <input
        type="range"
        readOnly
        value={0}
        style={{ "--video-progress": "0%" } as CSSProperties}
      />
    );
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(renderPlainSlider());
    const slider = container.querySelector("input");
    slider?.style.setProperty("caret-color", "transparent");
    const errorSpy = jest.spyOn(console, "error").mockImplementation();

    await act(async () => {
      hydrateRoot(container, renderPlainSlider());
    });

    expect(errorSpy).toHaveBeenCalled();
  });

  it("hydrates without a console error when it was modified before hydration", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(renderControls());
    const slider = container.querySelector('input[type="range"]');
    expect(slider).toBeInstanceOf(HTMLInputElement);
    if (!(slider instanceof HTMLInputElement)) {
      return;
    }
    // Something outside of React (a test harness or a browser extension)
    // adds an inline style to the server-rendered slider before hydration.
    slider.style.setProperty("caret-color", "transparent");
    const errorSpy = jest.spyOn(console, "error").mockImplementation();

    await act(async () => {
      hydrateRoot(container, renderControls());
    });

    expect(errorSpy).not.toHaveBeenCalled();
    expect(container.querySelector('input[type="range"]')).toBe(slider);
  });
});
