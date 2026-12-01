/**
 * The values a route segment may stand for: as given, and decoded when the
 * framework passes it percent-encoded. Never throws on a malformed escape.
 */
export function segmentCandidates(segment: string): string[] {
  const candidates = [segment];
  if (segment.includes("%")) {
    try {
      const decoded = decodeURIComponent(segment);
      if (decoded !== segment) candidates.push(decoded);
    } catch {
      // A malformed escape is only ever the literal segment.
    }
  }
  return candidates;
}

/** The first item a lookup finds for any reading of the segment. */
export function findBySegment<T>(
  segment: string,
  lookup: (value: string) => T | null
): T | null {
  for (const candidate of segmentCandidates(segment)) {
    const found = lookup(candidate);
    if (found !== null) return found;
  }
  return null;
}
