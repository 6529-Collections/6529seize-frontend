import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { DROP_FORGE_ADMIN_MESSAGES } from "@/i18n/messages/drop-forge-admins";

// Exercise English fallback with the optional sitewide overlays absent.
// sitewideMessages.test.ts checks the real overlays against the live registry.
jest.mock("@/i18n/catalogs/sitewide/fr-FR.json", () => ({}));
jest.mock("@/i18n/catalogs/sitewide/es-ES.json", () => ({}));
jest.mock("@/i18n/catalogs/sitewide/de-DE.json", () => ({}));

it.each(SUPPORTED_LOCALES)(
  "keeps admin copy and accessible names available in %s",
  (locale) => {
    for (const key of Object.keys(DROP_FORGE_ADMIN_MESSAGES) as Array<
      keyof typeof DROP_FORGE_ADMIN_MESSAGES
    >) {
      const expected =
        locale === "en-GB" && key === "dropForge.admins.ownerRequired"
          ? "Only the contract owner can authorise this transaction."
          : DROP_FORGE_ADMIN_MESSAGES[key];
      expect(t(locale, key)).toBe(expected);
    }
    expect(
      t(locale, "dropForge.admins.revokeLabel", { address: "0x123" })
    ).toBe("Revoke admin 0x123");
    expect(t(locale, "dropForge.admins.confirmAdd")).toBe("Confirm Add Admin");
    expect(t(locale, "dropForge.admins.confirmRevoke")).toBe("Confirm Revoke");
  }
);
