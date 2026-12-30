import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import {
  AdditionalDetailsSection,
  ArweaveLinkRow,
} from "@/components/the-memes/MemePageAdditionalDetails";
import { render, screen } from "@testing-library/react";

const TestIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg data-testid="section-icon" {...props} />
);

describe("AdditionalDetailsSection", () => {
  it("centers the section icon with its heading", () => {
    render(
      <AdditionalDetailsSection title="Properties" icon={TestIcon}>
        Details
      </AdditionalDetailsSection>
    );

    const heading = screen.getByRole("heading", { name: "Properties" });

    expect(heading.parentElement).toHaveClass("tw-flex", "tw-items-center");
    expect(screen.getByTestId("section-icon")).not.toHaveClass(
      "tw-relative",
      "tw-top-px"
    );
    expect(heading).toBeVisible();
  });
});

describe("ArweaveLinkRow", () => {
  it("uses the page language for Open and preserves explicit link text and the media URL", () => {
    const row = {
      label: "PNG",
      title: "First film",
      url: "https://example.com/art.png",
      openLabel: "Ouvrir First film",
    };
    const { rerender } = render(
      <RouteLanguageContext.Provider value="fr-FR">
        <ArweaveLinkRow row={row} />
      </RouteLanguageContext.Provider>
    );
    const link = screen.getByRole("link", { name: "Ouvrir First film" });
    expect(link).toHaveTextContent("Ouvrir");
    expect(link).toHaveAttribute("href", row.url);
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    rerender(
      <RouteLanguageContext.Provider value="fr-FR">
        <ArweaveLinkRow
          row={{ ...row, openText: "Voir", openLabel: "Voir First film" }}
        />
      </RouteLanguageContext.Provider>
    );
    expect(
      screen.getByRole("link", { name: "Voir First film" })
    ).toHaveTextContent("Voir");
  });
});
