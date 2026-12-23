import { render, screen } from "@testing-library/react";
import ArtworkDocumentationLayout, {
  generateMetadata,
} from "@/app/artwork-documentation/layout";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { loadLocaleMessages } from "@/i18n/messages";

it("updates the documentation region name without changing the server metadata", async () => {
  await loadLocaleMessages("fr-FR");
  const layout = (
    <ArtworkDocumentationLayout>
      <p>Artist text</p>
    </ArtworkDocumentationLayout>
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
  expect(region).toHaveAttribute("lang", "fr-FR");
  expect(region).toHaveTextContent("Artist text");
  expect(generateMetadata()).toMatchObject({
    title: "Artwork documentation",
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  });
});
