import { getNextLevelThreshold } from "@/components/levels/levelThresholds";

export function threshold(level: number) {
  return level === 0 ? 0 : getNextLevelThreshold(level - 1)?.threshold;
}

// Cost of reaching an exact level. Zero has no preceding step.
export function levelCost(level: number) {
  if (level < 1) return 0;
  return threshold(level)! - threshold(level - 1)!;
}

export function levelWindow(level: number, score: number) {
  const current = threshold(level);
  const next = threshold(level + 1);
  if (
    current === undefined ||
    next === undefined ||
    !Number.isFinite(score) ||
    score < current ||
    score >= next
  )
    return null;
  const last = threshold(level + 2) ?? next;
  let start = level;
  // Avoid tiny segments near the earliest, rapidly changing thresholds.
  while (start > 0 && start > level - 6) {
    const prev = threshold(start - 1)!;
    if ((threshold(start)! - prev) / (last - prev) < 0.045) break;
    start--;
  }
  const first = threshold(start)!;
  const span = last - first;
  const segments = Array.from(
    { length: level - start + (last === next ? 1 : 2) },
    (_, i) => {
      const from = start + i;
      const points = threshold(from)!;
      const cost = threshold(from + 1)! - points;
      return {
        from,
        points,
        cost,
        position: (100 * (points - first)) / span,
        width: (100 * cost) / span,
      };
    }
  );
  return {
    segments,
    last,
    marker: (100 * (score - first)) / span,
    needed: Math.ceil(next - score),
  };
}
