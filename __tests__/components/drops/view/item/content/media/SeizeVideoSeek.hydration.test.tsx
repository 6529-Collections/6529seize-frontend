import {
  SeizeVideoMinimalControls,
  type SeizeVideoLabels,
} from "@/components/drops/view/item/content/media/SeizeVideoPlayer.view";
import { act } from "react";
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
