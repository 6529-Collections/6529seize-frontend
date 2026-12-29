import { levelCost, threshold } from "./profileLevelRange";

export const lastExactLevel = 602;
export const count = 31;

export function composition(tdh: number, rep: number) {
  const sum = tdh + rep;
  if (
    ![tdh, rep, sum].every(Number.isSafeInteger) ||
    tdh < 0 ||
    rep < 0 ||
    sum === 0
  )
    return null;
  const whole = BigInt(sum);
  const units = Number((BigInt(tdh) * 2000n + whole) / (2n * whole));
  return { fraction: tdh / sum, tdhUnits: units, repUnits: 1000 - units };
}

export function firstLevel(current: number) {
  return Math.max(
    1,
    Math.min(lastExactLevel - count + 1, Math.floor(current / 10) * 10 - 10)
  );
}

export function chartData(
  width: number,
  first: number,
  current: number,
  total: boolean,
  score: number,
  preview = false
) {
  const extra = current >= first && current < first + count ? 1.55 : 0;
  const cell = (width - 16) / (count + extra);
  const values = Array.from({ length: count }, (_, i) => {
    const level = first + i;
    if (!total) return levelCost(level);
    return level === current ? score : threshold(level)!;
  });
  const peak = Math.max(...values);
  // The preview caption shares the top left of the plot. Leave room for
  // the labels over the first half of the bars and scale all bars equally.
  const maxBarHeight = preview
    ? Math.min(88, (48 * peak) / Math.max(...values.slice(0, 18)))
    : 88;
  let edge = 8;
  return values.map((value, i) => {
    const level = first + i;
    const step = cell * (level === current ? 1 + extra : 1);
    const left = edge;
    edge += step;
    return {
      level,
      value,
      x: left + step / 2,
      right: edge,
      width: step - cell * 0.26,
      height: (value / peak) * maxBarHeight,
    };
  });
}

export type Bars = ReturnType<typeof chartData>;

export function pointAt(bars: Bars, x: number) {
  return (bars.find((bar) => x < bar.right) ?? bars[bars.length - 1]!).level;
}

export function axisTicks(
  bars: Bars,
  width: number,
  current: number,
  pick: number
) {
  const ticks: { level: number; x: number }[] = [];
  function add(level: number) {
    const bar = bars.find((item) => item.level === level);
    if (!bar) return;
    const x = Math.max(19, Math.min(width - 19, bar.x));
    if (ticks.every((other) => Math.abs(other.x - x) >= 40)) {
      ticks.push({ x, level });
    }
  }
  add(current);
  add(pick);
  bars.forEach(({ level }, index) => {
    if (index % (width > 400 ? 5 : 10) === 0) add(level);
  });
  return ticks.sort((a, b) => a.x - b.x);
}
