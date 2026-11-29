import { MuseumMarkdown } from "@/components/museum/MuseumMarkdown";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { CatalogueText } from "@/lib/museum/catalogue/types";
import {
  layoutOnchainText,
  type OnchainTextLayout,
} from "@/lib/museum/onchain/textLayout";

const locale = DEFAULT_LOCALE;

/** Note references as superscript numbers; the link keeps its focus ring. */
const NOTE_REFERENCES =
  "[&_a[href^='#note-']]:tw-ml-px [&_a[href^='#note-']]:tw-align-super [&_a[href^='#note-']]:tw-text-[0.7em] [&_a[href^='#note-']]:tw-font-semibold [&_a[href^='#note-']]:tw-leading-none [&_a[href^='#note-']]:tw-no-underline";

/**
 * A verified text laid out for reading: the leading `#` title dropped (the
 * page names the section), notes numbered where the text places them, and
 * the revision history left to the record. Null when nothing remains.
 * `noteId` keeps note anchors apart when a page shows several texts.
 */
export function catalogueTextLayout(
  text: CatalogueText,
  noteId: string
): OnchainTextLayout | null {
  const layout = layoutOnchainText(
    text.markdown,
    (number) => `#note-${noteId}-${number}`
  );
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
    </div>
  );
}
