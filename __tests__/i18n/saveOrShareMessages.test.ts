import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { DE_DE_MESSAGES } from "@/i18n/messages/de-DE";
import { EN_GB_MESSAGES } from "@/i18n/messages/en-GB";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { ES_ES_MESSAGES } from "@/i18n/messages/es-ES";
import { FR_FR_MESSAGES } from "@/i18n/messages/fr-FR";

const DICTIONARIES: Readonly<
  Record<string, Partial<Record<MessageKey, string>>>
> = {
  "en-US": EN_US_MESSAGES,
  "en-GB": EN_GB_MESSAGES,
  "fr-FR": FR_FR_MESSAGES,
  "es-ES": ES_ES_MESSAGES,
  "de-DE": DE_DE_MESSAGES,
};

const DOWNLOAD_AND_SHARE_KEYS = [
  "media.saveOrShare",
  "media.saveOrShareNamed",
  "media.saveOrShareMedia",
  "media.download",
  "media.downloading",
  "leaderboard.downloadPage",
  "leaderboard.downloadAllPages",
  "leaderboard.saveOrSharePage",
  "leaderboard.saveOrShareAllPages",
  "nextgen.token.downloadResolution",
  "nextgen.token.downloadImage",
  "nextgen.token.downloadImageOptions",
  "nextgen.token.saveOrShareResolution",
  "nextgen.token.saveOrShareOptions",
  "waves.voteInsights.saveOrShareAllVoters",
] as const satisfies readonly MessageKey[];

// Accessible names whose control shows only "Save or share" as text or
// tooltip; each must start with those visible words (WCAG 2.5.3).
const NAMES_SHOWN_AS_SAVE_OR_SHARE = [
  ["media.saveOrShareNamed", { name: "photo.png" }],
  ["nextgen.token.saveOrShareResolution", { resolution: "4K" }],
  ["waves.voteInsights.saveOrShareAllVoters", {}],
] as const;

describe("download and share copy", () => {
  it.each(SUPPORTED_LOCALES)("translates every key in %s", (locale) => {
    for (const key of DOWNLOAD_AND_SHARE_KEYS) {
      expect(DICTIONARIES[locale]?.[key]).toEqual(expect.any(String));
      const value = t(locale, key, { name: "x", resolution: "4K" });
      expect(value.trim()).not.toBe("");
      expect(value).not.toContain("{");
    }
  });

  it.each(SUPPORTED_LOCALES)(
    "starts each app name with the visible Save or share words in %s",
    (locale) => {
      const visible = t(locale, "media.saveOrShare");
      for (const [key, params] of NAMES_SHOWN_AS_SAVE_OR_SHARE) {
        expect(t(locale, key, params).startsWith(visible)).toBe(true);
      }
    }
  );
});
