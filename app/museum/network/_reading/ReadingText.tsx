import { MuseumMarkdown } from "@/components/museum/MuseumMarkdown";
import {
  TextContents,
  textHeadings,
} from "@/components/museum/catalogue/TextContents";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  layoutOnchainText,
  type OnchainTextLayout,
} from "@/lib/museum/onchain/textLayout";
import { withEditorialFieldsAtFoot } from "./editorialFields";
import { plainHeading } from "./museumText";
import type { TextLinkResolver } from "./textLinks";

const locale = DEFAULT_LOCALE;

const NOTE_ID_PREFIX = "note-";
/** One reading text per page: its section headings take this prefix. */
const SECTION_ID_PREFIX = "section-";

function noteHref(number: number): string {
  return `#${NOTE_ID_PREFIX}${number}`;
}

/**
 * A verified text laid out for reading: notes numbered, and its history and
 * opening editorial fields (version, status, cutoff) at the foot.
 */
export function layoutText(markdown: string): OnchainTextLayout {
  return withEditorialFieldsAtFoot(layoutOnchainText(markdown, noteHref));
}

export function isEmptyLayout(layout: OnchainTextLayout): boolean {
  return (
    layout.body.trim() === "" &&
    layout.notes.length === 0 &&
    layout.after.trim() === "" &&
    layout.history === null
  );
}

/** Note references as superscript numbers; the link keeps its focus ring. */
const NOTE_REFERENCES =
  "[&_a[href^='#note-']]:tw-ml-px [&_a[href^='#note-']]:tw-align-super [&_a[href^='#note-']]:tw-text-[0.7em] [&_a[href^='#note-']]:tw-font-semibold [&_a[href^='#note-']]:tw-leading-none [&_a[href^='#note-']]:tw-no-underline";

/** Smaller type for the notes and the document history. */
const APPARATUS = "[&_li]:tw-text-sm [&_p]:tw-text-sm [&_p]:tw-leading-6";

/**
 * A verified text: its body, its notes as a numbered list where the text
 * places them, anything after them, and its revision history and research
 * cutoff collapsed at the foot. The words are the verified bytes; only
 * their layout differs. `headings` is `document` when the text sits
 * directly under the page's H1, `nested` when it sits under an H2.
 */
export function ReadingText({
  layout,
  headings,
  subtitle = false,
  sourcePath = null,
  resolveLink,
}: Readonly<{
  layout: OnchainTextLayout;
  headings: "document" | "nested";
  /** Show the text's own subtitle as its first line. */
  subtitle?: boolean;
  /** The text's path in the Museum's repository, for its relative links. */
  sourcePath?: string | null;
  /** Links between texts and to old Museum addresses resolve through this. */
  resolveLink?: TextLinkResolver | undefined;
}>) {
  if (isEmptyLayout(layout)) return null;
  const markdown = (text: string, className = "", headingIds = false) => (
    <MuseumMarkdown
      sourceCommit={null}
      sourcePath={sourcePath ?? undefined}
      resolveLink={resolveLink}
      headingIdPrefix={headingIds ? SECTION_ID_PREFIX : undefined}
      documentHeadings={headings === "document"}
      nestedDocumentHeadings={headings === "nested"}
      className={`tw-break-words ${className}`}
    >
      {text}
    </MuseumMarkdown>
  );
  return (
    <div className="tw-max-w-3xl">
      <div className={`tw-space-y-4 ${NOTE_REFERENCES}`}>
        {subtitle && layout.subtitle !== null ? (
          <p className="tw-m-0 tw-text-lg tw-leading-8 tw-text-iron-100">
            {plainHeading(layout.subtitle)}
          </p>
        ) : null}
        {layout.body.trim() === "" ? null : (
          <>
            <TextContents
              headings={textHeadings(layout.body, SECTION_ID_PREFIX)}
            />
            {markdown(layout.body, "", true)}
          </>
        )}
        {layout.notes.length === 0 ? null : (
          <>
            {layout.notesHeaded ? null : (
              <h3 className="tw-m-0 tw-mt-8 tw-text-xl tw-font-semibold tw-text-white">
                {t(locale, "museum.catalogue.decisions.text.notes")}
              </h3>
            )}
            <ol
              className={`tw-m-0 tw-list-decimal tw-space-y-2 tw-pl-6 tw-text-iron-300 ${APPARATUS}`}
            >
              {layout.notes.map((note) => (
                <li
                  key={note.number}
                  id={`${NOTE_ID_PREFIX}${note.number}`}
                  className="tw-scroll-mt-24 tw-pl-1 target:tw-rounded-sm target:tw-bg-primary-400/10"
                >
                  {markdown(note.markdown)}
                </li>
              ))}
            </ol>
          </>
        )}
        {layout.after.trim() === "" ? null : markdown(layout.after)}
      </div>
      {layout.history === null ? null : (
        <details className="tw-mt-10 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-4">
          <summary className="tw-min-h-11 tw-cursor-pointer tw-py-2 tw-text-sm tw-font-medium tw-text-primary-300 focus-visible:tw-rounded-sm focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400">
            {t(locale, "museum.catalogue.decisions.text.history")}
          </summary>
          <div className={`tw-mt-4 tw-text-iron-300 ${APPARATUS}`}>
            {markdown(layout.history)}
          </div>
        </details>
      )}
    </div>
  );
}
