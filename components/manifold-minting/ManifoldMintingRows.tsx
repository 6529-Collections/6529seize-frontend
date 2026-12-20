import type { ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/art-browse";

export function MetadataRow({
  label,
  value,
}: {
  readonly label: ReactNode;
  readonly value: ReactNode;
}) {
  return (
    <tr className="tw-border-b tw-border-white/5 last:tw-border-b-0">
      <td className="tw-h-[46px] tw-w-[45%] tw-py-2 tw-pr-4 tw-align-middle">
        {label}
      </td>
      <td className="tw-h-[46px] tw-w-[55%] tw-py-2 tw-align-middle">
        {value}
      </td>
    </tr>
  );
}

export function MintSummaryRow({
  title,
  value,
}: {
  readonly title: string;
  readonly value: ReactNode;
}) {
  const uiLocale = useBrowserLocale();

  return (
    <table className="tw-w-full tw-border-separate tw-border-spacing-0">
      <thead className="tw-sr-only">
        <tr>
          <th scope="col">{t(uiLocale, "artBrowse.labelColumn")}</th>
          <th scope="col">{t(uiLocale, "artBrowse.valueColumn")}</th>
        </tr>
      </thead>
      <tbody>
        <MetadataRow label={title} value={<b>{value}</b>} />
      </tbody>
    </table>
  );
}
