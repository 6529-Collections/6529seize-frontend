import { selectCountKey } from "@/i18n/count-key";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { markdownToPlainText } from "@/helpers/waves/waveDescriptionPreview";
import { formatInteger } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

const COMPACT_PREVIEW_MAX_LENGTH = 240;

type CompactPreviewDrop = Omit<ApiDrop, "parts"> & {
  readonly parts?: ApiDrop["parts"] | null;
};

const truncateCompactPreviewText = (value: string): string =>
  value.length > COMPACT_PREVIEW_MAX_LENGTH
    ? `${value.slice(0, COMPACT_PREVIEW_MAX_LENGTH).trimEnd()}...`
    : value;

export const getBoostedDropBoostLabel = (
  boosts: number,
  locale: MessageLocale
): string =>
  t(
    locale,
    selectCountKey(locale, boosts, {
      one: "home.boostedDrop.boostCount.one",
      other: "home.boostedDrop.boostCount.many",
      few: "home.boostedDrop.boostCount.few",
    }),
    { count: formatInteger(locale, boosts) }
  );

export const getBoostedDropAuthorLabel = (
  handle: string | null | undefined,
  locale: MessageLocale
): string => {
  const trimmedHandle = handle?.trim() ?? "";

  if (trimmedHandle.length > 0) {
    return trimmedHandle;
  }

  return t(locale, "home.boostedDrop.anonymousAuthor");
};

export const getBoostedDropOpenLabel = (
  authorHandle: string | null | undefined,
  locale: MessageLocale
): string =>
  t(locale, "home.boostedDrop.openDrop", {
    author: getBoostedDropAuthorLabel(authorHandle, locale),
  });

export const getBoostedDropCompactAuthorLabel = (
  authorHandle: string | null | undefined,
  locale: MessageLocale
): string =>
  t(locale, "home.boostedDrop.compactAuthor", {
    author: getBoostedDropAuthorLabel(authorHandle, locale),
  });

export const getBoostedDropCompactPreviewText = ({
  parts,
  title,
}: CompactPreviewDrop): string | null => {
  const trimmedTitle = title?.trim() ?? "";
  const content =
    (parts ?? [])
      .map((part) => markdownToPlainText(part.content ?? ""))
      .find((partText) => partText.length > 0) ?? "";

  let previewText = content;
  if (
    trimmedTitle.length > 0 &&
    content.length > 0 &&
    trimmedTitle !== content
  ) {
    previewText = `${trimmedTitle}: ${content}`;
  } else if (trimmedTitle.length > 0) {
    previewText = trimmedTitle;
  }

  return previewText.length > 0
    ? truncateCompactPreviewText(previewText)
    : null;
};
