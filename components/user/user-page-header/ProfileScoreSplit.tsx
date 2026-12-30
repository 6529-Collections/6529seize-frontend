import { Fragment } from "react";
import Link from "next/link";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatPercent } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import type { composition } from "./profileChartModel";
import ProfileLevelTooltip from "./ProfileLevelTooltip";

export type ScoreSummary = {
  readonly handle: string | null;
};

export default function ProfileScoreSplit({
  tdh,
  rep,
  split,
  progress,
  handle,
}: {
  readonly handle?: string | null | undefined;
  readonly progress: number | undefined;
  readonly tdh: number;
  readonly rep: number;
  readonly split: ReturnType<typeof composition>;
}) {
  const locale = useBrowserLocale();
  const captionClass =
    "tw-mt-3 tw-text-[13px] tw-font-normal tw-leading-5 tw-text-iron-400 md:tw-mt-4";
  if (!split) {
    return (
      <div className={captionClass}>
        {t(
          locale,
          rep < 0 ? "identityPage.scale.negative" : "identityPage.scale.empty"
        )}
        {progress !== undefined && (
          <div
            aria-hidden="true"
            className="tw-my-2 tw-h-2 tw-overflow-hidden tw-rounded-full tw-bg-white/[0.14]"
          >
            <div
              className="tw-h-full tw-bg-iron-100"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        )}
      </div>
    );
  }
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
  function part(id: "tdh" | "rep", amount: number, units: number) {
    const color = id === "tdh" ? "tw-bg-[#72ecd2]" : "tw-bg-[#c1a5ff]";
    return {
      id,
      amount,
      color,
      dot: (
        <span
          aria-hidden="true"
          className={`tw-size-2 tw-shrink-0 tw-rounded-full ${color}`}
        />
      ),
      label: t(locale, `identityPage.scale.${id}`, { count: "" }).trim(),
      value: formatInteger(locale, amount),
      share: percent(amount, units),
    };
  }
  const parts = [
    part("tdh", tdh, split.tdhUnits),
    part("rep", rep, split.repUnits),
  ];
  const total = formatInteger(locale, tdh + rep);
  const totalLabel = t(locale, "identityPage.scale.desktopScore", {
    score: "",
  }).trim();
  const label = [
    ...parts.map((item) => `${item.label} ${item.value}, ${item.share}`),
    t(locale, "identityPage.scale.desktopScore", { score: total }),
  ].join(". ");
  const breakdown = (
    <div className="tw-grid tw-grid-cols-[8px_auto_auto_auto] tw-items-center tw-gap-2 tw-text-[13px] tw-tabular-nums tw-leading-[18px] tw-text-iron-400 [overflow-wrap:anywhere]">
      {parts.map((item) => (
        <Fragment key={item.id}>
          {item.dot}
          <span>{item.label}</span>
          <bdi className="tw-text-end tw-font-semibold tw-text-iron-50">
            {item.value}
          </bdi>
          <bdi className="tw-text-end tw-font-medium tw-text-iron-300">
            {item.share}
          </bdi>
        </Fragment>
      ))}
      <span className="tw-col-span-4 tw-h-px tw-bg-white/10" />
      <span />
      <span>{totalLabel}</span>
      <bdi className="tw-text-end tw-font-semibold tw-text-iron-50">
        {total}
      </bdi>
    </div>
  );
  return (
    <div className={captionClass}>
      <div
        data-testid="profile-score-shares"
        className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 max-[379px]:tw-text-xs"
      >
        {parts.map((item) => {
          const content = (
            <>
              {item.dot}
              <bdi className="tw-font-medium tw-text-iron-50">
                {item.share}
              </bdi>{" "}
              {progress === undefined
                ? t(locale, `identityPage.scale.${item.id}`, {
                    count: item.value,
                  })
                : item.label}
            </>
          );
          const style =
            "tw-inline-flex tw-min-h-6 tw-items-center tw-gap-x-1.5";
          if (!handle)
            return (
              <span key={item.id} className={style}>
                {content}
              </span>
            );
          return (
            <Link
              key={item.id}
              href={`/${encodeURIComponent(handle)}${item.id === "tdh" ? "/collected" : ""}`}
              className={`${style} tw-text-iron-400 tw-no-underline hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300`}
            >
              {content}
            </Link>
          );
        })}
      </div>
      {progress !== undefined && (
        <ProfileLevelTooltip
          label={label}
          content={breakdown}
          place="bottom-start"
          fullWidth
        >
          <span
            aria-hidden="true"
            data-score-split=""
            className="tw-block tw-h-2 tw-overflow-hidden tw-rounded-full tw-bg-white/[0.14]"
          >
            <span
              className="tw-flex tw-h-full tw-gap-0.5 tw-overflow-hidden tw-rounded-full"
              style={{ width: `${progress * 100}%` }}
            >
              {parts
                .filter((item) => item.amount > 0)
                .map((item) => (
                  <span
                    key={item.id}
                    className={`tw-h-full tw-min-w-[3px] ${item.color}`}
                    style={{ flex: item.amount }}
                  />
                ))}
            </span>
          </span>
        </ProfileLevelTooltip>
      )}
    </div>
  );
}
