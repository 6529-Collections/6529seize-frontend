"use client";

import {
  ChevronDownIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/20/solid";
import { Fragment, useCallback, useMemo, useState } from "react";

import { formatNumber } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { viewText, pinnedDisplayCopy, type PinnedDisplay } from "./pinnedCopy";
import type { AiPinnedFile } from "@/lib/ai-page/pinned";
import AiPinnedCid, { type AiPinnedCopyText } from "./AiPinnedCid";
import { Badge, Badges, Fact, formatBytes, LINK } from "./AiPinnedParts";
import {
  aiPinnedGateLabel,
  fill,
  Gate,
  type AiPinnedGateText,
  type AiPinnedWhere,
  useAiPinnedWhere,
} from "./AiPinnedGate";

/** One registry entry, as the table, the search and its detail need it. */
export type AiPinnedRow = {
  readonly name: string;
  readonly model: string;
  readonly publisher: string | null;
  readonly does: string;
  readonly engines: readonly string[];
  readonly format: string;
  readonly license: string;
  readonly licenseUrl: string | null;
  readonly conditional: boolean;
  readonly conditions: string;
  /** Where the license doesn't apply, in words, or null. Such an entry's
   * CIDs are offered only where the visitor's country allows. */
  readonly territories: string | null;
  readonly size: string;
  /** Null unless the entry is open (permissive, applying everywhere). A
   * conditional entry's come from the files route after the visitor
   * accepts the license, and a territory-limited entry's only where its
   * license applies. */
  readonly filesCid: string | null;
  readonly manifestCid: string | null;
  /** Why 6529 AI doesn't serve it yet, or null. */
  readonly notServed: string | null;
  /** Why it is served on a Mac only, or null. */
  readonly macOnly: string | null;
  readonly refusals: boolean;
  readonly converted: boolean;
  readonly source: string | null;
  readonly sourceUrl: string | null;
  readonly files: string;
};

export type AiPinnedText = AiPinnedGateText & {
  readonly label: string;
  readonly search: string;
  readonly serve: {
    readonly label: string;
    readonly any: string;
    readonly yes: string;
    readonly no: string;
  };
  readonly license: {
    readonly label: string;
    readonly any: string;
    readonly permissive: string;
    readonly conditional: string;
  };
  readonly engine: { readonly label: string; readonly any: string };
  /** "{shown} of {total}". */
  readonly count: string;
  readonly clear: string;
  readonly none: string;
  readonly table: {
    readonly name: string;
    readonly hf: string;
    /** "{name} on Hugging Face …". */
    readonly hfLabel: string;
    readonly does: string;
    readonly license: string;
    readonly size: string;
    readonly folder: string;
    readonly manifest: string;
    readonly open: string;
  };
  readonly badge: {
    readonly conditional: string;
    readonly notServed: string;
    readonly macOnly: string;
    readonly refusals: string;
    /** "Not licensed in {territories}". */
    readonly territories: string;
  };
  /** A file's role in words, by the manifest's role name. */
  readonly roles: Readonly<Record<string, string>>;
  readonly detail: {
    readonly model: string;
    readonly format: string;
    readonly source: string;
    readonly converted: string;
    readonly license: string;
    readonly conditions: string;
    readonly files: string;
    readonly loading: string;
    readonly failed: string;
    readonly file: string;
    readonly role: string;
    readonly cid: string;
  };
  readonly copy: AiPinnedCopyText;
  /** "Copy the {what} of {name}". */
  readonly copyLabel: string;
  readonly copyWhat: {
    readonly folder: string;
    readonly manifest: string;
    readonly file: string;
  };
  /** "{size} GB", "{size} MB", "{size} kB". */
  readonly sizes: {
    readonly gb: string;
    readonly mb: string;
    readonly kb: string;
  };
};

type Serve = "any" | "yes" | "no";
type License = "any" | "permissive" | "conditional";
type Files = readonly AiPinnedFile[];
/** What the files route answers for one entry. */
type Loaded = {
  readonly filesCid: string;
  readonly manifestCid: string;
  readonly files: Files;
};
type FilesState = "loading" | "failed" | Loaded;

const SELECT =
  "tw-h-11 tw-min-w-0 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-px-2.5 tw-text-[15px] tw-text-iron-100 tw-transition hover:tw-border-white/20 focus:tw-border-primary-400/60 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 sm:tw-h-9 sm:tw-text-sm";

function FileList({
  row,
  files,
  text,
}: {
  readonly row: AiPinnedRow;
  readonly files: FilesState | undefined;
  readonly text: AiPinnedText;
}) {
  if (files === undefined || files === "loading") {
    return (
      <output className="tw-m-0 tw-block tw-text-sm tw-text-iron-400">
        {text.detail.loading}
      </output>
    );
  }
  if (files === "failed") {
    return (
      <p role="alert" className="tw-m-0 tw-text-sm tw-text-rose-300">
        {text.detail.failed}
      </p>
    );
  }
  return (
    <div className="tw-overflow-x-auto tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06]">
      <table className="tw-w-full tw-border-collapse tw-text-left tw-text-xs tw-leading-5">
        <thead className="tw-bg-white/[0.03]">
          <tr>
            <th
              scope="col"
              className="tw-px-2.5 tw-py-1.5 tw-font-semibold tw-text-iron-400"
            >
              {text.detail.file}
            </th>
            <th
              scope="col"
              className="tw-px-2.5 tw-py-1.5 tw-font-semibold tw-text-iron-400 max-sm:tw-hidden"
            >
              {text.detail.role}
            </th>
            <th
              scope="col"
              className="tw-px-2.5 tw-py-1.5 tw-text-right tw-font-semibold tw-text-iron-400"
            >
              {text.table.size}
            </th>
            <th
              scope="col"
              className="tw-px-2.5 tw-py-1.5 tw-font-semibold tw-text-iron-400"
            >
              {text.detail.cid}
            </th>
          </tr>
        </thead>
        <tbody>
          {files.files.map(([path, role, bytes, cid]) => (
            <tr
              key={path}
              className="tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.04]"
            >
              <td className="tw-max-w-[16rem] tw-break-all tw-px-2.5 tw-py-1 tw-font-mono tw-text-iron-200">
                {path}
              </td>
              <td className="tw-whitespace-nowrap tw-px-2.5 tw-py-1 tw-text-iron-400 max-sm:tw-hidden">
                {text.roles[role] ?? role}
              </td>
              <td className="tw-whitespace-nowrap tw-px-2.5 tw-py-1 tw-text-right tw-tabular-nums tw-text-iron-300">
                {formatBytes(bytes, text.sizes, text.locale)}
              </td>
              <td className="tw-px-2.5 tw-py-0.5">
                <AiPinnedCid
                  cid={cid}
                  short
                  text={text.copy}
                  label={fill(text.copyLabel, {
                    what: text.copyWhat.file,
                    name: `${row.name}/${path}`,
                  })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The row's two CIDs: from its props, or from the route once loaded. */
function cidsOf(
  row: AiPinnedRow,
  state: FilesState | undefined
): { readonly filesCid: string; readonly manifestCid: string } | null {
  if (row.filesCid && row.manifestCid) {
    return { filesCid: row.filesCid, manifestCid: row.manifestCid };
  }
  return typeof state === "object" ? state : null;
}

function Detail({
  row,
  files,
  where,
  onAccept,
  onCheck,
  text,
}: {
  readonly row: AiPinnedRow;
  readonly files: FilesState | undefined;
  readonly where: AiPinnedWhere | undefined;
  readonly onAccept: () => void;
  readonly onCheck: () => void;
  readonly text: AiPinnedText;
}) {
  const copyLabel = (what: string) =>
    fill(text.copyLabel, { what, name: row.name });
  const cids = cidsOf(row, files);
  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      {(row.notServed ?? row.macOnly) && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {row.notServed ?? row.macOnly}
        </p>
      )}
      <dl className="tw-m-0 tw-grid tw-gap-x-6 tw-gap-y-3 sm:tw-grid-cols-2">
        <Fact label={text.detail.model}>
          {row.model}
          {row.publisher && (
            <span className="tw-text-iron-400"> · {row.publisher}</span>
          )}
        </Fact>
        <Fact label={text.detail.format}>{row.format}</Fact>
        {cids && (
          <>
            <Fact label={text.table.folder}>
              <AiPinnedCid
                cid={cids.filesCid}
                text={text.copy}
                label={copyLabel(text.copyWhat.folder)}
              />
            </Fact>
            <Fact label={text.table.manifest}>
              <AiPinnedCid
                cid={cids.manifestCid}
                text={text.copy}
                label={copyLabel(text.copyWhat.manifest)}
              />
            </Fact>
          </>
        )}
        {/* A converted entry says so even when its weights have no source
            to link. */}
        {(Boolean(row.source) || row.converted) && (
          <Fact label={text.detail.source}>
            {row.source && row.sourceUrl && (
              <a
                href={row.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                {row.source}
              </a>
            )}
            {row.source && !row.sourceUrl && row.source}
            {row.converted && (
              <span className="tw-block tw-text-xs tw-text-iron-400">
                {text.detail.converted}
              </span>
            )}
          </Fact>
        )}
        <Fact label={text.detail.license}>
          {row.licenseUrl ? (
            <a
              href={row.licenseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={LINK}
            >
              {row.license}
            </a>
          ) : (
            row.license
          )}
          {row.conditional && (
            <span className="tw-ml-2">
              <Badge tone="amber">{text.badge.conditional}</Badge>
            </span>
          )}
        </Fact>
        <div className="sm:tw-col-span-2">
          <Fact label={text.detail.conditions}>
            <span className={row.conditional ? "tw-text-amber-100" : undefined}>
              {row.conditions}
            </span>
          </Fact>
        </div>
      </dl>
      {cids === null ? (
        <Gate
          row={row}
          state={files}
          where={where}
          onAccept={onAccept}
          onCheck={onCheck}
          text={text}
          linkClass={LINK}
        />
      ) : (
        <div>
          <h3 className="tw-m-0 tw-mb-2 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500">
            {text.detail.files} · {row.files}
          </h3>
          <FileList row={row} files={files} text={text} />
        </div>
      )}
    </div>
  );
}

function localizedDetail(
  original: string | null,
  translated: string | null
): string | null {
  if (!original) return null;
  if (!translated) return original;
  return translated;
}

/**
 * The registry's entries in one table, with a search over names,
 * publishers and CIDs and filters for what 6529 AI serves, the license
 * and the engine. A row opens to its details and its files, which load
 * when it first opens.
 */
export default function AiPinnedView({
  rows: baseRows,
  engines,
  text: override,
  display,
}: {
  readonly rows: readonly AiPinnedRow[];
  readonly engines: readonly string[];
  readonly text?: AiPinnedText;
  readonly display?: Readonly<Partial<Record<string, PinnedDisplay>>>;
}) {
  const locale = useBrowserLocale();
  const text = override ?? viewText(locale);
  const rows = useMemo(
    () =>
      baseRows.map((row) => {
        const info = display?.[row.name];
        if (!info) return row;
        const copy = pinnedDisplayCopy(locale, info);
        return {
          ...row,
          ...copy,
          territories: localizedDetail(row.territories, copy.territories),
          notServed: localizedDetail(row.notServed, copy.notServed),
        };
      }),
    [baseRows, display, locale]
  );
  const [query, setQuery] = useState("");
  const [serve, setServe] = useState<Serve>("any");
  const [license, setLicense] = useState<License>("any");
  const [engine, setEngine] = useState("any");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  // Each opened entry's CIDs and files, as the files route answered. For a
  // conditional license, only after the visitor accepted it on this visit.
  const [files, setFiles] = useState<Readonly<Record<string, FilesState>>>({});
  // Each opened territory-limited entry's country check.
  const [where, check] = useAiPinnedWhere();

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((row) => {
      if (serve === "yes" && row.notServed) return false;
      if (serve === "no" && !row.notServed) return false;
      if (license === "conditional" && !row.conditional) return false;
      if (license === "permissive" && row.conditional) return false;
      if (engine !== "any" && !row.engines.includes(engine)) return false;
      if (words.length === 0) return true;
      // The row's CIDs, including those loaded after the visitor accepted.
      const loaded = cidsOf(row, files[row.name]);
      const cids = loaded ? `${loaded.filesCid} ${loaded.manifestCid}` : "";
      const haystack =
        `${row.name} ${row.model} ${row.publisher ?? ""} ${row.does} ${row.license} ${cids}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [rows, query, serve, license, engine, files]);

  // A permissive entry: GET. A conditional one: POST, sent only by its
  // "I accept the license" button.
  const load = useCallback(async (name: string, accepted: boolean) => {
    setFiles((now) => ({ ...now, [name]: "loading" }));
    try {
      const response = await fetch(
        `/ai/models/pinned/files/${encodeURIComponent(name)}`,
        accepted
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ accept: true }),
            }
          : undefined
      );
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      const body = (await response.json()) as Loaded;
      setFiles((now) => ({ ...now, [name]: body }));
    } catch {
      setFiles((now) => ({ ...now, [name]: "failed" }));
    }
  }, []);

  const loadOnce = (row: AiPinnedRow, accepted: boolean) => {
    const state = files[row.name];
    if (state === undefined || state === "failed") {
      void load(row.name, accepted);
    }
  };

  const toggle = (row: AiPinnedRow) => {
    const next = new Set(open);
    if (next.has(row.name)) {
      next.delete(row.name);
    } else {
      next.add(row.name);
      if (row.filesCid) {
        loadOnce(row, false);
      } else if (row.territories) {
        const now = where[row.name];
        if (now === undefined || now === "failed") {
          void check(row.name);
        }
      }
    }
    setOpen(next);
  };

  const accept = (row: AiPinnedRow) => {
    const here = where[row.name];
    if (!row.territories || (typeof here === "object" && here.allowed)) {
      loadOnce(row, true);
    }
  };

  // The CID cells' button: opens the row, or on an open one whose
  // country check failed, checks again.
  const openRow = (row: AiPinnedRow) => {
    if (!open.has(row.name)) {
      toggle(row);
    } else if (row.territories && where[row.name] === "failed") {
      void check(row.name);
    }
  };

  const filtered =
    query !== "" || serve !== "any" || license !== "any" || engine !== "any";
  const clear = () => {
    setQuery("");
    setServe("any");
    setLicense("any");
    setEngine("any");
  };

  const head =
    "tw-px-2 tw-py-2 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500 sm:tw-px-3";
  const cell = "tw-px-2 tw-py-2.5 tw-align-top sm:tw-px-3";

  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      <fieldset
        aria-label={text.label}
        className="tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-gap-2 tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.08] tw-bg-iron-950/90 tw-p-3 lg:tw-flex-row lg:tw-items-center"
      >
        <label className="tw-relative tw-min-w-0 tw-flex-1">
          <span className="tw-sr-only">{text.search}</span>
          <MagnifyingGlassIcon
            aria-hidden="true"
            className="tw-pointer-events-none tw-absolute tw-left-3 tw-top-1/2 tw-size-4 -tw-translate-y-1/2 tw-text-iron-500"
          />
          <input
            type="search"
            value={query}
            placeholder={text.search}
            onChange={(event) => setQuery(event.target.value)}
            className="tw-h-11 tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-pl-9 tw-pr-3 tw-text-[15px] tw-text-iron-50 tw-transition placeholder:tw-text-iron-500 hover:tw-border-white/20 focus:tw-border-primary-400/60 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 sm:tw-h-9 sm:tw-text-sm"
          />
        </label>
        <div className="tw-grid tw-grid-cols-2 tw-gap-2 sm:tw-flex sm:tw-flex-wrap sm:tw-items-center">
          <label className="tw-flex tw-min-w-0 tw-flex-col">
            <span className="tw-sr-only">{text.serve.label}</span>
            <select
              value={serve}
              onChange={(event) => setServe(event.target.value as Serve)}
              className={SELECT}
            >
              <option value="any">{text.serve.any}</option>
              <option value="yes">{text.serve.yes}</option>
              <option value="no">{text.serve.no}</option>
            </select>
          </label>
          <label className="tw-flex tw-min-w-0 tw-flex-col">
            <span className="tw-sr-only">{text.license.label}</span>
            <select
              value={license}
              onChange={(event) => setLicense(event.target.value as License)}
              className={SELECT}
            >
              <option value="any">{text.license.any}</option>
              <option value="permissive">{text.license.permissive}</option>
              <option value="conditional">{text.license.conditional}</option>
            </select>
          </label>
          <label className="tw-col-span-2 tw-flex tw-min-w-0 tw-flex-col sm:tw-col-span-1">
            <span className="tw-sr-only">{text.engine.label}</span>
            <select
              value={engine}
              onChange={(event) => setEngine(event.target.value)}
              className={SELECT}
            >
              <option value="any">{text.engine.any}</option>
              {engines.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-3 lg:tw-justify-end">
          <p
            aria-live="polite"
            className="tw-m-0 tw-whitespace-nowrap tw-text-[13px] tw-tabular-nums tw-text-iron-400"
          >
            {fill(text.count, {
              shown: formatNumber(locale, shown.length),
              total: formatNumber(locale, rows.length),
            })}
          </p>
          {filtered && (
            <button
              type="button"
              onClick={clear}
              className="hover:tw-text-primary-200 tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-text-sm tw-font-medium tw-text-primary-300 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 sm:tw-min-h-8"
            >
              {text.clear}
            </button>
          )}
        </div>
      </fieldset>

      {shown.length === 0 ? (
        <p className="tw-m-0 tw-rounded-xl tw-border tw-border-dashed tw-border-white/10 tw-p-6 tw-text-center tw-text-sm tw-text-iron-400">
          {text.none}
        </p>
      ) : (
        <div className="tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.08]">
          <table className="tw-w-full tw-border-collapse tw-text-left tw-text-sm tw-leading-5">
            <thead className="tw-bg-white/[0.03]">
              <tr>
                <th scope="col" className={head}>
                  {text.table.name}
                </th>
                <th scope="col" className={`${head} tw-w-48 max-md:tw-hidden`}>
                  {text.table.does}
                </th>
                <th scope="col" className={`${head} tw-w-32 max-md:tw-hidden`}>
                  {text.table.license}
                </th>
                <th
                  scope="col"
                  className={`${head} tw-w-20 tw-text-right sm:tw-w-24`}
                >
                  {text.table.size}
                </th>
                <th scope="col" className={`${head} tw-w-44 max-xl:tw-hidden`}>
                  {text.table.folder}
                </th>
                <th scope="col" className={`${head} tw-w-44 max-xl:tw-hidden`}>
                  {text.table.manifest}
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const expanded = open.has(row.name);
                const id = `pinned-${row.name}`;
                const cids = cidsOf(row, files[row.name]);
                const gate = aiPinnedGateLabel(row, where[row.name], text);
                return (
                  <Fragment key={row.name}>
                    <tr
                      onClick={() => toggle(row)}
                      className={`tw-cursor-pointer tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-transition hover:tw-bg-white/[0.03] ${row.notServed ? "tw-text-iron-400" : ""}`}
                    >
                      <td className={cell}>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-controls={id}
                          aria-label={`${text.table.open}: ${row.name}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggle(row);
                          }}
                          className="tw-flex tw-max-w-full tw-items-start tw-gap-1.5 tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-font-mono tw-text-[13px] tw-font-medium tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                        >
                          <ChevronDownIcon
                            aria-hidden="true"
                            className={`tw-mt-0.5 tw-size-4 tw-flex-none tw-text-iron-500 tw-transition ${expanded ? "" : "-tw-rotate-90"}`}
                          />
                          <span className="tw-min-w-0 tw-break-all">
                            {row.name}
                          </span>
                        </button>
                        <span className="tw-line-clamp-1 tw-break-words tw-pl-[1.375rem] tw-text-xs tw-text-iron-500">
                          {row.publisher ? `${row.publisher} · ` : ""}
                          <span className="md:tw-hidden">{row.does}</span>
                          <span className="max-md:tw-hidden">{row.model}</span>
                        </span>
                        {row.sourceUrl && (
                          <a
                            href={row.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={fill(text.table.hfLabel, {
                              name: row.name,
                            })}
                            onClick={(event) => event.stopPropagation()}
                            className="tw-ml-[1.375rem] tw-inline-flex tw-min-h-6 tw-items-center tw-text-xs tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-2 hover:tw-decoration-primary-300 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                          >
                            {text.table.hf}
                          </a>
                        )}
                        <Badges row={row} text={text.badge} />
                      </td>
                      <td
                        className={`${cell} tw-text-iron-300 max-md:tw-hidden`}
                      >
                        {row.does}
                        <span className="tw-block tw-text-xs tw-text-iron-500">
                          {row.engines.join(", ")}
                        </span>
                      </td>
                      <td
                        className={`${cell} tw-break-words max-md:tw-hidden ${row.conditional ? "tw-text-amber-200" : "tw-text-iron-300"}`}
                      >
                        {row.license}
                      </td>
                      <td
                        className={`${cell} tw-whitespace-nowrap tw-text-right tw-tabular-nums tw-text-iron-300`}
                      >
                        {row.size}
                      </td>
                      {cids === null ? (
                        <td colSpan={2} className={`${cell} max-xl:tw-hidden`}>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              openRow(row);
                            }}
                            className={`tw-inline-flex tw-min-h-8 tw-items-center tw-rounded-md tw-border-0 tw-bg-transparent tw-px-1 tw-text-xs tw-font-medium tw-underline tw-underline-offset-2 focus:tw-outline-none focus-visible:tw-ring-2 ${gate.refused ? "tw-text-rose-200 tw-decoration-rose-200/40 hover:tw-text-rose-100 focus-visible:tw-ring-rose-300" : "tw-text-amber-200 tw-decoration-amber-200/40 hover:tw-text-amber-100 focus-visible:tw-ring-amber-300"}`}
                          >
                            {gate.label}
                          </button>
                        </td>
                      ) : (
                        <>
                          <td className={`${cell} max-xl:tw-hidden`}>
                            <AiPinnedCid
                              cid={cids.filesCid}
                              short
                              text={text.copy}
                              label={fill(text.copyLabel, {
                                what: text.copyWhat.folder,
                                name: row.name,
                              })}
                            />
                          </td>
                          <td className={`${cell} max-xl:tw-hidden`}>
                            <AiPinnedCid
                              cid={cids.manifestCid}
                              short
                              text={text.copy}
                              label={fill(text.copyLabel, {
                                what: text.copyWhat.manifest,
                                name: row.name,
                              })}
                            />
                          </td>
                        </>
                      )}
                    </tr>
                    {expanded && (
                      <tr id={id}>
                        <td
                          colSpan={6}
                          className="tw-bg-black/20 tw-p-3 sm:tw-p-4"
                        >
                          <Detail
                            row={row}
                            files={files[row.name]}
                            where={where[row.name]}
                            onAccept={() => accept(row)}
                            onCheck={() => void check(row.name)}
                            text={text}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
