import "@/i18n/namespaces/drop-forge";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import DropForgeLinkCard from "@/components/drop-forge/DropForgeLinkCard";
import {
  getOpenableMediaUrl,
  MEDIA_SOURCE_CARD_CLASS,
} from "@/components/drop-forge/craft/craft-claim-helpers";

export default function MediaSourceLinkCard({
  label,
  url,
  emptyText = "—",
}: Readonly<{
  label: string;
  url: string | null | undefined;
  emptyText?: string;
}>) {
  const locale = useBrowserLocale();

  const trimmedUrl = url?.trim() ?? "";
  const openableUrl = getOpenableMediaUrl(trimmedUrl || undefined);

  return (
    <DropForgeLinkCard
      label={label}
      displayValue={trimmedUrl}
      emptyText={emptyText}
      copyValue={trimmedUrl}
      openUrl={openableUrl}
      copyLabel={t(locale, "dropForge.copyLabel", { label: `${label}` })}
      openLabel={t(locale, "dropForge.openLabelNewTab", { label: `${label}` })}
      cardClassName={MEDIA_SOURCE_CARD_CLASS}
    />
  );
}
