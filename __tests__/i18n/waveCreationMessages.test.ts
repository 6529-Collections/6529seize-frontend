import { t } from "@/i18n/messages";
import { SUPPORTED_LOCALES } from "@/i18n/locales";

// Exercise English fallback with the optional sitewide overlays absent.
// sitewideMessages.test.ts checks the real overlays against the live registry.
jest.mock("@/i18n/catalogs/sitewide/fr-FR.json", () => ({}));
jest.mock("@/i18n/catalogs/sitewide/es-ES.json", () => ({}));
jest.mock("@/i18n/catalogs/sitewide/de-DE.json", () => ({}));

describe("wave creation message fallback", () => {
  it.each(SUPPORTED_LOCALES)(
    "provides visible and accessible Quick Chat copy in %s",
    (locale) => {
      expect(t(locale, "waves.create.quick.firstPost")).toBe("First post");
      expect(t(locale, "waves.create.quick.firstPostRequired")).toBe(
        "Write a first post or add media before continuing."
      );
      expect(t(locale, "waves.create.quick.publicCreatorAdmin")).toContain(
        "You are the administrator."
      );
    }
  );

  it.each(SUPPORTED_LOCALES)(
    "names the manual outcome being removed in %s",
    (locale) => {
      expect(t(locale, "waves.create.outcomes.remove")).toBe("Remove");
      expect(
        t(locale, "waves.create.outcomes.removeNamed", {
          title: "Galería 作品",
        })
      ).toBe("Remove Galería 作品");
    }
  );
});
