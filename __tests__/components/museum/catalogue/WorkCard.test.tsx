import { render, screen } from "@testing-library/react";
import {
  WorkCard,
  WorkThumbnailLink,
} from "@/components/museum/catalogue/WorkCard";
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
