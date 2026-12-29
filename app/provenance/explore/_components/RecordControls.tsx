"use client";

import { useId, useRef, useState } from "react";
import type { Hex } from "viem";
import "@/i18n/namespaces/provenance-explorer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { parseSubjectId, type RegistryView } from "@/lib/provenance-site/explorer";
import { BUTTON, ERROR_TEXT, HINT, INPUT, LABEL, SMALL } from "../../_components/ui";
import { integer } from "./explorerText";
import { NO_FILTER, type RecordFilter } from "./recordPages";

export function FindRecord({
  initialText,
  searching,
  finding,
  onFind,
  onClear,
}: Readonly<{
  initialText: string;
  searching: boolean;
  finding: boolean;
  onFind: (subjectId: Hex) => void;
  onClear: () => void;
}>) {
  const locale = useBrowserLocale();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(initialText);
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      className="tw-flex tw-flex-col tw-gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const subjectId = parseSubjectId(text);
        setInvalid(subjectId === null);
        if (subjectId !== null) onFind(subjectId);
      }}
    >
      <label htmlFor={id} className={LABEL}>
        {t(locale, "provenance.explorer.records.find")}
      </label>
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <input
          ref={inputRef}
          id={id}
          className={`${INPUT} tw-min-w-0 tw-font-mono sm:tw-flex-1`}
          value={text}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={invalid}
          aria-describedby={`${id}-hint`}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className={BUTTON} disabled={finding}>
          {t(locale, "provenance.explorer.records.findButton")}
        </button>
        {searching && (
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              setText("");
              setInvalid(false);
              inputRef.current?.focus();
              onClear();
            }}
          >
            {t(locale, "provenance.explorer.records.findBack")}
          </button>
        )}
      </div>
      <p id={`${id}-hint`} className={invalid ? ERROR_TEXT : HINT}>
        {t(
          locale,
          invalid
            ? "provenance.explorer.records.findInvalid"
            : "provenance.explorer.records.findHint"
        )}
      </p>
    </form>
  );
}

export function RecordFilters({
  view,
  value,
  busy,
  onChange,
}: Readonly<{
  view: RegistryView;
  value: RecordFilter;
  busy: boolean;
  onChange: (filter: RecordFilter) => void;
}>) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-grid tw-min-w-0 tw-items-end tw-gap-3 sm:tw-grid-cols-[1fr_1fr_auto]">
      <label className={`${LABEL} tw-flex tw-min-w-0 tw-flex-col tw-gap-1`}>
        {t(locale, "provenance.explorer.history.label")}
        <input
          className={INPUT}
          type="search"
          maxLength={256}
          placeholder={t(locale, "common.search")}
          disabled={busy}
          value={value.label}
          onChange={(e) => onChange({ ...value, label: e.target.value })}
        />
      </label>
      <label className={`${LABEL} tw-flex tw-min-w-0 tw-flex-col tw-gap-1`}>
        {t(locale, "provenance.explorer.records.type")}
        <select
          className={INPUT}
          disabled={busy}
          value={value.type}
          onChange={(e) => onChange({ ...value, type: e.target.value })}
        >
          <option value="">{t(locale, "waves.discovery.filter.all")}</option>
          {view.registrations.recordTypes.map(({ id, literal }) => (
            <option key={id} value={id.toLowerCase()}>
              {literal}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={BUTTON}
        disabled={busy || (!value.label && !value.type)}
        onClick={() => onChange(NO_FILTER)}
      >
        {t(locale, "common.clear")}
      </button>
    </div>
  );
}

export function Pagination({
  page,
  pages,
  busy,
  onPage,
}: Readonly<{
  page: number;
  pages: number;
  busy: boolean;
  onPage: (page: number) => void;
}>) {
  const locale = useBrowserLocale();
  return (
    <nav
      aria-label={t(locale, "provenance.explorer.records.pagination")}
      className="tw-flex tw-flex-wrap tw-items-center tw-gap-3"
    >
      <button
        type="button"
        className={BUTTON}
        disabled={page === 0 || busy}
        onClick={() => onPage(page - 1)}
      >
        {t(locale, "provenance.explorer.records.previous")}
      </button>
      <span className={SMALL} aria-live="polite">
        {t(locale, "provenance.explorer.records.page", {
          page: integer(locale, page + 1),
          pages: integer(locale, pages),
        })}
      </span>
      <button
        type="button"
        className={BUTTON}
        disabled={page >= pages - 1 || busy}
        onClick={() => onPage(page + 1)}
      >
        {t(locale, "provenance.explorer.records.next")}
      </button>
    </nav>
  );
}
