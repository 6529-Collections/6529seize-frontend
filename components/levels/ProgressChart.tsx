"use client";

import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  LogarithmicScale,
  type TooltipItem,
} from "chart.js";
import {
  LAST_LEVEL_LISTED,
  LISTED_LEVEL_THRESHOLDS,
} from "@/components/levels/levelThresholds";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/network-tdh";
import { useState } from "react";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  LogarithmicScale
);

const X_TICK_STEP = 25;

// The server has no window and renders as if motion were allowed. The
// chart's markup is the same either way, so hydration still matches.
function readPrefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function ProgressChart() {
  const locale = useBrowserLocale();
  // Read before the first render, so Chart.js creates the chart with the
  // right setting. Turning animation off while the draw-in runs leaves the
  // curve's control points where the points were at that moment, so the
  // line stays drawn far below its values until the next resize.
  const [prefersReducedMotion] = useState(readPrefersReducedMotion);

  const data = {
    labels: LISTED_LEVEL_THRESHOLDS.map((l) => l.level),
    datasets: [
      {
        label: t(locale, "network.levels.table.tdhRep"),
        data: LISTED_LEVEL_THRESHOLDS.map((l) => l.threshold),
        fill: "start" as const,
        tension: 0.15,
        borderColor: "#84ADFF",
        backgroundColor: "rgba(132, 173, 255, 0.2)",
        pointRadius: 0,
        pointHoverRadius: 4,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: {
        grid: { color: "rgba(255,255,255,0.1)" },
        ticks: {
          color: "#E5E5E5",
          // Label every 25th level (0, 25, ... 100, ... 200) at every width,
          // so levels 100 and 200 are always on the axis. The category
          // axis passes each point's index; Chart.js hides a tick and its
          // grid line when the callback returns null.
          autoSkip: false,
          maxRotation: 0,
          callback: (value: string | number) => {
            const level = LISTED_LEVEL_THRESHOLDS[Number(value)]?.level;
            return level !== undefined && level % X_TICK_STEP === 0
              ? String(level)
              : null;
          },
        },
      },
      y: {
        type: "logarithmic" as const,
        grid: { color: "rgba(255,255,255,0.1)" },
        ticks: { color: "#E5E5E5" },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: TooltipItem<"line">) =>
            t(locale, "network.levels.chart.tooltip", {
              level: ctx.label,
              threshold: formatInteger(locale, ctx.parsed.y ?? 0),
            }),
        },
      },
    },
    animation: prefersReducedMotion ? (false as const) : undefined,
  };

  const accessibleLabel = t(locale, "network.levels.chart.accessibleLabel", {
    level: formatInteger(locale, LAST_LEVEL_LISTED),
  });

  return (
    <div className="tw-h-[180px] tw-w-full md:tw-h-[280px]">
      <Line
        aria-label={accessibleLabel}
        data={data}
        fallbackContent={accessibleLabel}
        options={options}
        role="img"
      />
    </div>
  );
}
