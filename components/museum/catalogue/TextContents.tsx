import type { ReactNode } from "react";
import { museumText } from "@/components/museum/catalogue/museumText";
import { headingSlug } from "@/components/museum/MuseumMarkdown";
import "@/i18n/namespaces/museum-catalogue";
import { LIST_LINK } from "./styles";

interface TextContentsHeading {
  /** The heading's element id, without `#`. */
  readonly id: string;
  readonly label: ReactNode;
}

/** A text gets a contents list only when it has more sections than this. */
const CONTENTS_MIN_EXCLUSIVE = 3;

/**
 * A Markdown heading's words without inline marks: links, emphasis, code.
 * @api
 */
export function plainHeading(markdown: string): string {
  return markdown
    .replace(/\s+#+\s*$/u, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/[*_`~]+/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * A text's top-level headings (`#` and `##`, outside code fences), each
 * once, with the ids `MuseumMarkdown` gives them for the same
 * `headingIdPrefix`: the prefix, then the heading's slug ("entry-" →
 * "entry-materials-and-method").
 */
export function textHeadings(
  markdown: string,
  prefix: string
): TextContentsHeading[] {
  const headings: TextContentsHeading[] = [];
  const seen = new Set<string>();
  let fence: string | null = null;
  for (const line of markdown.split(/\r?\n/u)) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/u.exec(line)?.[1];
    if (marker !== undefined) {
      if (fence === null) fence = marker.charAt(0);
      else if (marker.startsWith(fence)) fence = null;
      continue;
    }
    if (fence !== null) continue;
    const text = /^\s{0,3}#{1,2}\s+(.+)$/u.exec(line)?.[1];
    if (text === undefined) continue;
    const label = plainHeading(text);
    const slug = headingSlug(label);
    if (label === "" || slug === "" || seen.has(slug)) continue;
    seen.add(slug);
    headings.push({ id: `${prefix}${slug}`, label });
  }
  return headings;
}

/**
 * A short contents list for a long text: one link per section heading.
 * Renders nothing for a text with three sections or fewer.
 */
export function TextContents({
  headings,
}: Readonly<{ headings: readonly TextContentsHeading[] }>) {
  const first = headings[0];
  if (first === undefined || headings.length <= CONTENTS_MIN_EXCLUSIVE) {
    return null;
  }
  const labelId = `${first.id}-contents`;
  return (
    <nav aria-labelledby={labelId} className="tw-mb-10 tw-max-w-3xl">
      <p
        id={labelId}
        className="tw-m-0 tw-mb-3 tw-text-sm tw-font-medium tw-text-iron-400"
      >
        {museumText("museum.catalogue.work.contents")}
      </p>
      <ol className="tw-m-0 tw-list-none tw-space-y-1.5 tw-border-0 tw-border-l tw-border-solid tw-border-iron-800 tw-p-0 tw-pl-4 tw-text-sm tw-leading-6">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a href={`#${heading.id}`} className={LIST_LINK}>
              {heading.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
