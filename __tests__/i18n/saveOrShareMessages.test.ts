import { MESSAGE_LOCALES } from "@/i18n/locales";
import { getLocaleDictionary } from "@/i18n/localeDictionaries";
import { t, type MessageKey } from "@/i18n/messages";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";

const DOWNLOAD_AND_SHARE_KEYS = [
  "media.saveOrShare",
  "media.saveOrShareNamed",
  "media.saveOrShareMedia",
  "media.saveToPhotos",
  "media.savedToPhotos",
  "media.photosAccessDenied",
  "media.photosSaveFailed",
  "media.photosDismiss",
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
  "media.close",
  "media.cancelDownload",
  "media.downloadComplete",
  "media.downloadDone",
  "media.dismissDownloadComplete",
  "media.downloadFile",
  "media.downloadingFile",
  "media.downloadingProgress",
  "media.openInNewTab",
  "nextgen.token.resolutionLoading",
  "nextgen.token.resolutionComingSoon",
  "nextgen.token.comingSoon",
  "nextgen.token.openResolutionInNewTab",
  "waves.voteInsights.downloadError",
  "waves.voteInsights.downloadErrorDescription",
  "saveToDevice.share",
  "saveToDevice.shareNamed",
  "saveToDevice.shareMedia",
  "saveToDevice.downloadNamed",
  "saveToDevice.savedToGallery",
  "saveToDevice.savedToDownloads",
  "saveToDevice.failed",
  "saveToDevice.denied",
  "saveToDevice.sharePage",
  "saveToDevice.shareAllPages",
  "saveToDevice.shareResolution",
  "saveToDevice.shareTokenImage",
  "saveToDevice.shareTokenImageOptions",
  "saveToDevice.shareAllVoters",
] as const satisfies readonly MessageKey[];

// Accessible names whose control shows only "Save or share" as text or
// tooltip; each must start with those visible words (WCAG 2.5.3).
const NAMES_SHOWN_AS_SAVE_OR_SHARE = [
  ["media.saveOrShareNamed", { name: "photo.png" }],
  ["nextgen.token.saveOrShareResolution", { resolution: "4K" }],
  ["waves.voteInsights.saveOrShareAllVoters", {}],
] as const;

// Web accessible names whose control shows only "Download" as text or
// tooltip, and app names of the Download control where the app saves to
// the phone.
const NAMES_SHOWN_AS_DOWNLOAD = [
  ["media.downloadFile", {}],
  ["saveToDevice.downloadNamed", { name: "photo.png" }],
  ["nextgen.token.downloadImage", {}],
  ["nextgen.token.downloadResolution", { resolution: "4K" }],
] as const;

// Share names in apps that save to the phone, whose control shows only
// "Share" as text or tooltip.
const NAMES_SHOWN_AS_SHARE = [
  ["saveToDevice.shareNamed", { name: "photo.png" }],
  ["saveToDevice.shareResolution", { resolution: "4K" }],
  ["saveToDevice.shareTokenImage", {}],
  ["saveToDevice.shareAllVoters", {}],
] as const;

describe("download and share copy", () => {
  it.each(MESSAGE_LOCALES)("translates every key in %s", (locale) => {
    const dictionary =
      locale === "en-US" ? EN_US_MESSAGES : getLocaleDictionary(locale);
    for (const key of DOWNLOAD_AND_SHARE_KEYS) {
      expect(dictionary?.[key]).toEqual(expect.any(String));
      const value = t(locale, key, {
        name: "x",
        percentage: "40",
        resolution: "4K",
      });
      expect(value.trim()).not.toBe("");
      expect(value).not.toContain("{");
    }
  });

  it.each(MESSAGE_LOCALES)(
    "starts each app name with the visible Save or share words in %s",
    (locale) => {
      const visible = t(locale, "media.saveOrShare");
      for (const [key, params] of NAMES_SHOWN_AS_SAVE_OR_SHARE) {
        expect(t(locale, key, params).startsWith(visible)).toBe(true);
      }
    }
  );

  it.each(MESSAGE_LOCALES)(
    "starts each web name with the visible Download word in %s",
    (locale) => {
      const visible = t(locale, "media.download");
      for (const [key, params] of NAMES_SHOWN_AS_DOWNLOAD) {
        expect(t(locale, key, params).startsWith(visible)).toBe(true);
      }
    }
  );

  it.each(MESSAGE_LOCALES)(
    "starts each app Share name with the visible Share word in %s",
    (locale) => {
      const visible = t(locale, "saveToDevice.share");
      for (const [key, params] of NAMES_SHOWN_AS_SHARE) {
        expect(t(locale, key, params).startsWith(visible)).toBe(true);
      }
    }
  );

  it.each(MESSAGE_LOCALES)(
    "starts the EMMA app name with its tooltip in %s",
    (locale) => {
      const tooltip = t(locale, "emma.review.saveOrShare");
      expect(
        t(locale, "emma.review.saveOrShareAsset", {
          asset: "Artist Airdrops",
        }).startsWith(tooltip)
      ).toBe(true);
      expect(
        t(locale, "emma.review.shareAsset", {
          asset: "Artist Airdrops",
        }).startsWith(t(locale, "emma.review.share"))
      ).toBe(true);
    }
  );
});
