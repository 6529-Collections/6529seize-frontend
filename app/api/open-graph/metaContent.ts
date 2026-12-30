import type { HtmlMetadata } from "@/lib/security/htmlMetadata";

export function normalizeWhitespace(
  value: string | undefined
): string | undefined {
  const trimmed = value?.replace(/\s+/g, " ").trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

// Farcaster takes the first match in source order. Open Graph groups these
// same values by identifier before applying its own key priority.
export function* matchingMetaContent(
  tags: HtmlMetadata,
  keys: readonly string[]
): Generator<{ identifier: string; content: string }> {
  const keySet = new Set(keys.map((key) => key.toLowerCase()));
  for (const { tagName, attributes } of tags) {
    if (tagName !== "meta") {
      continue;
    }
    const identifier = normalizeWhitespace(
      attributes.get("property") ??
        attributes.get("name") ??
        attributes.get("itemprop")
    )?.toLowerCase();
    if (!identifier || !keySet.has(identifier)) {
      continue;
    }
    const content = normalizeWhitespace(attributes.get("content"));
    if (content) {
      yield { identifier, content };
    }
  }
}
