import { render, screen } from "@testing-library/react";
import ArtworkDocumentationLayout, {
  generateMetadata,
} from "@/app/artwork-documentation/layout";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { loadLocaleMessages } from "@/i18n/messages";

it("updates the documentation region name without changing the server metadata", async () => {
  await loadLocaleMessages("fr-FR");
  const layout = (
    <div lang="en-US">
      <ArtworkDocumentationLayout>
        <p>Artist text</p>
        <p lang="it">Testo originale</p>
      </ArtworkDocumentationLayout>
    </div>
  );
  const { rerender } = render(
    <RouteLanguageContext.Provider value="en-US">
      {layout}
    </RouteLanguageContext.Provider>
  );
  const region = screen.getByRole("region", { name: "Artwork documentation" });
  rerender(
    <RouteLanguageContext.Provider value="fr-FR">
      {layout}
    </RouteLanguageContext.Provider>
  );
  expect(region).toHaveAccessibleName("Documentation de l’œuvre");
  expect(region).not.toHaveAttribute("lang");
  expect(screen.getByText("Documentation de l’œuvre")).toHaveAttribute(
    "lang",
    "fr-FR"
  );
  expect(screen.getByText("Artist text").closest("[lang]")).toHaveAttribute(
    "lang",
    "en-US"
  );
  expect(screen.getByText("Testo originale")).toHaveAttribute("lang", "it");
  expect(generateMetadata()).toMatchObject({
    title: "Artwork documentation",
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  });
});

it("marks the US English fallback on the region label alone", async () => {
  await loadLocaleMessages("en-GB");
  render(
    <RouteLanguageContext.Provider value="en-GB">
      <ArtworkDocumentationLayout>
        <p>Artist text</p>
      </ArtworkDocumentationLayout>
    </RouteLanguageContext.Provider>
  );
  const region = screen.getByRole("region", { name: "Artwork documentation" });
  expect(region).not.toHaveAttribute("lang");
  expect(screen.getByText("Artwork documentation")).toHaveAttribute(
    "lang",
    "en-US"
  );
});
