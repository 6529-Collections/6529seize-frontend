import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatPercent } from "@/i18n/format";
import Link from "next/link";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { composition } from "./profileChartModel";

export type ScoreSummary = {
  readonly handle: string | null;
};

export default function ProfileScoreSplit({
  tdh,
  rep,
  compact = false,
  handle,
}: {
  readonly handle?: string | null | undefined;
  readonly compact?: boolean | undefined;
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
  const bar = split && (
    <div
      aria-hidden="true"
      data-score-split=""
      className={`tw-flex tw-h-[5px] tw-overflow-hidden ${compact ? "tw-rounded-sm" : "[&>span]:tw-rounded-full"} ${tdh && rep ? "tw-gap-[3px]" : ""}`}
    >
      <span className="tw-bg-[#72ecd2]" style={{ flex: tdh }} />
      <span className="tw-bg-[#c1a5ff]" style={{ flex: rep }} />
    </div>
  );
  const message = !split && (
    <span>
      {t(
        locale,
        rep < 0 ? "identityPage.scale.negative" : "identityPage.scale.empty"
      )}
    </span>
  );
  function label(id: "tdh" | "rep", value: number, units: number) {
    const content = (
      <>
        <span>
          <span
            aria-hidden="true"
            className={`tw-me-1 tw-inline-block tw-size-2 tw-rounded-full ${id === "tdh" ? "tw-bg-[#72ecd2]" : "tw-bg-[#c1a5ff]"}`}
          />
          {tRich(locale, `identityPage.scale.${id}`, {
            count: (
              <bdi key="count" className="tw-font-semibold tw-text-iron-50">
                {formatInteger(locale, value)}
              </bdi>
            ),
          })}
        </span>{" "}
        <bdi
          className={
            id === "tdh"
              ? "tw-font-semibold tw-text-[#72ecd2]"
              : "tw-font-semibold tw-text-[#c1a5ff]"
          }
        >
          {percent(value, units)}
        </bdi>
      </>
    );
    const style = `tw-flex tw-min-w-0 tw-flex-wrap tw-items-baseline tw-gap-x-1.5 ${id === "rep" ? "tw-justify-end tw-text-end" : ""}`;
    if (!handle) return <div className={style}>{content}</div>;
    return (
      <Link
        href={`/${encodeURIComponent(handle)}${id === "tdh" ? "/collected" : ""}`}
        className={`${style} tw-text-iron-400 tw-no-underline hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300`}
      >
        {content}
      </Link>
    );
  }
  const labelSpacing = compact
    ? "tw-mt-2 max-[390px]:tw-tracking-tight"
    : "tw-mt-2.5";
  const captionClass = compact
    ? "tw-mt-[13px]"
    : "tw-mt-[13px] tw-text-sm tw-font-normal tw-leading-[21px] tw-text-iron-400";
  return (
    <div className={captionClass}>
      {!compact && tdh === 0 && rep === 0 && (
        <div
          aria-hidden="true"
          className="tw-mb-2.5 tw-h-[5px] tw-rounded-full tw-bg-iron-800"
        />
      )}
      {bar}
      {split && (
        <div
          className={`${labelSpacing} tw-flex tw-justify-between tw-gap-x-2`}
        >
          {label("tdh", tdh, split.tdhUnits)}
          {label("rep", rep, split.repUnits)}
        </div>
      )}
      {message}
    </div>
  );
}
