import { render, screen } from "@testing-library/react";
import {
  ArticleByline,
  ArticleSection,
  ArticleVideoFallback,
} from "@/components/migrated-wordpress/ArticleLabels";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "fr-FR",
}));

it("keeps the author's link and UTC publication date in a localized byline", () => {
  render(
    <article lang="en-US">
      <ArticleSection section="News" />
      <ArticleByline
        author={{ href: "https://example.com/author", label: "Author" }}
        publishedAt="2023-02-24T00:30:00+02:00"
        readingTimeMinutes={1}
      />
      <ArticleVideoFallback />
    </article>
  );
  expect(screen.getByText("Actualités")).toHaveAttribute("lang", "fr-FR");
  const author = screen.getByRole("link", { name: "Author" });
  expect(author).toHaveAttribute("href", "https://example.com/author");
  expect(author.parentElement).toHaveTextContent("Par Author");
  expect(screen.getByText("23 février 2023")).toHaveAttribute(
    "datetime",
    "2023-02-24T00:30:00+02:00"
  );
  expect(screen.getByText("1 minute")).toHaveAttribute("lang", "fr-FR");
  expect(
    screen.getByText(
      "Votre navigateur ne prend pas en charge les vidéos intégrées."
    )
  ).toHaveAttribute("lang", "fr-FR");
});
