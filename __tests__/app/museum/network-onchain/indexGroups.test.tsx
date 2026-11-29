// The index's groups (plain collection headings, the accession line, live
// generators, collapsed long lists) and the disclosures FilterableGroups
// draws for long groups.
import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  FilterableGroups,
  type FilterableGroup,
} from "@/app/museum/network-onchain/_components/FilterableGroups";
import { indexGroups } from "@/app/museum/network-onchain/_components/indexGroups";
import { filterCopy } from "@/app/museum/network-onchain/_components/OnchainParts";
import { onchainMuseumView } from "@/app/museum/network-onchain/_components/view";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  extendedSnapshot,
  GENERATOR,
} from "@/__tests__/lib/museum/onchain/extendedFixture";

const locale = DEFAULT_LOCALE;

describe("indexGroups", () => {
  it("leads with pictured accessions and names groups in plain words", async () => {
    const view = onchainMuseumView(await extendedSnapshot());
    const groups = indexGroups(view);
    const [first, second] = groups;
    expect(first).toMatchObject({
      key: "work-collection",
      anchor: "entities-work-collection",
      kicker: t(locale, "museum.onchain.works.collection"),
      intro: t(locale, "museum.onchain.index.collectionIntro"),
      layout: "gallery",
      descriptionLabelId: "entities-work-collection-accession",
    });
    expect(first?.items.map((item) => item.label)).toEqual(["Take the Key!"]);
    expect(first?.items[0]?.image).toBeDefined();
    // The Casey Reas works share their artist; they are generative, with no
    // published image, and each line links its live generator.
    expect(second).toMatchObject({
      heading: t(locale, "museum.onchain.index.generativeHeading", {
        name: "Casey Reas",
      }),
      intro: undefined,
      noImageNote: t(locale, "museum.onchain.index.generativeCaption"),
    });
    expect(second?.items[0]).toMatchObject({
      label: "CENTURY #31",
      secondary:
        "On-chain generative software associated with an ERC-721 token on Ethereum",
      action: {
        href: GENERATOR,
        label: t(locale, "museum.onchain.index.liveGenerator"),
        accessibleName: t(locale, "museum.onchain.index.liveGeneratorFor", {
          title: "CENTURY #31",
        }),
      },
    });
    // Media references open behind a disclosure.
    expect(
      groups.find((group) => group.key === "entities:digital_object")?.preview
    ).toBe(0);
    expect(
      groups.find((group) => group.key === "entities:artist")?.preview
    ).toBeUndefined();
  });
});

function group(count: number, preview?: number): FilterableGroup {
  return {
    key: "texts",
    anchor: "texts-policies",
    heading: "Policies",
    preview,
    items: Array.from({ length: count }, (_, index) => ({
      key: `item-${index}`,
      href: `/museum/network-onchain/records/${index}`,
      label: `Text ${index + 1}`,
      secondary: "Essay",
    })),
  };
}

describe("FilterableGroups", () => {
  const copy = { ...filterCopy(), showFewer: "Show fewer" };

  it("shows the first entries and the rest behind Show all", () => {
    const { container } = render(
      <FilterableGroups groups={[group(12, 10)]} copy={copy} />
    );
    const lists = screen.getAllByRole("list", { name: /^Policies/u });
    expect(within(lists[0]!).getAllByRole("listitem")).toHaveLength(10);
    const details = container.querySelector("details");
    expect(details).not.toBeNull();
    expect(details?.open).toBe(false);
    expect(within(details!).getByText("Show all 12")).toBeInTheDocument();
    expect(details?.querySelectorAll("li")).toHaveLength(2);
  });

  it("collapses a whole list, and shows every match while filtering", () => {
    const { container } = render(
      <FilterableGroups groups={[group(30, 0)]} copy={copy} />
    );
    expect(container.querySelectorAll("details li")).toHaveLength(30);
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Text" },
    });
    expect(container.querySelector("details")).toBeNull();
    expect(
      within(screen.getByRole("list", { name: /^Policies/u })).getAllByRole(
        "listitem"
      )
    ).toHaveLength(30);
  });

  it("draws no disclosure for a short group", () => {
    const { container } = render(
      <FilterableGroups groups={[group(4, 10)]} copy={copy} />
    );
    expect(container.querySelector("details")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });
});
