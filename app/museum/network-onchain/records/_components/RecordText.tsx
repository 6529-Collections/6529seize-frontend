import { MuseumMarkdown } from "@/components/museum/MuseumMarkdown";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { OnchainTextLayout } from "@/lib/museum/onchain/textLayout";

const locale = DEFAULT_LOCALE;

const NOTE_ID_PREFIX = "onchain-note-";

export function noteHref(number: number): string {
  return `#${NOTE_ID_PREFIX}${number}`;
}

/** Note references as superscript numbers; the link keeps its focus ring. */
const NOTE_REFERENCES =
  "[&_a[href^='#onchain-note-']]:tw-ml-px [&_a[href^='#onchain-note-']]:tw-align-super [&_a[href^='#onchain-note-']]:tw-text-[0.7em] [&_a[href^='#onchain-note-']]:tw-font-semibold [&_a[href^='#onchain-note-']]:tw-leading-none [&_a[href^='#onchain-note-']]:tw-no-underline";

/** Smaller type for the notes and the document history. */
const APPARATUS = "[&_li]:tw-text-sm [&_p]:tw-text-sm [&_p]:tw-leading-6";

/**
 * A verified text: its body, its notes as a numbered list where the text
 * places them, anything after them, and its revision history collapsed at
 * the end. The words are the verified bytes; only their layout differs.
 */
export function RecordText({
  layout,
  sourceCommit,
  sourcePath,
}: Readonly<{
  layout: OnchainTextLayout;
  sourceCommit: string | null;
  sourcePath: string | undefined;
}>) {
  const markdown = (text: string, className = "") => (
    <MuseumMarkdown
      sourceCommit={sourceCommit}
      sourcePath={sourcePath}
      className={`tw-break-words ${className}`}
    >
      {text}
    </MuseumMarkdown>
  );
  return (
    <section
      aria-label={t(locale, "museum.onchain.record.document")}
      className="tw-mb-12 tw-max-w-3xl"
    >
      <div className={`tw-space-y-4 ${NOTE_REFERENCES}`}>
        {layout.body === "" ? null : markdown(layout.body)}
        {layout.notes.length === 0 ? null : (
          <>
            {layout.notesHeaded ? null : (
              <h3 className="tw-mt-7 tw-text-xl tw-font-semibold tw-text-white">
                {t(locale, "museum.onchain.text.notes")}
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
        {layout.after === "" ? null : markdown(layout.after)}
      </div>
      {layout.history === null ? null : (
        <details className="tw-mt-10 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-4">
          <summary className="tw-cursor-pointer tw-text-sm tw-font-medium tw-text-primary-300 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400">
            {t(locale, "museum.onchain.text.history")}
          </summary>
          <div className={`tw-mt-4 tw-text-iron-300 ${APPARATUS}`}>
            {markdown(layout.history)}
          </div>
        </details>
      )}
    </section>
  );
}
