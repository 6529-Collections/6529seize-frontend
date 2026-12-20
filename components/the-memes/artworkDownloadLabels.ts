import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export function getArtworkDownloadLabels(locale: SupportedLocale) {
  return {
    cancelDownload: t(locale, "theMemes.detail.art.download.cancelDownload"),
    complete: t(locale, "theMemes.detail.art.download.complete"),
    dismissComplete: t(locale, "theMemes.detail.art.download.dismissComplete"),
    download: t(locale, "theMemes.detail.art.download.download"),
    downloadComplete: t(
      locale,
      "theMemes.detail.art.download.downloadComplete"
    ),
    downloadFile: t(locale, "theMemes.detail.art.download.downloadFile"),
    downloading: t(locale, "theMemes.detail.art.download.downloading"),
    downloadingFile: t(locale, "theMemes.detail.art.download.downloadingFile"),
    downloadingProgress: (percentage: number) =>
      t(locale, "theMemes.detail.art.download.downloadingProgress", {
        percentage: formatInteger(locale, percentage),
      }),
  };
}
