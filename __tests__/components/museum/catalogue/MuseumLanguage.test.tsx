import { act, render, screen } from "@testing-library/react";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import {
  MuseumLanguage,
  MuseumDecision,
  MuseumPeriod,
  OmittedMedia,
} from "@/components/museum/catalogue/MuseumLanguage";
import {
  museumDay,
  museumInteger,
  museumText,
} from "@/components/museum/catalogue/museumText";
import { SearchBox } from "@/components/museum/catalogue/SearchBox";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";

afterEach(() => {
  act(() => saveLanguagePreference(null));
});

it("switches the public labels and display values without changing the catalogue record or structured data", async () => {
  await loadLocaleMessages("de-DE");
  saveLanguagePreference("en-US");
  const { container } = render(
    <MuseumLanguage className="museum">
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.collection.title",
            href: "/museum/network/collection",
          },
          { label: "CENTURY #31", href: "/museum/network/works/century-31" },
        ]}
      />
      <SearchBox id="search" />
      <StatusLabel status="inCollection" />
      <p>
        {museumText("museum.catalogue.collection.count", {
          count: museumInteger(12345),
        })}
      </p>
      <p>{museumDay("2026-12-19T23:30:00.000Z")}</p>
    </MuseumLanguage>
  );
  const record = () =>
    container.querySelector('script[type="application/ld+json"]')?.textContent;
  const before = record();
  expect(before).toContain("CENTURY #31");
  const link = screen.getByRole("link", { name: "Collection" });
  const input = screen.getByRole("searchbox", { name: "Search the Museum" });
  expect(screen.getByText("12,345 works")).toBeVisible();
  expect(screen.getByText("19 December 2026")).toBeVisible();
  act(() => saveLanguagePreference("de-DE"));
  expect(link).toHaveAccessibleName("Sammlung");
  expect(link).toHaveAttribute("href", "/museum/network/collection");
  expect(input).toHaveAccessibleName("Museum durchsuchen");
  expect(screen.getByText("In der Sammlung")).toBeVisible();
  expect(screen.getByText("12.345 Werke")).toBeVisible();
  expect(screen.getByText("19. Dezember 2026")).toBeVisible();
  expect(screen.getByText("CENTURY #31")).toBeVisible();
  expect(container.firstElementChild).toHaveAttribute("lang", "de-DE");
  expect(record()).toEqual(before);
  act(() => saveLanguagePreference("en-US"));
  expect(link).toHaveAccessibleName("Collection");
  expect(container.firstElementChild).toHaveAttribute("lang", "en-US");
});

it("keeps source titles and descriptions in English inside localized labels", async () => {
  await loadLocaleMessages("de-DE");
  saveLanguagePreference("de-DE");
  const { container } = render(
    <MuseumLanguage className="museum">
      <p>
        <MuseumDecision
          titleOnly
          decision={{
            type: "approval",
            title: "Original title",
            ownTitle: true,
          }}
        />
      </p>
      <p>
        <MuseumDecision
          titleOnly={false}
          decision={{ type: "approval", title: "Decision: A new work" }}
        />
      </p>
      <p>
        <MuseumDecision
          titleOnly
          decision={{
            type: "approval",
            title: "Unused",
            titled: false,
            date: "2026-12-19",
          }}
        />
      </p>
      <OmittedMedia suffix=": An early sketch" />
    </MuseumLanguage>
  );
  expect(screen.getByText("Original title")).toHaveAttribute("lang", "en-US");
  const title = screen.getByText("A new work");
  expect(title).toHaveAttribute("lang", "en-US");
  expect(title.parentElement).toHaveTextContent("Genehmigung: A new work");
  expect(
    screen.getByText(/19. Dezember 2026/u).closest("[lang]")
  ).toHaveAttribute("lang", "de-DE");
  expect(screen.getByText(": An early sketch")).toHaveAttribute(
    "lang",
    "en-US"
  );
  expect(container).toHaveTextContent(
    "Medien aus der Eintragsansicht ausgelassen: An early sketch."
  );
});

it("preserves exact vote durations down to milliseconds", async () => {
  await loadLocaleMessages("de-DE");
  saveLanguagePreference("de-DE");
  const { container } = render(
    <p>
      <MuseumPeriod milliseconds={3_660_001} />
    </p>
  );
  expect(container).toHaveTextContent(/1 Stunde.*1 Minute.*0,001 Sekunden/u);
  act(() => saveLanguagePreference("en-US"));
  expect(container).toHaveTextContent(/1 hour.*1 minute.*0.001 seconds/u);
});
