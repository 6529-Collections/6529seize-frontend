"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import { useId, useState, type ReactNode } from "react";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import { standardWords, summaryText, readableEdtf } from "./standardsText";
import type {
  StandardSummary,
  StandardDocument,
  StandardKind,
} from "@/lib/museum/catalogue/standardsExport";
import type { StandardsInput } from "@/lib/museum/catalogue/types";
import { FOCUS_RING, QUIET_BUTTON, SCROLL_AREA, TEXT_LINK } from "../styles";

/** One standard in the list, with the words the server wrote for it. */
export interface StandardItem {
  readonly kind: StandardKind;
  readonly summary: StandardSummary;
  /** For IIIF: the manifest's address and a viewer opened on it. */
  readonly manifest: { readonly url: string; readonly viewer: string } | null;
}

interface StandardDocumentProps {
  readonly kind: StandardKind;
  readonly document: string;
  readonly input: StandardsInput;
  readonly origin: string;
}

/**
 * The document, written by the exporter loaded on demand; null when the
 * exporter writes nothing, throws, or its code fails to load. Never rejects.
 */
async function writeDocument(
  kind: StandardKind,
  input: StandardsInput,
  origin: string
): Promise<StandardDocument | null> {
  try {
    const { exportStandard } =
      await import("@/lib/museum/catalogue/standardsExport");
    return await exportStandard(kind, input, origin);
  } catch {
    return null;
  }
}

/** Opens another site in a new tab: shown with an arrow, said in words. */
function NewTab() {
  const locale = useBrowserLocale();

  return (
    <>
      <ArrowTopRightOnSquareIcon
        aria-hidden="true"
        className="tw-ml-1 tw-inline tw-size-3.5 tw-align-[-0.125em]"
      />
      <span className="tw-sr-only">{` ${t(locale, "museum.catalogue.shell.newTab")}`}</span>
    </>
  );
}

/**
 * The standards a subject's records can be written in: one compact row
 * each, its name and Show control and what the record states in it. Show
 * opens, under the row, who keeps the standard and then the document.
 */
export function StandardDocuments({
  items,
  input,
  origin,
}: Readonly<{
  items: readonly StandardItem[];
  input: StandardsInput;
  origin: string;
}>) {
  const locale = useBrowserLocale();

  return (
    <ul className="tw-m-0 tw-list-none tw-space-y-3 tw-p-0">
      {items.map(({ kind, summary, manifest }) => {
        const item = {
          kind,
          manifest,
          ...standardWords(kind, locale),
          summary: summaryText(summary, locale),
        };
        return (
          <li
            key={item.kind}
            className="tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-3"
          >
            <StandardDocumentView
              kind={item.kind}
              document={item.document}
              about={item.about}
              input={input}
              origin={origin}
              heading={
                <h4 className="tw-m-0 tw-min-w-0 tw-break-words tw-text-sm tw-font-semibold tw-text-iron-100">
                  {item.name}
                </h4>
              }
            >
              <div className="tw-max-w-3xl">
                {item.summary === null ? null : (
                  <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200">
                    {item.summary}
                  </p>
                )}
                {item.manifest === null ? null : (
                  <p className="tw-m-0 tw-mt-1 tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-1 tw-text-sm tw-leading-6">
                    <a
                      href={item.manifest.viewer}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={TEXT_LINK}
                    >
                      {t(locale, "museum.catalogue.standards.iiif.viewer")}
                      <NewTab />
                    </a>
                    <a
                      href={item.manifest.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={TEXT_LINK}
                    >
                      {t(
                        locale,
                        "museum.catalogue.standards.iiif.manifestLink"
                      )}
                      <NewTab />
                    </a>
                  </p>
                )}
              </div>
            </StandardDocumentView>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A standard's name with its Show control on one row and the lines about
 * the record under it. Opened, it says who keeps the standard, then gives
 * the full document: written in the browser by the toolkit's exporter,
 * loaded only when the visitor opens it, with Copy and Download.
 */
function StandardDocumentView({
  kind,
  document: name,
  about,
  input,
  origin,
  heading,
  children,
}: StandardDocumentProps & {
  /** Who keeps the standard; shown when the row is open. */
  readonly about: string;
  readonly heading: ReactNode;
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();

  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [doc, setDoc] = useState<StandardDocument | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<
    | "museum.catalogue.standards.copied"
    | "museum.catalogue.standards.copyFailed"
    | "museum.catalogue.standards.downloaded"
    | null
  >(null);
  let status = "";
  if (feedback !== null && doc !== null) {
    status =
      feedback === "museum.catalogue.standards.downloaded"
        ? t(locale, feedback, { file: doc.fileName })
        : t(locale, feedback, { document: name });
  }

  const toggle = async () => {
    if (busy) return;
    if (open) {
      setOpen(false);
      return;
    }
    if (doc === null) {
      // A failed attempt is tried again the next time the visitor opens it.
      setBusy(true);
      const written = await writeDocument(kind, input, origin);
      setBusy(false);
      setDoc(written);
      setFailed(written === null);
    }
    setOpen(true);
  };

  const copy = async () => {
    if (doc === null) return;
    try {
      await navigator.clipboard.writeText(doc.text);
      setFeedback("museum.catalogue.standards.copied");
    } catch {
      setFeedback("museum.catalogue.standards.copyFailed");
    }
  };

  const download = () => {
    if (doc === null) return;
    const url = URL.createObjectURL(
      new Blob([doc.text], { type: `${doc.mediaType};charset=utf-8` })
    );
    const link = window.document.createElement("a");
    link.href = url;
    link.download = doc.fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    setFeedback("museum.catalogue.standards.downloaded");
  };

  return (
    <div className="tw-min-w-0">
      <div className="tw-flex tw-min-w-0 tw-items-center tw-justify-between tw-gap-4">
        {heading}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-busy={busy}
          aria-disabled={busy}
          // The visible word with the document it acts on, for assistive technology.
          aria-label={t(
            locale,
            open
              ? "museum.catalogue.standards.hide"
              : "museum.catalogue.standards.show",
            { document: name }
          )}
          onClick={() => void toggle()}
          className={`${QUIET_BUTTON} tw-shrink-0 ${busy ? "tw-cursor-progress" : ""}`}
        >
          <span
            aria-hidden="true"
            className={`tw-inline-block tw-transition-transform motion-reduce:tw-transition-none ${open ? "tw-rotate-90" : ""}`}
          >
            ›
          </span>
          {t(
            locale,
            open
              ? "museum.catalogue.standards.hideShort"
              : "museum.catalogue.standards.showShort"
          )}
        </button>
      </div>
      {children}
      <div id={panelId} hidden={!open} className="tw-mt-3 tw-min-w-0">
        {open ? (
          <p className="tw-m-0 tw-mb-3 tw-max-w-3xl tw-text-xs tw-leading-5 tw-text-iron-400">
            {about}
          </p>
        ) : null}
        {open && failed ? (
          <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, "museum.catalogue.standards.failed", { document: name })}
          </p>
        ) : null}
        {open && doc !== null ? (
          <>
            <div className="tw-mb-3 tw-flex tw-flex-wrap tw-items-center tw-gap-3">
              <button
                type="button"
                onClick={() => void copy()}
                aria-label={t(locale, "museum.catalogue.standards.copyLabel", {
                  document: name,
                })}
                className={QUIET_BUTTON}
              >
                {t(locale, "museum.catalogue.standards.copy")}
              </button>
              <button
                type="button"
                onClick={download}
                aria-label={t(
                  locale,
                  "museum.catalogue.standards.downloadLabel",
                  { document: name, file: doc.fileName }
                )}
                className={QUIET_BUTTON}
              >
                {t(locale, "museum.catalogue.standards.download")}
              </button>
              <span className="tw-break-all tw-font-mono tw-text-xs tw-text-iron-400">
                {doc.fileName}
              </span>
            </div>
            {/* Copy and Download say what they did, on screen and to assistive technology. */}
            <p
              role="status"
              aria-live="polite"
              className={
                status === ""
                  ? "tw-sr-only"
                  : "tw-m-0 tw-mb-3 tw-text-xs tw-leading-5 tw-text-iron-300"
              }
            >
              {status}
            </p>
            <pre
              tabIndex={0}
              role="region"
              aria-label={t(locale, "museum.catalogue.standards.codeLabel", {
                document: name,
              })}
              className={`tw-m-0 tw-max-h-[32rem] tw-max-w-full tw-overflow-auto tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-4 tw-font-mono tw-text-[0.8125rem] tw-leading-6 tw-text-iron-200 ${SCROLL_AREA} ${FOCUS_RING}`}
            >
              <code className="tw-bg-transparent tw-p-0 tw-text-[length:inherit] tw-text-iron-200">
                {doc.text}
              </code>
            </pre>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function StandardDate({ date }: Readonly<{ date: string }>) {
  const locale = useBrowserLocale();
  const readable = readableEdtf(date, locale);
  return (
    <>
      {readable ?? date}
      {/* The EDTF form only when it reads differently ("1948~"). */}
      {readable === null || readable === date ? null : (
        <span className="tw-ml-2 tw-font-mono tw-text-xs tw-text-iron-400">
          {t(locale, "museum.catalogue.standards.edtf", {
            value: date,
          })}
        </span>
      )}
    </>
  );
}
