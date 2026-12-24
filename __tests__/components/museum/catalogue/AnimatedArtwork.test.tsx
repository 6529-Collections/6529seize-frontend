import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnimatedArtwork } from "@/components/museum/catalogue/AnimatedArtwork";
import type { VerifiedImageState } from "@/components/museum/catalogue/verifiedImage";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import type { CatalogueImage } from "@/lib/museum/catalogue/types";
import {
  MAX_PAIN_ANIMATION_ALT,
  MAX_PAIN_CID,
  MAX_PAIN_WARNING,
  maxPainCatalogueAnimation,
} from "@/__tests__/fixtures/museum-animation/maxPain";

/** Each call of the verified-bytes hook: the CIDs it was asked for and their type. */
const mockCalls: { cids: string[]; mediaType: string | undefined }[] = [];
let mockGifState: VerifiedImageState = { kind: "pending" };

jest.mock("@/components/museum/catalogue/verifiedImage", () => ({
  useVerifiedImage: (
    derivatives: readonly { cid: string }[],
    _frame: unknown,
    options: { mediaType?: string } = {}
  ) => {
    mockCalls.push({
      cids: derivatives.map((derivative) => derivative.cid),
      mediaType: options.mediaType,
    });
    return {
      state:
        options.mediaType === "image/gif"
          ? mockGifState
          : { kind: "verified", url: "blob:still", width: 2400 },
      retry: jest.fn(),
    };
  },
}));

const still: CatalogueImage = {
  key: "6529NM-W-0036",
  altText: "Still from a looping animation: a teal head on black.",
  derivatives: [
    { width: 640, height: 640, cid: "bafkreistill", sha256: "a", byteSize: 1 },
  ],
  aspectRatio: 1,
};
const caption = "XCOPY, MAX PAIN #4188/7394, 2022";
const LABEL = "Still from the animation, frame 1 of 8";
const PLAYING = "The animation, shown no larger than 448 pixels on each side";
const REDUCED =
  "The animation is not offered while this device is set to reduce motion.";

/** The label a sighted visitor sees: the other shares its cell, hidden. */
function shownLabel(): string | undefined {
  return Array.from(document.querySelectorAll("p.tw-grid > span"))
    .filter((span) => !span.classList.contains("tw-invisible"))
    .map((span) => span.textContent ?? "")
    .at(0);
}

function show(
  status: "provisional_pending_flash_review" | "confirmed_by_flash_review"
) {
  return render(
    <AnimatedArtwork
      image={still}
      caption={caption}
      copyright="CC0 1.0"
      animation={maxPainCatalogueAnimation(status)}
    />
  );
}

/** The GIF has been asked for once some call names its CID. */
function gifRequested(): boolean {
  return mockCalls.some((call) => call.cids.includes(MAX_PAIN_CID));
}

function setReducedMotion(reduced: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reduced && query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }),
  });
}

beforeEach(() => {
  mockCalls.length = 0;
  mockGifState = { kind: "pending" };
  setReducedMotion(false);
});

describe("AnimatedArtwork", () => {
  it("uses the selected digits for frame counts and pixel limits", async () => {
    await loadLocaleMessages("bn-BD");
    show("confirmed_by_flash_review");
    try {
      act(() => saveLanguagePreference("bn-BD"));
      expect(shownLabel()).toContain("৮");
      expect(screen.getByText(/৪৪৮/u)).toHaveAttribute("aria-hidden", "true");
      expect(gifRequested()).toBe(false);
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("shows the still with its label and Full screen while the record holds the animation back", () => {
    show("provisional_pending_flash_review");
    expect(screen.getByRole("img", { name: still.altText })).toBeTruthy();
    expect(screen.getByText(LABEL)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Play flashing animation" })
    ).toBeNull();
    expect(screen.queryByText(/Flashing imagery/u)).toBeNull();
    // No playing label and no reduced-motion line while it is held back.
    expect(screen.queryByText(/shown no larger than/u)).toBeNull();
    expect(screen.queryByText(REDUCED)).toBeNull();
    expect(gifRequested()).toBe(false);
  });

  it("puts the warning beside Play before it is used, and fetches nothing yet", () => {
    const { container } = show("confirmed_by_flash_review");
    expect(shownLabel()).toBe(LABEL);
    // The playing label holds its height in the same cell, hidden from all.
    expect(screen.getByText(PLAYING).getAttribute("aria-hidden")).toBe("true");
    const play = screen.getByRole("button", {
      name: "Play flashing animation",
    });
    const warningId = play.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(warningId)?.textContent).toBe(
      MAX_PAIN_WARNING
    );
    expect(container.querySelector("strong")?.textContent).toBe(
      "Flashing imagery."
    );
    expect(gifRequested()).toBe(false);
    expect(container.querySelector("[data-animation-stage]")).toBeNull();
  });

  it("plays only verified bytes, no larger than the record's 448 px, with Full screen hidden, and Stop returns to the still", () => {
    const { container, rerender } = show("confirmed_by_flash_review");
    fireEvent.click(
      screen.getByRole("button", { name: "Play flashing animation" })
    );
    // Asked for, not yet checked: the still stays, Stop is focused.
    expect(gifRequested()).toBe(true);
    expect(
      mockCalls.find((call) => call.cids.includes(MAX_PAIN_CID))?.mediaType
    ).toBe("image/gif");
    expect(screen.getByRole("status").textContent).toBe(
      "Loading the animation"
    );
    const stop = screen.getByRole("button", { name: "Stop the animation" });
    expect(document.activeElement).toBe(stop);
    // Full screen goes at Play, so the zoom view cannot be open when the
    // animation replaces the still.
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
    expect(screen.getByRole("img", { name: still.altText })).toBeTruthy();

    mockGifState = { kind: "verified", url: "blob:gif", width: 4000 };
    rerender(
      <AnimatedArtwork
        image={still}
        caption={caption}
        copyright="CC0 1.0"
        animation={maxPainCatalogueAnimation("confirmed_by_flash_review")}
      />
    );
    const stage = screen.getByRole("img", { name: MAX_PAIN_ANIMATION_ALT });
    expect(stage.style.width).toBe("min(448px, 100%)");
    expect(stage.style.maxHeight).toBe("min(448px, 100%)");
    expect(stage.style.backgroundImage).toContain("blob:gif");
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
    expect(shownLabel()).toBe(PLAYING);
    expect(screen.getByText(LABEL).getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText(PLAYING).hasAttribute("aria-hidden")).toBe(false);
    // The warning stays beside the control while it plays.
    expect(screen.getByText(/flickers continuously/u)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Stop the animation" }));
    expect(container.querySelector("[data-animation-stage]")).toBeNull();
    expect(screen.getByRole("img", { name: still.altText })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
    expect(shownLabel()).toBe(LABEL);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Play flashing animation" })
    );
  });

  it.each([
    [320, 4000, 4000, "min(320px, 100%)", "min(320px, 100%)", 320],
    // A file smaller than the limit is never enlarged past its own pixels.
    [480, 300, 200, "min(300px, 100%)", "min(200px, 100%)", 300],
  ])(
    "sizes the frame from the record: limit %i px, file %i x %i",
    (maxCssPx, width, height, cssWidth, cssHeight, label) => {
      mockGifState = { kind: "verified", url: "blob:gif", width };
      const confirmed = maxPainCatalogueAnimation("confirmed_by_flash_review");
      const playback = confirmed.playback;
      if (playback === null) throw new Error("the fixture is confirmed");
      render(
        <AnimatedArtwork
          image={still}
          caption={caption}
          copyright={null}
          animation={{
            ...confirmed,
            playback: {
              ...playback,
              maxCssPx,
              file: { ...playback.file, width, height },
            },
          }}
        />
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Play flashing animation" })
      );
      const stage = screen.getByRole("img", { name: MAX_PAIN_ANIMATION_ALT });
      expect(stage.style.width).toBe(cssWidth);
      expect(stage.style.maxHeight).toBe(cssHeight);
      expect(stage.style.aspectRatio).toBe(`${width} / ${height}`);
      expect(shownLabel()).toBe(
        `The animation, shown no larger than ${label} pixels on each side`
      );
    }
  );

  it("stops on Escape", () => {
    mockGifState = { kind: "verified", url: "blob:gif", width: 4000 };
    const { container } = show("confirmed_by_flash_review");
    fireEvent.click(
      screen.getByRole("button", { name: "Play flashing animation" })
    );
    expect(container.querySelector("[data-animation-stage]")).not.toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(container.querySelector("[data-animation-stage]")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Play flashing animation" })
    ).toBeTruthy();
  });

  it.each([
    ["unavailable", "The animation could not be loaded."],
    [
      "mismatch",
      "The downloaded file does not match the animation's record, so it is not played.",
    ],
  ] as const)(
    "returns to the still and says so when the bytes are %s",
    (kind, message) => {
      mockGifState = { kind };
      const { container } = show("confirmed_by_flash_review");
      fireEvent.click(
        screen.getByRole("button", { name: "Play flashing animation" })
      );
      expect(screen.getByRole("status").textContent).toBe(message);
      expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
      expect(container.querySelector("[data-animation-stage]")).toBeNull();
      expect(
        screen.getByRole("button", { name: "Play flashing animation" })
      ).toBeTruthy();
    }
  );

  it("offers no animation under reduced motion: the still, its label and the reason", () => {
    setReducedMotion(true);
    show("confirmed_by_flash_review");
    expect(shownLabel()).toBe(LABEL);
    // Shown by the motion-reduce rule, so it holds before the page reads the setting.
    expect(screen.getByText(REDUCED).className).toContain(
      "motion-reduce:tw-block"
    );
    expect(screen.getByText(REDUCED).className).toContain("tw-hidden");
    // The playing label, which cannot show here, reserves no height.
    expect(screen.getByText(PLAYING).className).toContain(
      "motion-reduce:tw-hidden"
    );
    expect(
      screen.queryByRole("button", { name: "Play flashing animation" })
    ).toBeNull();
    expect(screen.queryByText(/Flashing imagery/u)).toBeNull();
    expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
    expect(gifRequested()).toBe(false);
  });

  it("goes back to the still when reduced motion turns on during play", () => {
    let notify: () => void = () => undefined;
    let reduced = false;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        get matches() {
          return reduced;
        },
        media: query,
        addEventListener: (_type: string, listener: () => void) => {
          notify = listener;
        },
        removeEventListener: jest.fn(),
      }),
    });
    mockGifState = { kind: "verified", url: "blob:gif", width: 4000 };
    const { container } = show("confirmed_by_flash_review");
    fireEvent.click(
      screen.getByRole("button", { name: "Play flashing animation" })
    );
    expect(container.querySelector("[data-animation-stage]")).not.toBeNull();
    act(() => {
      reduced = true;
      notify();
    });
    expect(container.querySelector("[data-animation-stage]")).toBeNull();
    act(() => {
      reduced = false;
      notify();
    });
    // Turning the setting off again offers Play; nothing starts by itself.
    expect(container.querySelector("[data-animation-stage]")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Play flashing animation" })
    ).toBeTruthy();
  });

  it("renders the warning on the server hidden under reduced motion by CSS", () => {
    const html = renderToStaticMarkup(
      <AnimatedArtwork
        image={still}
        caption={caption}
        copyright={null}
        animation={maxPainCatalogueAnimation("confirmed_by_flash_review")}
      />
    );
    expect(html).toContain("motion-reduce:tw-hidden");
    expect(html).toContain("Play flashing animation");
    expect(html).not.toContain(MAX_PAIN_CID);
  });
});
