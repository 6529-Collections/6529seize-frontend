import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatPercent } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { composition } from "./profileChartModel";

export default function ProfileScoreSplit({
  tdh,
  rep,
}: {
  readonly tdh: number;
  readonly rep: number;
}) {
  const locale = useBrowserLocale();
  const split = composition(tdh, rep);
  function percent(amount: number, units: number) {
    if (amount > 0 && units === 0)
      return t(locale, "identityPage.scale.less", {
        value: formatPercent(locale, 0.001),
      });
    if (amount < tdh + rep && units === 1000)
      return t(locale, "identityPage.scale.more", {
        value: formatPercent(locale, 0.999),
      });
    return formatPercent(locale, units / 1000);
  }
  return (
    <div className="tw-col-span-full tw-mt-2 tw-min-w-0 tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-pb-2 tw-text-xs">
      {split && (
        <div
          aria-hidden="true"
          data-score-split=""
          className="tw-flex tw-h-2 tw-overflow-hidden tw-rounded-sm"
        >
          <span className="tw-bg-[#72ecd2]" style={{ flex: tdh }} />
          <span className="tw-bg-[#c1a5ff]" style={{ flex: rep }} />
        </div>
      )}
      <div className="tw-mt-1.5 tw-flex tw-flex-wrap tw-justify-between tw-gap-x-2 tw-gap-y-1 tw-font-semibold">
        <span>
          <span
            aria-hidden="true"
            className="tw-me-1 tw-inline-block tw-size-2 tw-rounded-full tw-bg-[#72ecd2]"
          />
          {t(locale, "identityPage.scale.tdh", {
            count: formatInteger(locale, tdh),
          })}{" "}
          {split && (
            <span className="tw-text-[#72ecd2]">
              {percent(tdh, split.tdhUnits)}
            </span>
          )}
        </span>
        <span>
          <span
            aria-hidden="true"
            className="tw-me-1 tw-inline-block tw-size-2 tw-rounded-full tw-bg-[#c1a5ff]"
          />
          {t(locale, "identityPage.scale.rep", {
            count: formatInteger(locale, rep),
          })}{" "}
          {split && (
            <span className="tw-text-[#c1a5ff]">
              {percent(rep, split.repUnits)}
            </span>
          )}
        </span>
      </div>
      {!split && (
        <span>
          {t(
            locale,
            rep < 0 ? "identityPage.scale.negative" : "identityPage.scale.empty"
          )}
        </span>
      )}
    </div>
  );
}
