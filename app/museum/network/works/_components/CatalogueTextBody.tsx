import { MuseumMarkdown } from "@/components/museum/MuseumMarkdown";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { CatalogueText } from "@/lib/museum/catalogue/types";
import {
  layoutOnchainText,
  type OnchainTextLayout,
} from "@/lib/museum/onchain/textLayout";
import { withEditorialFieldsAtFoot } from "../../_reading/editorialFields";

const locale = DEFAULT_LOCALE;

/** Note references as superscript numbers; the link keeps its focus ring. */
const NOTE_REFERENCES =
  "[&_a[href^='#note-']]:tw-ml-px [&_a[href^='#note-']]:tw-align-super [&_a[href^='#note-']]:tw-text-[0.7em] [&_a[href^='#note-']]:tw-font-semibold [&_a[href^='#note-']]:tw-leading-none [&_a[href^='#note-']]:tw-no-underline";

/** Smaller type for the notes and the document history. */
const APPARATUS = "[&_li]:tw-text-sm [&_p]:tw-text-sm [&_p]:tw-leading-6";

/**
 * A verified text laid out for reading: the leading `#` title dropped (the
 * page names the section), notes numbered where the text places them, and
 * the opening editorial fields (version, status, cutoff) with the revision
 * history collapsed at the foot. Null when nothing but history remains.
 * `noteId` keeps note anchors apart when a page shows several texts. A
 * record's own text in the Record block (`record`) keeps its fields where
 * they are and leaves its revision history to the record.
 */
export function catalogueTextLayout(
  text: CatalogueText,
  noteId: string,
  { record = false }: { readonly record?: boolean } = {}
): OnchainTextLayout | null {
  const laidOut = layoutOnchainText(
    text.markdown,
    (number) => `#note-${noteId}-${number}`
  );
  const layout = record
    ? { ...laidOut, history: null }
    : withEditorialFieldsAtFoot(laidOut);
  const empty =
    layout.subtitle === null &&
    layout.body.trim() === "" &&
    layout.notes.length === 0 &&
    layout.after.trim() === "";
  return empty ? null : layout;
}

/**
 * The words are the verified bytes; only their layout differs. Relative
 * links resolve against `sourcePath` (the text's `path`) and, with old
 * `/museum/network/…` addresses, through `resolveLink`
 * (`textLinkResolver(catalogue)`); a link with no page renders as words.
 * `headingIdPrefix` (`entry-`, `essay-`) gives the text's `#` and `##`
 * headings the ids a `TextContents` list with the same prefix links to.
 */
export function CatalogueTextBody({
  layout,
  noteId,
  sourcePath = null,
  resolveLink,
  headingIdPrefix,
}: Readonly<{
  layout: OnchainTextLayout;
  noteId: string;
  sourcePath?: string | null;
  resolveLink?: ((target: string) => string | null) | undefined;
  headingIdPrefix?: string | undefined;
}>) {
  const markdown = (text: string, headingIds = false) => (
    <MuseumMarkdown
      sourceCommit={null}
      sourcePath={sourcePath ?? undefined}
      resolveLink={resolveLink}
      headingIdPrefix={headingIds ? headingIdPrefix : undefined}
      nestedDocumentHeadings
      className="tw-break-words"
    >
      {text}
    </MuseumMarkdown>
  );
  return (
    <div className={`tw-max-w-3xl tw-space-y-4 ${NOTE_REFERENCES}`}>
      {layout.subtitle === null ? null : (
        <p className="tw-m-0 tw-text-lg tw-leading-8 tw-text-iron-200">
          {layout.subtitle}
        </p>
      )}
      {layout.body.trim() === "" ? null : markdown(layout.body, true)}
      {layout.notes.length === 0 ? null : (
        <>
          {layout.notesHeaded ? null : (
            <h3 className="tw-m-0 tw-mt-8 tw-text-lg tw-font-semibold tw-text-iron-50">
              {t(locale, "museum.catalogue.work.notes")}
            </h3>
          )}
          <ol className="tw-m-0 tw-list-decimal tw-space-y-2 tw-pl-6 tw-text-iron-300 [&_li]:tw-text-sm [&_p]:tw-text-sm [&_p]:tw-leading-6">
            {layout.notes.map((note) => (
              <li
                key={note.number}
                id={`note-${noteId}-${note.number}`}
                className="tw-scroll-mt-24 tw-pl-1 target:tw-rounded-sm target:tw-bg-primary-400/10"
              >
                {markdown(note.markdown)}
              </li>
            ))}
          </ol>
        </>
      )}
      {layout.after.trim() === "" ? null : markdown(layout.after, true)}
      {layout.history === null ? null : (
        <details className="tw-mt-10 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-4">
          <summary className="tw-min-h-11 tw-cursor-pointer tw-py-2 tw-text-sm tw-font-medium tw-text-primary-300 focus-visible:tw-rounded-sm focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400">
            {t(locale, "museum.catalogue.work.history")}
          </summary>
          <div className={`tw-mt-4 tw-text-iron-300 ${APPARATUS}`}>
            {markdown(layout.history)}
          </div>
        </details>
      )}
    </div>
  );
}
