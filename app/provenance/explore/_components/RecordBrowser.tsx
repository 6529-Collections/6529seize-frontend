"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Hex, PublicClient } from "viem";
import "@/i18n/namespaces/provenance-explorer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import {
  literalIndex,
  type SubjectSummary,
  type Version,
} from "@/lib/provenance-core/registry";
import {
  checkVersion,
  pageCount,
  parseSubjectId,
  readHistory,
  readRecordById,
  readRecordPage,
  type CheckOutcome,
  type RegistryView,
} from "@/lib/provenance-site/explorer";
import {
  BUTTON,
  ERROR_TEXT,
  H2,
  H3,
  HINT,
  INPUT,
  LABEL,
  MONO,
  SMALL,
} from "../../_components/ui";
import { CheckBadge, CheckDetail, type CheckState } from "./CheckResult";
import {
  algorithmName,
  cidText,
  integer,
  shortHex,
  utcTime,
} from "./explorerText";
import { useKeyedRead, type Load } from "./useKeyedRead";

/** Checks run at once when a visitor checks a whole page. */
const CHECKS_IN_FLIGHT = 4;

const IDLE: CheckState = { phase: "idle" };

const versionKey = (subjectId: Hex, version: number) =>
  `${subjectId}:${version}`;

type Checks = Readonly<Record<string, CheckState>>;
type RunCheck = (subjectId: Hex, version: Version) => Promise<CheckOutcome>;

function useChecks(view: RegistryView): { checks: Checks; run: RunCheck } {
  const [checks, setChecks] = useState<Checks>({});
  const run = useCallback<RunCheck>(
    async (subjectId, version) => {
      const key = versionKey(subjectId, version.version);
      setChecks((current) => ({ ...current, [key]: { phase: "checking" } }));
      const outcome = await checkVersion(
        version,
        view.registrations,
        view.chainId,
        view.registry
      );
      setChecks((current) => ({
        ...current,
        [key]: { phase: "done", outcome },
      }));
      return outcome;
    },
    [view]
  );
  return { checks, run };
}

function stateOf(checks: Checks, subjectId: Hex, version: number): CheckState {
  return checks[versionKey(subjectId, version)] ?? IDLE;
}

function CheckButton({
  version,
  state,
  onCheck,
}: Readonly<{ version: number; state: CheckState; onCheck: () => void }>) {
  const locale = useBrowserLocale();
  return (
    <button
      type="button"
      className={BUTTON}
      disabled={state.phase === "checking"}
      aria-label={t(locale, "provenance.explorer.check.buttonLabel", {
        version: integer(locale, version),
      })}
      onClick={onCheck}
    >
      {t(locale, "provenance.explorer.check.button")}
    </button>
  );
}

function RetryRow({
  message,
  onRetry,
}: Readonly<{ message: MessageKey; onRetry: () => void }>) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
      <p role="alert" className={ERROR_TEXT}>
        {t(locale, message)}
      </p>
      <button type="button" className={BUTTON} onClick={onRetry}>
        {t(locale, "provenance.explorer.status.retry")}
      </button>
    </div>
  );
}

function VersionFields({ version }: Readonly<{ version: Version }>) {
  const locale = useBrowserLocale();
  const label =
    version.label === ""
      ? t(locale, "provenance.explorer.none")
      : version.label;
  const rows: [string, string, boolean][] = [
    [
      t(locale, "provenance.explorer.history.release"),
      integer(locale, version.releaseId),
      false,
    ],
    [
      t(locale, "provenance.explorer.history.effective"),
      utcTime(locale, version.effectiveAt),
      false,
    ],
    [
      t(locale, "provenance.explorer.history.published"),
      utcTime(locale, version.publishedAt),
      false,
    ],
    [t(locale, "provenance.explorer.history.label"), label, false],
    [
      t(locale, "provenance.explorer.history.cid"),
      cidText(locale, version.cid),
      true,
    ],
    [
      t(locale, "provenance.explorer.history.digest", {
        algorithm: algorithmName(locale, version.contentHash.algorithm),
      }),
      version.contentHash.digest,
      true,
    ],
  ];
  return (
    <dl className="tw-m-0 tw-grid tw-gap-1">
      {rows.map(([term, value, mono]) => (
        <div
          key={term}
          className="tw-grid tw-gap-x-3 sm:tw-grid-cols-[9rem_minmax(0,1fr)]"
        >
          <dt className={HINT}>{term}</dt>
          <dd
            className={`tw-m-0 tw-min-w-0 ${mono ? MONO : "tw-text-xs tw-text-iron-200"}`}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function VersionItem({
  subjectId,
  version,
  checks,
  onCheck,
}: Readonly<{
  subjectId: Hex;
  version: Version;
  checks: Checks;
  onCheck: (version: Version) => void;
}>) {
  const locale = useBrowserLocale();
  const state = stateOf(checks, subjectId, version.version);
  return (
    <li className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-bg-iron-900/60 tw-p-3">
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <span className="tw-text-sm tw-font-semibold tw-text-iron-50">
          {t(locale, "provenance.explorer.history.version", {
            version: integer(locale, version.version),
          })}
        </span>
        {version.deleted ? (
          <span className="tw-text-red-200 tw-text-xs tw-font-semibold">
            {t(locale, "provenance.explorer.records.versionDeleted")}
          </span>
        ) : null}
        <CheckBadge state={state} />
      </div>
      <VersionFields version={version} />
      <div
        className="tw-flex tw-flex-col tw-items-start tw-gap-2"
        aria-live="polite"
      >
        <CheckButton
          version={version.version}
          state={state}
          onCheck={() => onCheck(version)}
        />
        <CheckDetail state={state} />
      </div>
    </li>
  );
}

function VersionHistory({
  client,
  view,
  summary,
  checks,
  onCheck,
}: Readonly<{
  client: PublicClient;
  view: RegistryView;
  summary: SubjectSummary;
  checks: Checks;
  onCheck: (version: Version) => void;
}>) {
  const locale = useBrowserLocale();
  const [attempt, setAttempt] = useState(0);
  const headingId = useId();
  const read = useCallback(
    () =>
      readHistory(
        client,
        view.registry,
        summary.id,
        summary.subject.versionCount,
        view.block.number
      ),
    [client, view, summary]
  );
  const load = useKeyedRead(`history:${attempt}`, read);

  return (
    <div
      className="tw-flex tw-flex-col tw-gap-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-3"
      aria-labelledby={headingId}
      role="group"
    >
      <h4
        id={headingId}
        className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-100"
      >
        {t(locale, "provenance.explorer.history.heading")}
      </h4>
      {load.status === "loading" ? (
        <output className={`${SMALL} empty:tw-sr-only`}>
          {t(locale, "provenance.explorer.history.loading")}
        </output>
      ) : null}
      {load.status === "error" ? (
        <RetryRow
          message="provenance.explorer.history.failed"
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : null}
      {load.status === "ready" &&
      load.value.length < summary.subject.versionCount ? (
        <p className={HINT}>
          {t(locale, "provenance.explorer.list.newest", {
            shown: integer(locale, load.value.length),
            total: integer(locale, summary.subject.versionCount),
          })}
        </p>
      ) : null}
      {load.status === "ready" ? (
        <ol className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0">
          {[...load.value].reverse().map((version) => (
            <VersionItem
              key={version.version}
              subjectId={summary.id}
              version={version}
              checks={checks}
              onCheck={onCheck}
            />
          ))}
        </ol>
      ) : null}
    </div>
  );
}

/** The deletion a record row names: every version, the newest one, or none. */
function deletionKey(summary: SubjectSummary): MessageKey | null {
  if (summary.subject.deleted) {
    return "provenance.explorer.records.subjectDeleted";
  }
  if (summary.latest?.deleted === true) {
    return "provenance.explorer.records.versionDeleted";
  }
  return null;
}

function rowLabel(locale: SupportedLocale, summary: SubjectSummary): string {
  const label = summary.latest?.label ?? "";
  return label === ""
    ? t(locale, "provenance.explorer.records.noLabel")
    : label;
}

function RecordRow({
  client,
  view,
  summary,
  types,
  checks,
  defaultOpen,
  onCheck,
  onToggleHistory,
}: Readonly<{
  client: PublicClient;
  view: RegistryView;
  summary: SubjectSummary;
  types: ReadonlyMap<string, string>;
  checks: Checks;
  defaultOpen: boolean;
  onCheck: (subjectId: Hex, version: Version) => void;
  onToggleHistory: (open: boolean) => void;
}>) {
  const locale = useBrowserLocale();
  const [open, setOpen] = useState(defaultOpen);
  const historyId = useId();
  const { subject, latest } = summary;
  const type =
    types.get(subject.recordType.toLowerCase()) ?? shortHex(subject.recordType);
  const state =
    latest === undefined ? IDLE : stateOf(checks, summary.id, latest.version);
  const deletion = deletionKey(summary);
  return (
    <li className="tw-grid tw-min-w-0 tw-gap-x-4 tw-gap-y-2 tw-border-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-4 lg:tw-grid-cols-[minmax(0,1fr)_auto]">
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
        <h3 className={`${H3} tw-[overflow-wrap:anywhere] tw-break-words`}>
          {rowLabel(locale, summary)}
        </h3>
        <p className={SMALL}>
          <span className="tw-text-iron-400">
            {t(locale, "provenance.explorer.records.type")}:{" "}
          </span>
          <span className="tw-break-all tw-font-mono tw-text-xs">{type}</span>
          <span className="tw-ms-2">
            {t(locale, "provenance.explorer.records.version", {
              version: integer(locale, latest?.version ?? subject.versionCount),
              count: integer(locale, subject.versionCount),
            })}
          </span>
          {deletion === null ? null : (
            <span className="tw-text-red-200 tw-ml-2 tw-font-semibold">
              {t(locale, deletion)}
            </span>
          )}
        </p>
        <p className={`${HINT} tw-break-all`}>
          {t(locale, "provenance.explorer.records.subjectId")}:{" "}
          <span className="tw-font-mono">{summary.id}</span>
        </p>
      </div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <CheckBadge state={state} />
        {latest === undefined ? null : (
          <CheckButton
            version={latest.version}
            state={state}
            onCheck={() => onCheck(summary.id, latest)}
          />
        )}
        <button
          type="button"
          className={BUTTON}
          aria-expanded={open}
          aria-controls={historyId}
          onClick={() => {
            const next = !open;
            setOpen(next);
            onToggleHistory(next);
          }}
        >
          {t(
            locale,
            open
              ? "provenance.explorer.records.hideHistory"
              : "provenance.explorer.records.showHistory"
          )}
        </button>
      </div>
      <div aria-live="polite" className="tw-col-span-full empty:tw-sr-only">
        <CheckDetail state={state} />
      </div>
      <div
        id={historyId}
        className="tw-col-span-full tw-min-w-0 empty:tw-hidden"
      >
        {open ? (
          <VersionHistory
            client={client}
            view={view}
            summary={summary}
            checks={checks}
            onCheck={(version) => onCheck(summary.id, version)}
          />
        ) : null}
      </div>
    </li>
  );
}

function FindRecord({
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

interface BatchState {
  readonly done: number;
  readonly total: number;
  readonly matches: number;
  readonly mismatches: number;
}

function batchText(locale: SupportedLocale, batch: BatchState | null): string {
  if (batch === null) return "";
  if (batch.done < batch.total) {
    return t(locale, "provenance.explorer.records.checkProgress", {
      done: integer(locale, batch.done),
      total: integer(locale, batch.total),
    });
  }
  return t(locale, "provenance.explorer.records.checkSummary", {
    total: integer(locale, batch.total),
    matches: integer(locale, batch.matches),
    mismatches: integer(locale, batch.mismatches),
    others: integer(locale, batch.total - batch.matches - batch.mismatches),
  });
}

/**
 * The button that checks every record shown, with its progress. The list keys it by page, so a new
 * page starts with no count.
 */
function PageCheck({
  summaries,
  run,
}: Readonly<{ summaries: readonly SubjectSummary[]; run: RunCheck }>) {
  const locale = useBrowserLocale();
  const [batch, setBatch] = useState<BatchState | null>(null);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );

  const checkAll = async () => {
    const targets = summaries.flatMap((summary) =>
      summary.latest === undefined
        ? []
        : [{ subjectId: summary.id, version: summary.latest }]
    );
    const tally = { done: 0, total: targets.length, matches: 0, mismatches: 0 };
    setBatch({ ...tally });
    let next = 0;
    const worker = async () => {
      while (next < targets.length) {
        const target = targets[next++]!;
        const outcome = await run(target.subjectId, target.version);
        if (!mounted.current) return;
        tally.done += 1;
        if (outcome.status === "matches") tally.matches += 1;
        if (outcome.status === "mismatch") tally.mismatches += 1;
        setBatch({ ...tally });
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(CHECKS_IN_FLIGHT, targets.length) }, worker)
    );
  };

  const running = batch !== null && batch.done < batch.total;
  return (
    <div className="tw-flex tw-flex-col tw-items-start tw-gap-2">
      <button
        type="button"
        className={BUTTON}
        disabled={summaries.length === 0 || running}
        onClick={() => {
          void checkAll();
        }}
      >
        {t(locale, "provenance.explorer.records.checkPage")}
      </button>
      <output className={`${SMALL} empty:tw-sr-only`}>
        {batchText(locale, batch)}
      </output>
    </div>
  );
}

function Pagination({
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

interface RecordFilter {
  readonly label: string;
  readonly type: string;
}

const NO_FILTER: RecordFilter = { label: "", type: "" };

function filteredRows(rows: readonly SubjectSummary[], filter: RecordFilter) {
  const label = filter.label.trim().normalize().toLowerCase();
  if (!label && !filter.type) return rows;
  return rows.filter(
    (row) =>
      (!filter.type || row.subject.recordType.toLowerCase() === filter.type) &&
      (!label || row.latest?.label.normalize().toLowerCase().includes(label))
  );
}

function RecordFilters({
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

interface PageRequest {
  readonly start: number;
  readonly step: 1 | -1;
  readonly filter: RecordFilter;
}

interface RecordPage {
  readonly page: number;
  readonly rows: readonly SubjectSummary[];
}

// Each click can look ahead through eight pages at the same block. Stop on
// the first page with matches and never scan the registry on a keystroke.
const PAGE_SCAN_LIMIT = 8;

async function readMatchingPage(
  client: PublicClient,
  view: RegistryView,
  request: PageRequest,
  signal: AbortSignal
): Promise<RecordPage> {
  const total = view.overview.subjectCount;
  const pages = pageCount(total);
  const { start, step, filter } = request;
  const limit = filter.type || filter.label.trim() ? PAGE_SCAN_LIMIT : 1;
  const remaining = step === 1 ? pages - start : start + 1;
  const count = Math.min(remaining, limit);
  let page = start;
  let rows: readonly SubjectSummary[] = [];
  for (let i = 0; i < count && !signal.aborted; i++) {
    page = start + i * step;
    rows = await readRecordPage(
      client,
      view.registry,
      page,
      total,
      view.block.number
    );
    if (filteredRows(rows, filter).length > 0) break;
  }
  return { page, rows };
}

interface Search {
  readonly subjectId: Hex;
  readonly attempt: number;
}

/** What the list shows above its rows: loading, a failed read, or a search with no result. */
function ListStatus({
  load,
  searching,
  onRetry,
}: Readonly<{
  load: Load<RecordPage>;
  searching: boolean;
  onRetry: () => void;
}>) {
  const locale = useBrowserLocale();
  if (load.status === "loading") {
    return (
      <output className={`${SMALL} empty:tw-sr-only`}>
        {t(locale, "provenance.explorer.records.loading")}
      </output>
    );
  }
  if (load.status === "error") {
    return (
      <RetryRow
        message="provenance.explorer.records.failed"
        onRetry={onRetry}
      />
    );
  }
  if (searching && load.value.rows.length === 0) {
    return (
      <output className={SMALL}>
        {t(locale, "provenance.explorer.records.findNone")}
      </output>
    );
  }
  return null;
}

function RecordPages({
  client,
  view,
  subject,
  onSubjectChange,
}: Readonly<{
  client: PublicClient;
  view: RegistryView;
  subject: Hex | null;
  onSubjectChange: (subject: Hex | null) => void;
}>) {
  const locale = useBrowserLocale();
  const total = view.overview.subjectCount;
  const pages = pageCount(total);
  const block = view.block.number;
  const [filter, setFilter] = useState(NO_FILTER);
  const [request, setRequest] = useState<PageRequest>({
    start: 0,
    step: 1,
    filter: NO_FILTER,
  });
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState<Search | null>(() =>
    subject === null ? null : { subjectId: subject, attempt: 1 }
  );
  const { checks, run } = useChecks(view);
  const types = useMemo(
    () => literalIndex(view.registrations),
    [view.registrations]
  );

  const read = useCallback(
    async (signal: AbortSignal): Promise<RecordPage> => {
      if (search === null) {
        return readMatchingPage(client, view, request, signal);
      }
      const found = await readRecordById(
        client,
        view.registry,
        search.subjectId,
        block
      );
      return { page: request.start, rows: found === null ? [] : [found] };
    },
    [client, view, block, request, search]
  );
  const listKey =
    search === null
      ? JSON.stringify(request)
      : `find:${search.subjectId}:${search.attempt}`;
  const load = useKeyedRead(`${listKey}:${attempt}`, read);
  const page = load.status === "ready" ? load.value.page : request.start;
  const rows = load.status === "ready" ? load.value.rows : [];
  const shown = search ? rows : filteredRows(rows, filter);

  return (
    <>
      <div className="tw-grid tw-min-w-0 tw-items-start tw-gap-3 lg:tw-grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:tw-gap-8">
        <FindRecord
          initialText={search?.subjectId ?? ""}
          searching={search !== null}
          finding={search !== null && load.status === "loading"}
          onFind={(subjectId) => {
            setRequest({ start: page, step: 1, filter: NO_FILTER });
            setFilter(NO_FILTER);
            setSearch((current) => ({
              subjectId,
              attempt: (current?.attempt ?? 0) + 1,
            }));
            onSubjectChange(subjectId);
          }}
          onClear={() => {
            setSearch(null);
            onSubjectChange(null);
          }}
        />
        <div className="tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-items-center lg:tw-flex-col lg:tw-items-start lg:tw-pt-7">
          <PageCheck
            key={JSON.stringify([listKey, filter])}
            summaries={shown}
            run={run}
          />
          <p className={`${HINT} tw-max-w-xl`}>
            {t(locale, "provenance.explorer.records.checkLimit")}
          </p>
        </div>
      </div>
      {search === null ? (
        <RecordFilters
          view={view}
          value={filter}
          busy={load.status === "loading"}
          onChange={(next) => {
            setFilter(next);
            if (subject !== null) onSubjectChange(null);
          }}
        />
      ) : null}
      {load.status === "ready" && search === null && shown.length === 0 ? (
        <output className={SMALL}>{t(locale, "common.noResults")}</output>
      ) : null}
      <ListStatus
        load={load}
        searching={search !== null}
        onRetry={() => setAttempt((n) => n + 1)}
      />
      {shown.length === 0 ? null : (
        <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0">
          {shown.map((summary) => (
            <RecordRow
              key={
                search === null
                  ? summary.id
                  : `find:${summary.id}:${search.attempt}`
              }
              client={client}
              view={view}
              summary={summary}
              types={types}
              checks={checks}
              defaultOpen={search !== null}
              onCheck={(subjectId, version) => {
                void run(subjectId, version);
              }}
              onToggleHistory={(isOpen) => {
                if (search !== null) return;
                if (isOpen) {
                  onSubjectChange(summary.id);
                } else if (subject === summary.id) {
                  onSubjectChange(null);
                }
              }}
            />
          ))}
        </ul>
      )}
      {search === null && pages > 1 ? (
        <Pagination
          page={page}
          pages={pages}
          busy={load.status === "loading"}
          onPage={(next) => {
            setRequest({
              start: Math.min(pages - 1, Math.max(0, next)),
              step: next > page ? 1 : -1,
              filter,
            });
            if (subject !== null) {
              onSubjectChange(null);
            }
          }}
        />
      ) : null}
    </>
  );
}

/** The registry's records, a page at a time, each with its version history and content check. */
export default function RecordBrowser({
  client,
  view,
  subject,
  onSubjectChange,
}: Readonly<{
  client: PublicClient;
  view: RegistryView;
  subject: Hex | null;
  onSubjectChange: (subject: Hex | null) => void;
}>) {
  const locale = useBrowserLocale();
  const total = view.overview.subjectCount;
  return (
    <section
      aria-labelledby="explorer-records-heading"
      className="tw-flex tw-min-w-0 tw-flex-col tw-gap-3 tw-border-0 tw-border-t tw-border-solid tw-border-iron-700 tw-pt-5"
    >
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-4 tw-gap-y-1">
        <h2 id="explorer-records-heading" className={H2}>
          {t(locale, "provenance.explorer.records.heading")}{" "}
          <span className="tw-font-normal tw-tabular-nums tw-text-iron-400">
            {integer(locale, total)}
          </span>
        </h2>
        <p className={SMALL}>
          {t(locale, "provenance.explorer.records.order")}
        </p>
      </div>
      {total === 0 ? (
        <p className={SMALL}>
          {t(locale, "provenance.explorer.records.empty")}
        </p>
      ) : (
        <RecordPages
          client={client}
          view={view}
          subject={subject}
          onSubjectChange={onSubjectChange}
        />
      )}
    </section>
  );
}
