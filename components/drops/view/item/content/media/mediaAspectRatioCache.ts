const MAX_CACHED_MEDIA_RATIOS = 128;
const mediaRatios = new Map<string, number>();

export function getCachedMediaAspectRatio(src: string) {
  return mediaRatios.get(src);
}

export function rememberMediaAspectRatio(
  src: string,
  width: number,
  height: number
): number | undefined {
  const ratio = width / height;
  mediaRatios.delete(src);
  if (width <= 0 || height <= 0 || !Number.isFinite(ratio) || ratio <= 0) {
    return undefined;
  }

  mediaRatios.set(src, ratio);
  if (mediaRatios.size > MAX_CACHED_MEDIA_RATIOS) {
    const oldestSrc = mediaRatios.keys().next().value;
    if (oldestSrc !== undefined) mediaRatios.delete(oldestSrc);
  }
  return ratio;
}
