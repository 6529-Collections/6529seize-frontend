import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { VerifiedImageState } from "@/components/museum/catalogue/verifiedImage";
import { HeroSlideshow } from "@/app/museum/network/_home/HeroSlideshow";
import {
  heroCaption,
  heroSlide,
  type HeroSlide,
} from "@/app/museum/network/_home/homeFormat";
import { heroImage, work } from "./fixture";

/** How long a work stays: about eight seconds, as the show's own constant. */
const DWELL_MS = 8000;

/** The CIDs each mounted image asked for, in order. */
const mockRequested: string[] = [];
/** What the check returns for a CID; verified unless a test says otherwise. */
const mockOutcome = new Map<string, VerifiedImageState>();

jest.mock("@/components/museum/catalogue/verifiedImage", () => {
  const { useEffect, useState } =
    jest.requireActual<typeof import("react")>("react");
  return {
    // Like the real hook, the state is held, so it keeps its identity
    // between renders.
    useVerifiedImage: (
      derivatives: readonly { readonly cid: string; readonly width: number }[]
    ) => {
      const largest = derivatives.at(-1);
      const cid = largest?.cid ?? "";
      const [state] = useState<VerifiedImageState>(
        () =>
          mockOutcome.get(cid) ?? {
            kind: "verified",
            url: `blob:${cid}`,
            width: largest?.width ?? 0,
          }
      );
      useEffect(() => {
        mockRequested.push(cid);
      }, [cid]);
      return { state, retry: () => undefined };
    },
  };
});

function slides(count: number): HeroSlide[] {
  return Array.from({ length: count }, (_, index) => {
    const id = `w${index + 1}`;
    const slide = heroSlide(
      work(id, {
        title: `Title ${index + 1}`,
        artists: [`Artist ${index + 1}`],
        date: "2021",
        creditLine: `Gift of Donor ${index + 1}, 2026`,
        image: heroImage(id),
      })
    );
    if (slide === null) throw new Error("A hero work has an image");
    return slide;
  });
}

it("formats the zoom caption from the artists, original title and optional date", () => {
  const [first] = slides(1);
  if (!first) throw new Error("Missing artwork fixture");
  const joint = {
    ...first,
    artists: [
      { label: "A", href: "/a" },
      { label: "B", href: "/b" },
    ],
    title: "A and B, Étude",
  };
  expect(heroCaption(joint, "de-DE")).toBe("A und B, A and B, Étude, 2021");
  expect(heroCaption(joint, "en-US")).toBe("A and B, A and B, Étude, 2021");
  expect(heroCaption({ ...joint, artists: [], date: null }, "fr-FR")).toBe(
    "A and B, Étude"
  );
});

const cid = (index: number) => `bafkreiw${index}2400`;
const region = () =>
  screen.getByRole("region", { name: "Works from the Collection" });
/** The work the visible caption names: its title is the one linked title. */
const shownTitle = () =>
  within(region())
    .getAllByRole("link")
    .map((link) => link.textContent)
    .find((text) => text?.startsWith("Title"));
const wait = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

function reduceMotion(reduce: boolean) {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));
}

beforeEach(() => {
  jest.useFakeTimers();
  mockRequested.length = 0;
  mockOutcome.clear();
  reduceMotion(false);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("heroSlide", () => {
  it("carries only the derivatives the frame can ask for", () => {
    const slide = heroSlide(work("w1", { image: heroImage("w1") }));
    expect(slide?.image.derivatives.map((item) => item.width)).toEqual([
      1280, 2400,
    ]);
  });

  it("keeps the largest derivative of an image with none that wide", () => {
    const image = heroImage("w1");
    const small = { ...image, derivatives: image.derivatives.slice(0, 1) };
    const slide = heroSlide(work("w1", { image: small }));
    expect(slide?.image.derivatives.map((item) => item.width)).toEqual([640]);
  });
});

describe("HeroSlideshow", () => {
  it("opens on the visit's first work and fetches only the next image ahead", () => {
    render(<HeroSlideshow slides={slides(4)} />);
    expect(shownTitle()).toBe("Title 1");
    expect(
      within(region()).getByRole("group", { name: "1 of 4" })
    ).toBeInTheDocument();
    expect(mockRequested).toEqual([cid(1), cid(2)]);
    expect(screen.getByRole("img", { name: "Photograph w1" })).toHaveAttribute(
      "src",
      `blob:${cid(1)}`
    );
  });

  it("moves to the next work after eight seconds, and the caption with it", () => {
    render(<HeroSlideshow slides={slides(4)} />);
    wait(DWELL_MS - 1);
    expect(shownTitle()).toBe("Title 1");
    wait(1);
    expect(shownTitle()).toBe("Title 2");
    expect(
      screen.getByText("Gift of Donor 2, 2026", { selector: "[aria-live] *" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Photograph w2" })
    ).toBeInTheDocument();
    // The image fading out is hidden from assistive technology.
    expect(screen.queryByRole("img", { name: "Photograph w1" })).toBeNull();
    expect(mockRequested).toEqual([cid(1), cid(2), cid(3)]);
  });

  it("stops on Pause and plays again on Play", () => {
    render(<HeroSlideshow slides={slides(3)} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Pause the slideshow" })
    );
    wait(DWELL_MS * 3);
    expect(shownTitle()).toBe("Title 1");
    fireEvent.click(screen.getByRole("button", { name: "Play the slideshow" }));
    wait(DWELL_MS);
    expect(shownTitle()).toBe("Title 2");
  });

  it("pauses while the pointer is over it, and not after a tap", () => {
    render(<HeroSlideshow slides={slides(3)} />);
    fireEvent.pointerEnter(region(), { pointerType: "mouse" });
    wait(DWELL_MS * 2);
    expect(shownTitle()).toBe("Title 1");
    fireEvent.pointerLeave(region(), { pointerType: "mouse" });
    wait(DWELL_MS);
    expect(shownTitle()).toBe("Title 2");
  });

  it("stops when keyboard focus enters it", () => {
    render(<HeroSlideshow slides={slides(3)} />);
    act(() => {
      screen.getByRole("button", { name: "Next work" }).focus();
    });
    expect(
      screen.getByRole("button", { name: "Play the slideshow" })
    ).toBeInTheDocument();
    wait(DWELL_MS * 2);
    expect(shownTitle()).toBe("Title 1");
  });

  it("steps with Previous and Next, round the ends", () => {
    render(<HeroSlideshow slides={slides(3)} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Pause the slideshow" })
    );
    wait(0);
    fireEvent.click(screen.getByRole("button", { name: "Next work" }));
    expect(shownTitle()).toBe("Title 2");
    fireEvent.click(screen.getByRole("button", { name: "Previous work" }));
    expect(shownTitle()).toBe("Title 1");
    fireEvent.click(screen.getByRole("button", { name: "Previous work" }));
    wait(0);
    expect(shownTitle()).toBe("Title 3");
  });

  it("shows one work and does not move by itself under reduced motion", () => {
    reduceMotion(true);
    render(<HeroSlideshow slides={slides(3)} />);
    expect(
      screen.getByRole("button", { name: "Play the slideshow" })
    ).toBeInTheDocument();
    wait(DWELL_MS * 3);
    expect(shownTitle()).toBe("Title 1");
    // The visitor can still step through the works.
    fireEvent.click(screen.getByRole("button", { name: "Next work" }));
    expect(shownTitle()).toBe("Title 2");
  });

  it("starts stopped in an automated browser, and plays on Play", () => {
    Object.defineProperty(navigator, "webdriver", {
      configurable: true,
      get: () => true,
    });
    try {
      render(<HeroSlideshow slides={slides(3)} />);
      wait(DWELL_MS * 3);
      expect(shownTitle()).toBe("Title 1");
      fireEvent.click(
        screen.getByRole("button", { name: "Play the slideshow" })
      );
      wait(DWELL_MS);
      expect(shownTitle()).toBe("Title 2");
    } finally {
      Reflect.deleteProperty(navigator, "webdriver");
    }
  });

  it("skips a work whose image fails its check", () => {
    mockOutcome.set(cid(2), { kind: "mismatch" });
    render(<HeroSlideshow slides={slides(4)} />);
    expect(mockRequested).toEqual([cid(1), cid(2), cid(3)]);
    wait(DWELL_MS);
    expect(shownTitle()).toBe("Title 3");
  });

  it("holds the caption's height at the longest caption", () => {
    const all = slides(3);
    const { container } = render(<HeroSlideshow slides={all} />);
    const sizers = container.querySelectorAll(
      "figcaption [aria-hidden='true'].tw-invisible"
    );
    expect(sizers).toHaveLength(all.length);
    expect(sizers[2]).toHaveTextContent("Artist 3, Title 3, 2021");
  });

  it("shows a single work without controls", () => {
    render(<HeroSlideshow slides={slides(1)} />);
    expect(shownTitle()).toBe("Title 1");
    expect(
      screen.queryByRole("button", { name: /(?:slideshow|work)$/u })
    ).toBeNull();
    expect(mockRequested).toEqual([cid(1)]);
  });
});
