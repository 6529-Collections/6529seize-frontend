import type { ReactNode } from "react";

import ValidatorMarkdown, {
  getMarkdownSections,
} from "@/components/validator-page/ValidatorMarkdown";

/** One stretch of a text page: Markdown, and what follows it, such as a figure. */
export type ReleaseSectionDocPart = {
  readonly markdown: string;
  readonly lang?: string;
  readonly sourceMarkdown?: string | undefined;
  readonly after?: ReactNode;
};

/**
 * The body of a text page in a release section (a guide, the known
 * issues): a table of contents when the page has more than two sections,
 * then the Markdown, each part followed by what it carries.
 */
export default function ReleaseSectionDoc({
  contentsId,
  contentsLabel,
  parts,
}: {
  /** The id of the contents heading. */
  readonly contentsId: string;
  readonly contentsLabel: string;
  readonly parts: readonly ReleaseSectionDocPart[];
}) {
  const sections = parts.flatMap((part) =>
    getMarkdownSections(part.markdown, part.sourceMarkdown).map((entry) => ({
      ...entry,
      lang: part.lang,
    }))
  );
  return (
    <>
      {sections.length > 2 && (
        <nav
          aria-labelledby={contentsId}
          className="tw-mb-10 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800/50 tw-bg-iron-900/55 tw-p-5"
        >
          <h2
            id={contentsId}
            className="tw-m-0 tw-text-sm tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400"
          >
            {contentsLabel}
          </h2>
          <ol className="tw-mb-0 tw-mt-3 tw-grid tw-list-decimal tw-gap-x-8 tw-gap-y-1.5 tw-pl-5 tw-text-sm marker:tw-text-iron-500 sm:tw-grid-cols-2">
            {sections.map((entry) => (
              <li key={entry.id} className="tw-pl-1">
                <a
                  lang={entry.lang}
                  href={`#${entry.id}`}
                  className="tw-text-iron-200 tw-no-underline hover:tw-text-primary-300"
                >
                  {entry.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      {/* tw-text-base: globals.css shrinks body text to 14px and 12px on
          narrow screens, and Markdown lists inherit it; this keeps them at
          the paragraphs' 16px at every width. */}
      <article className="tw-max-w-3xl tw-text-base">
        {parts.map((part) => (
          <div
            key={(part.sourceMarkdown ?? part.markdown).slice(0, 80)}
            className="tw-mt-12 first:tw-mt-0"
          >
            <ValidatorMarkdown
              lang={part.lang}
              markdown={part.markdown}
              sourceMarkdown={part.sourceMarkdown}
            />
            {part.after}
          </div>
        ))}
      </article>
    </>
  );
}
