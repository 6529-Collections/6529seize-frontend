// Copied from 6529-Collections/6529-provenance-app src/lang.ts at commit f1349a4383b699dbcc6237e5faedb69796044acf.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
/**
 * The text of a language map for a reader's language tag, by RFC 4647 lookup (section 3.4): the
 * tag, then each shorter prefix of it, so `pt-BR` falls back to `pt`, all matched without regard
 * to case. When no prefix matches, the first tag in alphabetical order gives the text, so every
 * export falls back the same way. Empty strings count as missing.
 */
export function lookupText(map: unknown, lang: string): string | undefined {
  if (map === null || typeof map !== "object" || Array.isArray(map)) return undefined;
  const entries = Object.entries(map as Record<string, unknown>).filter(
    (e): e is [string, string] => typeof e[1] === "string" && e[1] !== "",
  );
  if (entries.length === 0) return undefined;
  const byTag = new Map(entries.map(([tag, text]) => [tag.toLowerCase(), text]));
  const subtags = lang.toLowerCase().split("-");
  while (subtags.length > 0) {
    const hit = byTag.get(subtags.join("-"));
    if (hit !== undefined) return hit;
    subtags.pop();
    // A single-letter subtag (an extension or private-use singleton) goes with the subtag after it.
    if (subtags.length > 0 && subtags[subtags.length - 1]!.length === 1) subtags.pop();
  }
  const first = entries.map(([tag]) => tag).sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))[0]!;
  return (map as Record<string, string>)[first];
}
