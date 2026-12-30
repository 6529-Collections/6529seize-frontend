import { withoutLocaleDictionary } from "@/__tests__/utils/withoutLocaleDictionary";
import { t } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import PublicWaveDrop from "@/components/waves/PublicWaveDrop";
import type { PublicWaveDrop as PublicWaveDropData } from "@/app/waves/public-wave-drop.server";

const drop: PublicWaveDropData = {
  id: "selected",
  waveId: "wave",
  waveName: "Public Wave",
  author: "artist",
  title: "Selected artwork",
  serialNo: 42,
  publishedAt: "2025-06-15T15:06:40.000Z",
  href: "/waves/wave?drop=selected",
  hasMoreParts: false,
  parts: [
    {
      partNo: 1,
      text: "The specific post, not the latest feed.",
      media: [
        { url: "https://example.com/art.png", mimeType: "image/png" },
        { url: "https://example.com/movie.mp4", mimeType: "video/mp4" },
      ],
    },
  ],
};

it("puts selected content, attribution, publication date and media in server HTML", () => {
  const html = renderToStaticMarkup(<PublicWaveDrop drop={drop} />);
  expect(html).toContain(drop.parts[0]?.text);
  expect(html).toContain("artist");
  expect(html).toContain('dateTime="2025-06-15T15:06:40.000Z"');
  expect(html).toContain("Jun 15, 2025");
  expect(html).toContain("https://example.com/art.png");
  expect(html).toContain("https://example.com/movie.mp4");
  const other = renderToStaticMarkup(
    <PublicWaveDrop
      drop={{
        ...drop,
        id: "other",
        parts: [{ partNo: 1, text: "Different selected post", media: [] }],
      }}
    />
  );
  expect(other).toContain("Different selected post");
  expect(other).not.toContain(drop.parts[0]?.text);
});

it("exposes accessible post and media links and a bounded-storm notice", () => {
  render(<PublicWaveDrop drop={{ ...drop, title: "", hasMoreParts: true }} />);
  expect(
    screen.getByRole("region", { name: "Public Wave" })
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Drop #42" })).toHaveAttribute(
    "href",
    drop.href
  );
  expect(
    screen.getByRole("img", { name: "Drop #42 — image 1" })
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Open attachment 2 (video/mp4)" })
  ).toHaveAttribute("rel", "ugc nofollow noreferrer");
  expect(screen.getByRole("article", { name: "Drop #42" })).toBeInTheDocument();
  expect(screen.getByText("Published Jun 15, 2025 (UTC)")).toBeInTheDocument();
  expect(
    screen.getByText("Connect your wallet to read the rest of this storm.")
  ).toBeInTheDocument();
});

it.each([
  ["en-US", "Jun 15, 2025"],
  ["en-GB", "15 Jun 2025"],
  ["fr-FR", "15 juin 2025"],
  ["es-ES", "15 jun 2025"],
  ["de-DE", "15. Juni 2025"],
] as const)(
  "formats the publication day for %s with translated copy or English fallback",
  (locale, date) => {
    render(<PublicWaveDrop drop={{ ...drop, title: "" }} locale={locale} />);
    expect(
      screen.getByText(t(locale, "waves.publicDrop.published", { date }))
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: t(locale, "waves.publicDrop.title", { number: 42 }),
      })
    ).toBeInTheDocument();
  }
);

it("keeps the local publication date when the dictionary is unavailable", async () => {
  await withoutLocaleDictionary(() => {
    render(<PublicWaveDrop drop={{ ...drop, title: "" }} locale="fr-FR" />);
    expect(
      screen.getByText("Published 15 juin 2025 (UTC)")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Drop #42" })).toBeInTheDocument();
  });
});

it("escapes authored content instead of injecting markup", () => {
  const html = renderToStaticMarkup(
    <PublicWaveDrop
      drop={{
        ...drop,
        parts: [{ partNo: 1, text: '<script>alert("x")</script>', media: [] }],
      }}
    />
  );
  expect(html).not.toContain("<script>");
  expect(html).toContain("&lt;script&gt;");
});
