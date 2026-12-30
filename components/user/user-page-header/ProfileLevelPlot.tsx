import {
  useCallback,
  useId,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import {
  axisTicks,
  chartData,
  lastExactLevel,
  pointAt,
  type Bars,
} from "./profileChartModel";

function tickColor(level: number, current: number, pick: number) {
  if (level === current) return "#83f0d9";
  return level === pick ? "#f5f5f5" : "#93939f";
}

function groupEnd(bars: Bars, start: number) {
  const value = bars[start]!.value;
  let end = start;
  while (bars[end + 1]?.value === value) end++;
  return end;
}

function annotations(
  bars: Bars,
  locale: SupportedLocale,
  width: number,
  total: boolean,
  selected: Bars[number]
) {
  function labelFor(bar: Bars[number], center: number) {
    const text = formatNumber(locale, bar.value, {
      notation: "compact",
      maximumFractionDigits: 2,
    });
    const half = Math.max(16, text.length * 4);
    const x = Math.min(width - half, Math.max(half, center));
    const height = bars.reduce(
      (peak, item) =>
        Math.abs(item.x - x) <= half + item.width / 2
          ? Math.max(peak, item.height)
          : peak,
      bar.height
    );
    return { text, half, x, y: 103 - height };
  }
  const picked = labelFor(selected, selected.x);
  const labels = [
    <text
      key="selected"
      data-picked-level={selected.level}
      x={picked.x}
      y={picked.y}
      fill="#f5f5f5"
      fontWeight="600"
    >
      {picked.text}
    </text>,
  ];
  // When every step costs a different amount, there are no wide groups
  // to label. Use the same spacing as the Total view.
  const spaced =
    total || bars.every((bar, i) => bar.value !== bars[i - 1]?.value);
  const interval = width < 410 ? 30 : 10;
  let previous = 0;
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i]!;
    if (spaced && i % interval !== 0) continue;
    const end = spaced ? i : groupEnd(bars, i);
    const last = bars[end]!;
    const { text, x, y, half } = labelFor(bar, (bar.x + last.x) / 2);
    if (
      Math.abs((bar.level + last.level) / 2 - selected.level) >= 3 &&
      Math.abs(x - picked.x) >= half + picked.half + 8 &&
      (spaced || last.right - bar.x + bar.width / 2 > half * 2) &&
      x - half >= previous &&
      x + half <= width
    ) {
      labels.push(
        <text key={bar.level} x={x} y={y} fill="#93939f" fontWeight="500">
          {text}
        </text>
      );
      previous = x + half + 8;
    }
    i = end;
  }
  return labels;
}

export function ProfileLevelPlot({
  help,
  inSheet = false,
  current,
  score,
  pick,
  first,
  total,
  share,
  valueText,
  onPick,
}: {
  readonly help: ReactNode;
  readonly inSheet?: boolean;
  readonly current: number;
  readonly score: number;
  readonly pick: number;
  readonly first: number;
  readonly total: boolean;
  readonly share: number | null;
  readonly valueText: string;
  readonly onPick: (level: number) => void;
}) {
  const locale = useBrowserLocale();
  const id = useId();
  const slider = useRef<HTMLInputElement>(null);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    dragging: boolean;
  } | null>(null);
  const [width, setWidth] = useState(280);
  const measure = useCallback((host: HTMLDivElement | null) => {
    if (!host || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 40)
        setWidth(entry.contentRect.width);
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  const bars = chartData(width, first, current, total, score);
  const futureColor = inSheet ? "#33343a" : "#2a2b30";
  const selected = bars[pick - first]!;
  const ticks = axisTicks(bars, width, current, pick);
  function scrub(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    onPick(pointAt(bars, ((event.clientX - box.left) * width) / box.width));
  }
  return (
    <div
      ref={measure}
      dir="ltr"
      data-level-ruler=""
      className="tw-relative tw-w-full focus-within:tw-outline focus-within:tw-outline-primary-300"
    >
      <svg
        aria-hidden="true"
        className="tw-block tw-h-[148px] tw-w-full tw-proportional-nums"
        viewBox={`0 0 ${width} 148`}
        textAnchor="middle"
        fontSize="11"
        fontWeight="600"
      >
        <defs>
          {share !== null && (
            <linearGradient id={id + "split"} x2="0" y2="1">
              <stop offset={1 - share} stopColor="#c1a5ff" />
              <stop offset={1 - share} stopColor="#72ecd2" />
            </linearGradient>
          )}
        </defs>
        {bars.map((bar) => {
          let fill = bar.level < current ? "#2f6f63" : futureColor;
          if (bar.level === pick) fill = "#f5f5f5";
          if (bar.level === current)
            fill = share === null ? "#88b6ff" : `url(#${id}split)`;
          return (
            <rect
              key={bar.level}
              x={bar.x - bar.width / 2}
              y={118 - bar.height}
              width={bar.width}
              height={bar.height}
              rx={Math.min(3, bar.width / 3, bar.height / 2)}
              fill={fill}
            />
          );
        })}
        {annotations(bars, locale, width, total, selected)}
        {ticks.map(({ x, level }) => (
          <g key={level} data-level-tick={level}>
            {level === current && (
              <rect
                x={x - 18}
                y="122"
                width="36"
                height="21"
                rx="5"
                fill="#173832"
              />
            )}
            <text
              x={x}
              y="137"
              fontWeight={level === current || level === pick ? 600 : 500}
              fill={tickColor(level, current, pick)}
            >
              {formatInteger(locale, level)}
            </text>
          </g>
        ))}
      </svg>
      <input
        ref={slider}
        type="range"
        dir="ltr"
        min={1}
        max={lastExactLevel}
        step={1}
        value={pick}
        aria-label={t(locale, "identityPage.scale.chart")}
        aria-valuetext={valueText}
        aria-describedby={id + "help"}
        className="tw-pointer-events-none tw-absolute tw-inset-0 tw-m-0 tw-h-[148px] tw-w-full tw-opacity-0"
        onChange={(event) => onPick(event.currentTarget.valueAsNumber)}
      />
      {/* A native range interprets taps across all 602 levels. Map pointer
          input only to visible bars, retaining the range for keyboard and AT. */}
      <div
        aria-hidden="true"
        className="tw-absolute tw-inset-x-0 tw-top-0 tw-h-[148px] tw-cursor-pointer tw-touch-pan-y tw-select-none"
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          gesture.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            dragging: false,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const start = gesture.current;
          if (start?.id !== event.pointerId) return;
          if (!start.dragging) {
            const dx = Math.abs(event.clientX - start.x);
            const dy = Math.abs(event.clientY - start.y);
            if (Math.max(dx, dy) < 6) return;
            if (dy > dx) {
              gesture.current = null;
              return;
            }
            start.dragging = true;
          }
          scrub(event);
        }}
        onPointerUp={(event) => {
          if (gesture.current?.id !== event.pointerId) return;
          gesture.current = null;
          slider.current?.focus({ preventScroll: true });
          scrub(event);
        }}
        onLostPointerCapture={() => {
          gesture.current = null;
        }}
        onPointerCancel={() => {
          gesture.current = null;
        }}
      />
      <div dir="auto" hidden id={id + "help"}>
        {help}
      </div>
    </div>
  );
}
