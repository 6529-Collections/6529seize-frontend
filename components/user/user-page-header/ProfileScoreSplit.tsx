import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatPercent } from "@/i18n/format";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatRaters } from "../utils/stats/user-stats-row.messages";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { composition } from "./profileChartModel";

export type ScoreSummary = {
  readonly handle: string | null;
  readonly gain: ReactNode;
  readonly raters: number | null;
};

export default function ProfileScoreSplit({
  tdh,
  rep,
  summary,
  detailed = false,
}: {
  readonly summary?: ScoreSummary | undefined;
  readonly detailed?: boolean;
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
      className={`tw-flex tw-overflow-hidden tw-rounded-sm ${summary ? "tw-h-[5px]" : "tw-h-2"} ${summary && tdh && rep ? "tw-gap-[3px]" : ""}`}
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
  if (summary) {
    const { handle, gain, raters } = summary;
    function label(
      id: "tdh" | "rep",
      value: number,
      units: number | undefined
    ) {
      const share = units !== undefined && (
        <bdi
          key="share"
          className={
            id === "tdh"
              ? "tw-font-semibold tw-text-[#72ecd2]"
              : "tw-font-semibold tw-text-[#c1a5ff]"
          }
        >
          {percent(value, units)}
        </bdi>
      );
      const figure = tRich(locale, `identityPage.scale.${id}`, {
        count: detailed ? (
          <bdi key="count" className="tw-font-semibold tw-text-iron-50">
            {formatInteger(locale, value)}
          </bdi>
        ) : (
          share
        ),
      });
      const content = (
        <>
          <span>{figure}</span>
          {detailed && share}
          {detailed && id === "tdh" && gain}
          {detailed && id === "rep" && raters !== null && (
            <span>{formatRaters(raters, locale)}</span>
          )}
        </>
      );
      const style = detailed
        ? "tw-flex tw-flex-col tw-items-start"
        : "tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-2";
      if (!handle || detailed) return <div className={style}>{content}</div>;
      return (
        <Link
          href={`/${encodeURIComponent(handle)}${id === "tdh" ? "/collected" : ""}`}
          className={`${style} tw-text-iron-400 tw-no-underline hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300`}
        >
          {content}
        </Link>
      );
    }
    return (
      <div
        className={
          detailed
            ? "tw-mt-[13px] tw-text-[13px] tw-leading-[21px] tw-text-iron-400"
            : "tw-mt-2"
        }
      >
        {bar}
        {(split !== null || detailed) && (
          <div
            className={
              detailed
                ? "tw-mt-2 tw-grid tw-grid-cols-2 tw-gap-2"
                : "tw-mt-2 tw-grid tw-grid-cols-[minmax(0,1fr)_minmax(0,max-content)] tw-gap-x-2"
            }
          >
            {label("tdh", tdh, split?.tdhUnits)}
            {label("rep", rep, split?.repUnits)}
          </div>
        )}
        {message}
      </div>
    );
  }
  return (
    <div className="tw-mt-3.5 tw-min-w-0 tw-text-xs">
      {bar}
      <div className="tw-mt-2 tw-flex tw-justify-between tw-gap-x-2 tw-font-semibold">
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
        <span className="tw-text-end">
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
      {message}
    </div>
  );
}
