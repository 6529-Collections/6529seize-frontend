// Upload sizes use decimal units. The preview shows up to two decimals,
// while the progress panel keeps its single decimal for KB and above.
import { formatNumber } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";

export function formatUploadSize(
  locale: MessageLocale,
  bytes: number,
  mode: "preview" | "progress" = "preview"
): string {
  let size = bytes;
  let unit = t(locale, "waves.artSubmission.upload.bytes");
  if (bytes >= 1_000_000_000) {
    size = bytes / 1_000_000_000;
    unit = t(locale, "linkPreview.file.size.unit.GB");
  } else if (bytes >= 1_000_000) {
    size = bytes / 1_000_000;
    unit = t(locale, "linkPreview.file.size.unit.MB");
  } else if (bytes >= 1_000) {
    size = bytes / 1_000;
    unit = t(locale, "linkPreview.file.size.unit.KB");
  }
  const fixedDecimal = mode === "progress" && bytes >= 1_000;
  return t(locale, "linkPreview.file.size.value", {
    value: formatNumber(locale, size, {
      minimumFractionDigits: fixedDecimal ? 1 : 0,
      maximumFractionDigits: fixedDecimal ? 1 : 2,
    }),
    unit,
  });
}
