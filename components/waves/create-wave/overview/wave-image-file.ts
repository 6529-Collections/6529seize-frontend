import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/artwork-feedback";
export const WAVE_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
];

export function getWaveImageFileError(
  file: File,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  if (!WAVE_IMAGE_TYPES.includes(file.type))
    return t(locale, "artworkFeedback.waveType");
  if (file.size > 10485760) return t(locale, "artworkFeedback.waveSize");
  return null;
}
