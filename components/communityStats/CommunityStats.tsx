"use client";

import { apiUrl } from "@/services/api/api-endpoints";
import {
  NETWORK_PAGE_TITLE_CLASSES,
  NETWORK_REFERENCE_SECTION_HEADING_CLASSES,
} from "@/components/network/networkPageLayoutClasses";
import { useSetTitle } from "@/contexts/TitleContext";
import type { ApiGlobalTdhHistory } from "@/generated/models/ApiGlobalTdhHistory";
import type { ApiGlobalTdhHistoryPage } from "@/generated/models/ApiGlobalTdhHistoryPage";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t as translate, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/network-browse";
import "@/i18n/namespaces/network-tdh";
import { fetchUrl } from "@/services/6529api";
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { useEffect, useState } from "react";
import { Bar } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  BarElement
);

type NetworkStatsMessageKey = Extract<MessageKey, `network.stats.${string}`>;

const SUMMARY_PANEL_CLASS =
  "tw-rounded-xl tw-border tw-border-solid tw-border-iron-800/50 tw-bg-iron-900/55 tw-p-3 sm:tw-p-4";

const m = (
  locale: SupportedLocale,
  key: NetworkStatsMessageKey,
  params: Parameters<typeof translate>[2] = {}
) => translate(locale, key, params);

const GRAPH_OPTIONS = {
  scales: {
    x: {
      grid: {
        color: "rgb(45, 45, 45)",
      },
      ticks: {
        color: "rgb(154, 154, 154)",
      },
    },
    y: {
      grid: {
        color: "rgb(45, 45, 45)",
      },
      ticks: {
        color: "rgb(154, 154, 154)",
      },
    },
  },
  plugins: {
    legend: {
      labels: {
        color: "rgb(200, 200, 200)",
      },
    },
  },
};

export default function CommunityStats() {
  const locale = useBrowserLocale();

  const stats = translate(locale, "networkBrowse.headingNetworkStats");
  const network = translate(locale, "titleContext.routes.network");
  useSetTitle(`${stats} | ${network}`);

  const page = 1;
  const pageSize = 10;

  const [tdhHistory, setTdhHistory] = useState<ApiGlobalTdhHistory[]>([]);
  const [latestHistory, setLatestHistory] = useState<ApiGlobalTdhHistory>();
  const [tdhLabels, setTdhLabels] = useState<string[]>([]);

  function getEstimatedDaysUntil(history: ApiGlobalTdhHistory, x: number) {
    const diff = x - history.total_boosted_tdh;
    const days = diff / history.net_boosted_tdh;
    return Math.round(days);
  }

  function formatTdh(x: number): string {
    if (x >= 1_000_000_000) return `${x / 1_000_000_000}B`;
    if (x >= 1_000_000) return `${x / 1_000_000}M`;
    if (x >= 1_000) return `${x / 1_000}K`;
    return `${x}`;
  }

  function getNextCheckpoints(
    current: number,
    count = 3,
    step = 250_000_000
  ): number[] {
    const next = Math.ceil(current / step) * step;
    return Array.from({ length: count }, (_, i) => next + i * step);
  }

  function printEstimatedDaysUntilCheckpoints(history: ApiGlobalTdhHistory) {
    const checkpoints = getNextCheckpoints(history.total_boosted_tdh);
    return checkpoints.map((x) => (
      <tr
        className="tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.07] last:tw-border-b-0"
        key={x}
      >
        <th
          scope="row"
          className="tw-py-1 tw-text-left tw-text-sm tw-font-normal tw-text-iron-400 sm:tw-py-1.5"
        >
          {m(locale, "network.stats.summary.estimatedDays", {
            target: formatTdh(x),
          })}
        </th>
        <td className="tw-py-1 tw-text-right tw-font-mono tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100 sm:tw-py-1.5">
          {formatInteger(locale, getEstimatedDaysUntil(history, x))}
        </td>
      </tr>
    ));
  }

  useEffect(() => {
    const url = apiUrl(
      `/api/tdh_global_history?page_size=${pageSize}&page=${page}`
    );
    void fetchUrl<ApiGlobalTdhHistoryPage>(url)
      .then((response) => {
        const tdhH = response.data.reverse();
        setTdhHistory(tdhH);
        setTdhLabels(tdhH.map((t) => t.date));
        setLatestHistory(tdhH[tdhH.length - 1]);
      })
      .catch(() => undefined);
  }, [pageSize]);

  function printTotalTDH() {
    const data = {
      labels: tdhLabels,
      datasets: [
        {
          label: m(locale, "network.stats.charts.totalBoosted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.total_boosted_tdh
          ),
          borderColor: "#00DC21",
          backgroundColor: "#00DC21",
        },
        {
          label: m(locale, "network.stats.charts.totalUnboosted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.total_tdh
          ),
          borderColor: "#1861FF",
          backgroundColor: "#1861FF",
        },
        {
          label: m(locale, "network.stats.charts.totalUnweighted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.total_tdh__raw
          ),
          borderColor: "#e55137",
          backgroundColor: "#e55137",
        },
      ],
    };

    return (
      <>
        <Bar
          data={data}
          options={GRAPH_OPTIONS}
          role="img"
          aria-label={m(locale, "network.stats.charts.totalAria")}
        />
        {/* <Line data={data} /> */}
      </>
    );
  }

  function printNetTDH() {
    const data = {
      labels: tdhLabels,
      datasets: [
        {
          label: m(locale, "network.stats.charts.netBoosted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.net_boosted_tdh
          ),
          borderColor: "#00DC21",
          backgroundColor: "#00DC21",
        },
        {
          label: m(locale, "network.stats.charts.netUnboosted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.net_tdh
          ),
          borderColor: "#1861FF",
          backgroundColor: "#1861FF",
        },
        {
          label: m(locale, "network.stats.charts.netUnweighted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.net_tdh__raw
          ),
          borderColor: "#e55137",
          backgroundColor: "#e55137",
        },
      ],
    };

    return (
      <>
        <Bar
          data={data}
          options={GRAPH_OPTIONS}
          role="img"
          aria-label={m(locale, "network.stats.charts.netAria")}
        />
        {/* <Line data={data} /> */}
      </>
    );
  }

  function printCreatedTDH() {
    const data = {
      labels: tdhLabels,
      datasets: [
        {
          label: m(locale, "network.stats.charts.createdBoosted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.created_boosted_tdh
          ),
          borderColor: "#00DC21",
          backgroundColor: "#00DC21",
        },
        {
          label: m(locale, "network.stats.charts.createdUnboosted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.created_tdh
          ),
          borderColor: "#1861FF",
          backgroundColor: "#1861FF",
        },
        {
          label: m(locale, "network.stats.charts.createdUnweighted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.created_tdh__raw
          ),
          borderColor: "#e55137",
          backgroundColor: "#e55137",
        },
      ],
    };

    return (
      <>
        <Bar
          data={data}
          options={GRAPH_OPTIONS}
          role="img"
          aria-label={m(locale, "network.stats.charts.createdAria")}
        />
        {/* <Line data={data} /> */}
      </>
    );
  }

  function printDestroyedTDH() {
    const data = {
      labels: tdhLabels,
      datasets: [
        {
          label: m(locale, "network.stats.charts.destroyedBoosted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.destroyed_boosted_tdh
          ),
          borderColor: "#00DC21",
          backgroundColor: "#00DC21",
        },
        {
          label: m(locale, "network.stats.charts.destroyedUnboosted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.destroyed_tdh
          ),
          borderColor: "#1861FF",
          backgroundColor: "#1861FF",
        },
        {
          label: m(locale, "network.stats.charts.destroyedUnweighted"),
          data: tdhLabels.map(
            (l) => tdhHistory.find((t) => t.date === l)?.destroyed_tdh__raw
          ),
          borderColor: "#e55137",
          backgroundColor: "#e55137",
        },
      ],
    };

    return (
      <>
        <Bar
          data={data}
          options={GRAPH_OPTIONS}
          role="img"
          aria-label={m(locale, "network.stats.charts.destroyedAria")}
        />
        {/* <Line data={data} /> */}
      </>
    );
  }

  return (
    <section className="tw-w-full">
      <header className="tw-pb-6 sm:tw-pb-8">
        <h1 className={NETWORK_PAGE_TITLE_CLASSES}>
          {m(locale, "network.stats.hero.title")}
        </h1>
      </header>
      {tdhHistory.length > 0 && (
        <>
          <section className="tw-grid tw-grid-cols-1 tw-gap-3 tw-pb-8 sm:tw-gap-6 md:tw-grid-cols-2">
            <div className={SUMMARY_PANEL_CLASS}>
              <table className="tw-m-0 tw-w-full">
                <tbody>
                  <tr className="tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.07]">
                    <th
                      scope="row"
                      className="tw-py-1 tw-text-left tw-text-sm tw-font-normal tw-text-iron-400 sm:tw-py-1.5"
                    >
                      {m(locale, "network.stats.summary.networkTdh")}
                    </th>
                    <td className="tw-py-1 tw-text-right tw-font-mono tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100 sm:tw-py-1.5">
                      {formatInteger(locale, latestHistory!.total_boosted_tdh)}
                    </td>
                  </tr>
                  <tr className="tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.07]">
                    <th
                      scope="row"
                      className="tw-py-1 tw-text-left tw-text-sm tw-font-normal tw-text-iron-400 sm:tw-py-1.5"
                    >
                      {m(locale, "network.stats.summary.dailyChange")}
                    </th>
                    <td className="tw-py-1 tw-text-right tw-font-mono tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100 sm:tw-py-1.5">
                      {formatInteger(locale, latestHistory!.net_boosted_tdh)}
                    </td>
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="tw-py-1 tw-text-left tw-text-sm tw-font-normal tw-text-iron-400 sm:tw-py-1.5"
                    >
                      {m(locale, "network.stats.summary.dailyPercentChange")}
                    </th>
                    <td className="tw-py-1 tw-text-right tw-font-mono tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100 sm:tw-py-1.5">
                      {formatNumber(
                        locale,
                        latestHistory!.net_boosted_tdh /
                          latestHistory!.total_boosted_tdh,
                        {
                          maximumFractionDigits: 2,
                          minimumFractionDigits: 2,
                          style: "percent",
                        }
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className={SUMMARY_PANEL_CLASS}>
              {latestHistory && (
                <table className="tw-m-0 tw-w-full">
                  <tbody>
                    {printEstimatedDaysUntilCheckpoints(latestHistory)}
                  </tbody>
                </table>
              )}
            </div>
          </section>
          <section
            className="tw-pb-8 sm:tw-pb-12"
            aria-labelledby="network-stats-total-tdh-heading"
          >
            <h2
              id="network-stats-total-tdh-heading"
              className={NETWORK_REFERENCE_SECTION_HEADING_CLASSES}
            >
              {m(locale, "network.stats.charts.total")}
            </h2>
            <div className="tw-flex tw-justify-center tw-pt-4">
              {printTotalTDH()}
            </div>
          </section>
          <section
            className="tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.08] tw-py-8 sm:tw-py-12"
            aria-labelledby="network-stats-net-tdh-heading"
          >
            <h2
              id="network-stats-net-tdh-heading"
              className={NETWORK_REFERENCE_SECTION_HEADING_CLASSES}
            >
              {m(locale, "network.stats.charts.netDailyChange")}
            </h2>
            <div className="tw-flex tw-justify-center tw-pt-4">
              {printNetTDH()}
            </div>
          </section>
          <section
            className="tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.08] tw-py-8 sm:tw-py-12"
            aria-labelledby="network-stats-created-tdh-heading"
          >
            <h2
              id="network-stats-created-tdh-heading"
              className={NETWORK_REFERENCE_SECTION_HEADING_CLASSES}
            >
              {m(locale, "network.stats.charts.createdDailyChange")}
            </h2>
            <div className="tw-flex tw-justify-center tw-pt-4">
              {printCreatedTDH()}
            </div>
          </section>
          <section
            className="tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.08] tw-py-8 sm:tw-py-12"
            aria-labelledby="network-stats-destroyed-tdh-heading"
          >
            <h2
              id="network-stats-destroyed-tdh-heading"
              className={NETWORK_REFERENCE_SECTION_HEADING_CLASSES}
            >
              {m(locale, "network.stats.charts.destroyedChange")}
            </h2>
            <div className="tw-flex tw-justify-center tw-pt-4">
              {printDestroyedTDH()}
            </div>
          </section>
        </>
      )}
    </section>
  );
}
