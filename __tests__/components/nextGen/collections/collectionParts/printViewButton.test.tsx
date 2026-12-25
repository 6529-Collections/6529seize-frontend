import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import NextGenCollectionComponent, {
  printViewButton,
} from "@/components/nextGen/collections/collectionParts/NextGenCollection";
import { NextgenCollectionView } from "@/types/enums";
import { fireEvent, render, screen } from "@testing-library/react";

jest.mock("@/app/nextgen/collection/[collection]/useShallowRedirect", () => ({
  useShallowRedirect: jest.fn(),
}));
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: () => ({ setTitle: jest.fn() }),
}));
jest.mock("@/components/nextGen/collections/NextGenNavigationHeader", () =>
  jest.fn(() => null)
);
jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionArt",
  () => jest.fn(() => null)
);
jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionArtist",
  () => jest.fn(() => null)
);
jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionDetails",
  () =>
    jest.fn(({ view }: { view: NextgenCollectionView }) => (
      <div data-testid="collection-view">{view}</div>
    ))
);
jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionHeader",
  () => jest.fn(() => null)
);
jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionSlideshow",
  () => jest.fn(() => null)
);

describe("printViewButton", () => {
  it("localizes the visible view without changing its navigation value", () => {
    const setView = jest.fn();
    render(
      <RouteLanguageContext.Provider value="fr-FR">
        {printViewButton(
          NextgenCollectionView.RARITY,
          NextgenCollectionView.RARITY,
          setView
        )}
        {printViewButton(
          NextgenCollectionView.RARITY,
          NextgenCollectionView.TOP_TRAIT_SETS,
          setView
        )}
        {printViewButton(
          NextgenCollectionView.RARITY,
          NextgenCollectionView.DISPLAY_CENTER,
          setView
        )}
        {printViewButton(
          NextgenCollectionView.RARITY,
          NextgenCollectionView.LISTINGS_AND_OFFERS,
          setView
        )}
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByRole("button", { name: "Rareté" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(
      screen.getByRole("button", { name: "Centre d’affichage" })
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Annonces et offres" })
    ).toBeEnabled();
    fireEvent.click(
      screen.getByRole("button", { name: "Ensembles de traits" })
    );
    expect(setView).toHaveBeenCalledWith(NextgenCollectionView.TOP_TRAIT_SETS);
  });

  it("highlights current view and triggers setView on click", () => {
    const setView = jest.fn();
    render(
      printViewButton(
        NextgenCollectionView.ABOUT,
        NextgenCollectionView.ABOUT,
        setView
      )
    );
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("aria-current", "page");
    expect(button).toHaveClass("tw-border-primary-400", "tw-text-iron-100");
    fireEvent.click(button);
    expect(setView).toHaveBeenCalledWith(NextgenCollectionView.ABOUT);
  });

  it("renders unselected state and calls setView with provided value", () => {
    const setView = jest.fn();
    render(
      printViewButton(
        NextgenCollectionView.ABOUT,
        NextgenCollectionView.PROVENANCE,
        setView
      )
    );
    const button = screen.getByRole("button");
    expect(button).not.toHaveAttribute("aria-current");
    expect(button).toHaveClass("tw-border-transparent", "tw-text-iron-400");
    fireEvent.click(button);
    expect(setView).toHaveBeenCalledWith(NextgenCollectionView.PROVENANCE);
  });
});

describe("NextGenCollectionComponent navigation", () => {
  it("reads the view after a view-named collection slug on popstate", () => {
    window.history.replaceState(
      {},
      "",
      "/nextgen/collection/provenance/provenance"
    );
    render(
      <NextGenCollectionComponent
        collection={{ name: "Provenance", mint_count: 0 } as any}
        initialView={NextgenCollectionView.PROVENANCE}
      />
    );

    expect(screen.getByTestId("collection-view")).toHaveTextContent(
      NextgenCollectionView.PROVENANCE
    );

    window.history.replaceState({}, "", "/nextgen/collection/provenance");
    fireEvent.popState(window);

    expect(screen.getByTestId("collection-view")).toHaveTextContent(
      NextgenCollectionView.OVERVIEW
    );

    window.history.replaceState(
      {},
      "",
      "/nextgen/collection/provenance/provenance"
    );
    fireEvent.popState(window);

    expect(screen.getByTestId("collection-view")).toHaveTextContent(
      NextgenCollectionView.PROVENANCE
    );
  });
});
