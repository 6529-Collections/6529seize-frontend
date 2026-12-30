import { tRich, t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/art-browse";
import CustomTooltip from "@/components/utils/tooltip/CustomTooltip";
import type { ApiMintMetrics } from "@/generated/models/ApiMintMetrics";
import type { ReactNode } from "react";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import "@/i18n/namespaces/network-browse";

interface MintMetricsCardProps {
  readonly data: ApiMintMetrics[];
  readonly icon: ReactNode;
}

function MintBarChart({ data }: { readonly data: ApiMintMetrics[] }) {
  const locale = useBrowserLocale();

  if (data.length === 0) return null;

  // Max total (subs + mints) for scaling
  const maxTotal = Math.max(...data.map((d) => d.subscriptions + d.mints));
  const GAP_CSS = "clamp(2px, 0.5vw, 8px)";
  const gridTemplate = `repeat(${data.length}, minmax(2px, 1fr))`;

  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <div
        className="tw-grid tw-h-16 tw-items-end"
        style={{ columnGap: GAP_CSS, gridTemplateColumns: gridTemplate }}
      >
        {data.map((item) => {
          const total = item.subscriptions + item.mints;
          const totalHeight = maxTotal > 0 ? (total / maxTotal) * 100 : 0;
          // Proportions within the bar
          const mintProportion = total > 0 ? (item.mints / total) * 100 : 0;
          const subProportion =
            total > 0 ? (item.subscriptions / total) * 100 : 0;

          return (
            <CustomTooltip
              key={item.card}
              content={
                <div className="tw-text-xs">
                  <div className="tw-mb-1 tw-font-semibold">
                    {tRich<ReactNode>(
                      locale,
                      "artBrowse.statisticsCardNumber",
                      { value: item.card }
                    )}
                  </div>
                  <div className="tw-flex tw-items-center tw-gap-1.5">
                    <span className="tw-size-2 tw-rounded-full tw-bg-emerald-500" />
                    <span>
                      {t(locale, "artBrowse.mints")}:{" "}
                      {formatInteger(locale, item.mints)}
                    </span>
                  </div>
                  <div className="tw-flex tw-items-center tw-gap-1.5">
                    <span className="tw-size-2 tw-rounded-full tw-bg-blue-500" />
                    <span>
                      {t(locale, "artBrowse.subscriptions")}:{" "}
                      {formatInteger(locale, item.subscriptions)}
                    </span>
                  </div>
                  <div className="tw-mt-1 tw-border-t tw-border-iron-600 tw-pt-1">
                    {t(locale, "networkBrowse.total")}:{" "}
                    {formatInteger(locale, total)}
                  </div>
                </div>
              }
              placement="top"
            >
              <div
                className="tw-flex tw-cursor-default tw-flex-col tw-overflow-hidden tw-rounded-t tw-transition-all hover:tw-opacity-80"
                style={{ height: `${Math.max(totalHeight, 3)}%` }}
              >
                <div
                  className="tw-w-full tw-bg-emerald-500"
                  style={{ height: `${mintProportion}%` }}
                />
                <div
                  className="tw-w-full tw-bg-blue-500"
                  style={{ height: `${subProportion}%` }}
                />
              </div>
            </CustomTooltip>
          );
        })}
      </div>
      {/* Card ID labels - hide when too many items */}
      {data.length <= 10 && (
        <div
          className="tw-grid"
          style={{ columnGap: GAP_CSS, gridTemplateColumns: gridTemplate }}
        >
          {data.map((item) => (
            <div
              key={item.card}
              className="tw-flex-1 tw-text-center tw-text-[10px] tw-text-iron-500"
            >
              #{item.card}
            </div>
          ))}
        </div>
      )}
      <div className="tw-flex tw-items-center tw-justify-center tw-gap-4 tw-text-xs tw-text-iron-400">
        <div className="tw-flex tw-items-center tw-gap-1.5">
          <span className="tw-size-2 tw-rounded-full tw-bg-emerald-500" />
          <span>{t(locale, "artBrowse.mints")}</span>
        </div>
        <div className="tw-flex tw-items-center tw-gap-1.5">
          <span className="tw-size-2 tw-rounded-full tw-bg-blue-500" />
          <span>{t(locale, "artBrowse.subscriptions")}</span>
        </div>
      </div>
    </div>
  );
}

export default function MintMetricsCard({ data, icon }: MintMetricsCardProps) {
  const uiLocale = useBrowserLocale();

  const latestMint = data[0];

  if (data.length === 0) {
    return (
      <div className="tw-col-span-full tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.07] tw-bg-iron-900/55 tw-p-5">
        <p className="tw-text-sm tw-text-iron-400">
          {t(uiLocale, "artBrowse.noMintDataAvailable")}
        </p>
      </div>
    );
  }

  return (
    <div className="tw-col-span-full tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.07] tw-bg-iron-900/55 tw-p-5">
      <div className="tw-mb-5 tw-flex tw-items-start tw-justify-between">
        <div className="tw-flex tw-items-center tw-gap-3">
          <h3 className="tw-text-base tw-font-semibold tw-text-white">
            {t(uiLocale, "artBrowse.mintStats")}
          </h3>
          <div className="tw-flex tw-gap-1"></div>
        </div>
        <div className="tw-flex tw-size-10 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-emerald-400/20 tw-bg-emerald-500/10 tw-text-emerald-300 [&_svg]:tw-text-current">
          {icon}
        </div>
      </div>

      <div className="tw-flex tw-flex-col tw-gap-6 sm:tw-flex-row sm:tw-gap-8">
        {/* Latest mint stats */}
        <div className="tw-flex-shrink-0">
          <p className="tw-mb-1 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-emerald-400">
            {t(uiLocale, "artBrowse.latestMint")}
          </p>
          {latestMint && (
            <>
              <p className="tw-mb-3 tw-text-sm tw-text-iron-400">
                {tRich<ReactNode>(uiLocale, "artBrowse.statisticsCardNumber", {
                  value: latestMint.card,
                })}
              </p>
              <div className="tw-flex tw-gap-6">
                <div>
                  <p className="tw-mb-0.5 tw-text-xs tw-text-iron-500">
                    {t(uiLocale, "artBrowse.mints")}
                  </p>
                  <p className="tw-text-2xl tw-font-bold tw-text-white">
                    {formatInteger(uiLocale, latestMint.mints)}
                  </p>
                </div>
                <div>
                  <p className="tw-mb-0.5 tw-text-xs tw-text-iron-500">
                    {t(uiLocale, "artBrowse.subscriptions")}
                  </p>
                  <p className="tw-text-2xl tw-font-bold tw-text-white">
                    {formatInteger(uiLocale, latestMint.subscriptions)}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Divider */}
        <div className="tw-hidden tw-w-px tw-bg-iron-700/50 sm:tw-block" />

        {/* Bar chart */}
        <div className="tw-min-w-0 tw-flex-1">
          <p className="tw-mb-3 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-emerald-400">
            {t(
              uiLocale,
              selectPluralCategory(uiLocale, data.length) === "one"
                ? "networkBrowse.mintMetrics.recent.one"
                : "networkBrowse.mintMetrics.recent.other",
              { count: formatInteger(uiLocale, data.length) }
            )}
          </p>
          <MintBarChart data={data.toReversed()} />
        </div>
      </div>
    </div>
  );
}
