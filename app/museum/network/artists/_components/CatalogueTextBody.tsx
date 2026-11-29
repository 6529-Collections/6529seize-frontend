import { MuseumMarkdown } from "@/components/museum/MuseumMarkdown";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { CatalogueText } from "@/lib/museum/catalogue/types";
import { layoutOnchainText } from "@/lib/museum/onchain/textLayout";

const locale = DEFAULT_LOCALE;

/** Every note anchor on these pages starts with this, whatever its text. */
const NOTE_ID_PREFIX = "note-";

/** Note references as superscript numbers; the link keeps its focus ring. */
const NOTE_REFERENCES =
  "[&_a[href^='#note-']]:tw-ml-px [&_a[href^='#note-']]:tw-align-super [&_a[href^='#note-']]:tw-text-[0.7em] [&_a[href^='#note-']]:tw-font-semibold [&_a[href^='#note-']]:tw-leading-none [&_a[href^='#note-']]:tw-no-underline";

/** Smaller type for the notes and the document history. */
const APPARATUS = "[&_li]:tw-text-sm [&_p]:tw-text-sm [&_p]:tw-leading-6";

function markdown(text: string, className = "") {
  return (
    <MuseumMarkdown
      sourceCommit={null}
      className={`tw-break-words ${className}`}
    >
      {text}
    </MuseumMarkdown>
  );
}

/**
 * A verified text, laid out as the on-chain record pages lay it out: the
 * body, its notes as a numbered list where the text places them, anything
 * after them, and its revision history collapsed at the end. The words are
 * the verified bytes; only their layout differs. `anchor` keeps note
 * addresses apart when one page shows several texts.
 */
export function CatalogueTextBody({
  text,
  anchor,
}: Readonly<{ text: CatalogueText; anchor: string }>) {
  const notePrefix = `${NOTE_ID_PREFIX}${anchor}-`;
  const layout = layoutOnchainText(
    text.markdown,
    (number) => `#${notePrefix}${number}`
  );
  return (
    <div className="tw-max-w-3xl">
      <div className={`tw-space-y-4 ${NOTE_REFERENCES}`}>
        {layout.subtitle === null ? null : (
          <p className="tw-m-0 tw-text-lg tw-leading-7 tw-text-iron-200">
            {layout.subtitle}
          </p>
        )}
        {layout.body === "" ? null : markdown(layout.body)}
        {layout.notes.length === 0 ? null : (
          <>
            {layout.notesHeaded ? null : (
              <h3 className="tw-mt-7 tw-text-xl tw-font-semibold tw-text-white">
                {t(locale, "museum.catalogue.artists.notes")}
              </h3>
            )}
            <ol
              className={`tw-m-0 tw-list-decimal tw-space-y-2 tw-pl-6 tw-text-iron-300 ${APPARATUS}`}
            >
              {layout.notes.map((note) => (
                <li
                  key={note.number}
                  id={`${notePrefix}${note.number}`}
                  className="tw-scroll-mt-24 tw-pl-1 target:tw-rounded-sm target:tw-bg-primary-400/10"
                >
                  {markdown(note.markdown)}
                </li>
              ))}
            </ol>
          </>
        )}
        {layout.after === "" ? null : markdown(layout.after)}
      </div>
      {layout.history === null ? null : (
        <details className="tw-mt-10 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-4">
          <summary className="tw-cursor-pointer tw-text-sm tw-font-medium tw-text-primary-300 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400">
            {t(locale, "museum.catalogue.artists.history")}
          </summary>
          <div className={`tw-mt-4 tw-text-iron-300 ${APPARATUS}`}>
            {markdown(layout.history)}
          </div>
        </details>
      )}
    </div>
  );
}
