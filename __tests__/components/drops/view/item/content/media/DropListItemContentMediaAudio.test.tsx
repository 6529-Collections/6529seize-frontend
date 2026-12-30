import { render } from "@testing-library/react";
import React from "react";
import DropListItemContentMediaAudio from "@/components/drops/view/item/content/media/DropListItemContentMediaAudio";

describe("DropListItemContentMediaAudio", () => {
  it("renders visible audio controls without constraining their native height", () => {
    const { container } = render(
      <DropListItemContentMediaAudio src="file.mp3" />
    );
    const audio = container.querySelector("audio") as HTMLAudioElement;
    const source = container.querySelector("source") as HTMLSourceElement;

    expect(audio).toHaveAttribute("controls");
    expect(audio).toHaveAttribute("preload", "metadata");
    expect(audio).toHaveClass("tw-w-full");
    expect(audio).not.toHaveClass("tw-max-h-10");
    expect(audio.parentElement).toHaveClass("tw-w-full");
    expect(source).toHaveAttribute("src", "file.mp3");
    expect(source).toHaveAttribute("type", "audio/mpeg");
  });

  it.each([
    [
      "HTTPS://MEDIA.EXAMPLE.ORG:443/clips/Side A.mp3?signature=ab%2Bc%2F%3D&part=1&part=2#t=5",
      "https://media.example.org/clips/Side%20A.mp3?signature=ab%2Bc%2F%3D&part=1&part=2#t=5",
    ],
    ["../clips/Side A.mp3?track=1+2", "../clips/Side%20A.mp3?track=1+2"],
    ["/clips/Side A.mp3", "/clips/Side%20A.mp3"],
    [
      "https://[2001:db8::1]/song%5B1%5D.mp3?s=%252B&v=%2f#t=1",
      "https://[2001:db8::1]/song%5B1%5D.mp3?s=%252B&v=%2f#t=1",
    ],
    ["Son|été.mp3", "Son%7C%C3%A9t%C3%A9.mp3"],
  ])("serializes the playback URL for %s", (src, expected) => {
    const { container } = render(<DropListItemContentMediaAudio src={src} />);
    const source = container.querySelector("source");
    expect(source).toHaveAttribute("src", expected);
    expect(source).toHaveAttribute("type", "audio/mpeg");
  });
});
