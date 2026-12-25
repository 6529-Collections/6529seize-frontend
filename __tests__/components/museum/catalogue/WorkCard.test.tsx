import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  workCaptionText,
  WorkCard,
  WorkThumbnailLink,
} from "@/components/museum/catalogue/WorkCard";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { ArtworkViewer } from "@/components/museum/catalogue/ArtworkViewer";
import type { CatalogueWork } from "@/lib/museum/catalogue/types";

jest.mock("@/components/museum/catalogue/verifiedImage", () => ({
  useVerifiedImage: () => ({
    state: { kind: "verified", url: "blob:card", width: 640 },
    retry: () => undefined,
  }),
}));

const work = {
  id: "6529NM-W-0029",
  href: "/museum/network/works/6529NM-W-0029",
  title: "Themes and Variations #210",
  artists: [
    { label: "Vera Molnár", href: "/museum/network/artists/vera-molnar" },
  ],
  date: "2023",
  status: "inCollection",
  pathFact: null,
  liveView: null,
  playable: null,
  image: {
    key: "6529NM-W-0029",
    altText: "Lines in cobalt blue and warm white",
    derivatives: [
      {
        width: 640,
        height: 640,
        cid: "bafkreicard",
        sha256: "00".repeat(32),
        byteSize: 1024,
      },
    ],
    aspectRatio: 1,
  },
} as unknown as CatalogueWork;

afterEach(() => {
  act(() => saveLanguagePreference(null));
});

it("keeps catalogue names, title and date intact in localized thumbnail and full-screen captions", async () => {
  await loadLocaleMessages("de-DE");
  saveLanguagePreference("en-US");
  const pair = {
    ...work,
    artists: [
      ...work.artists,
      { label: "Ada", href: "/museum/network/artists/ada" },
    ],
  };
  if (pair.image === null) throw new Error("The caption test needs an image");
  render(
    <>
      <WorkThumbnailLink work={pair} />
      <ArtworkViewer
        size="hero"
        image={pair.image}
        caption={workCaptionText(pair)}
      />
    </>
  );
  const thumbnail = screen.getByRole("link", {
    name: "Vera Molnár and Ada, Themes and Variations #210, 2023",
  });
  fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
  act(() => saveLanguagePreference("de-DE"));
  const caption = "Vera Molnár und Ada, Themes and Variations #210, 2023";
  expect(thumbnail).toHaveAccessibleName(caption);
  expect(
    screen.getByRole("dialog", { name: caption + ", Vollbild" })
  ).toHaveTextContent(caption);
});

describe("WorkCard", () => {
  it("lays the work's link over the whole card, image included", () => {
    render(<WorkCard work={work} />);
    // The italic title makes its own text run in the computed name.
    const link = screen.getByRole("link", {
      name: /^Vera Molnár, Themes and Variations #210 ?, 2023$/u,
    });
    expect(link).toHaveAttribute("href", work.href);
    // The layer exists only with content, and sits above the thumbnail.
    expect(link.className).toContain("after:tw-content-['']");
    expect(link.className).toContain("after:tw-inset-0");
    expect(link.className).toContain("after:tw-z-10");
    expect(
      screen.getByRole("img", { name: "Lines in cobalt blue and warm white" })
    ).toBeInTheDocument();
  });
});

describe("WorkThumbnailLink", () => {
  it("opens the work, named by its caption", () => {
    render(<WorkThumbnailLink work={work} />);
    expect(
      screen.getByRole("link", {
        name: "Vera Molnár, Themes and Variations #210, 2023",
      })
    ).toHaveAttribute("href", work.href);
  });
});
