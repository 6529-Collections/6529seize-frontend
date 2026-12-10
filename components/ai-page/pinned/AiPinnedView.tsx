"use client";

import {
  ChevronDownIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/20/solid";
import {
  Fragment,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { formatNumber } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import type { AiPinnedFile } from "@/lib/ai-page/pinned";
import { useOptionalCookieConsent } from "@/components/cookies/CookieConsentContext";
import AiPinnedCid, { type AiPinnedCopyText } from "./AiPinnedCid";
import { Badge, Badges, Fact, LINK } from "./AiPinnedParts";
import {
  AcceptLicense,
  fill,
  GeoBlocked,
  placeFor,
  type AiPinnedAcceptText,
  type AiPinnedGeoText,
  type Place,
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
  /** Where the license doesn't apply: "EU", "GB", "KR", "US". */
  readonly excluded: readonly string[];
  /** The same, in words, or null. */
  readonly territories: string | null;
  readonly size: string;
  readonly filesCid: string;
  readonly manifestCid: string;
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

export type AiPinnedText = {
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
  readonly accept: AiPinnedAcceptText;
  readonly geo: AiPinnedGeoText;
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
type FilesState = "loading" | "failed" | Files;

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

function formatBytes(bytes: number, sizes: AiPinnedText["sizes"]): string {
  if (bytes >= 1_000_000_000) {
    return fill(sizes.gb, {
      size: formatNumber(DEFAULT_LOCALE, bytes / 1_000_000_000, ONE_DECIMAL),
    });
  }
  if (bytes >= 1_000_000) {
    return fill(sizes.mb, {
      size: formatNumber(DEFAULT_LOCALE, bytes / 1_000_000, ONE_DECIMAL),
    });
  }
  return fill(sizes.kb, {
    size: formatNumber(DEFAULT_LOCALE, Math.max(1, Math.round(bytes / 1000))),
  });
}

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
      <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-400">
        {text.detail.loading}
      </p>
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
          {files.map(([path, role, bytes, cid]) => (
            <tr
              key={path}
              className="tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.04]"
            >
              <td className="tw-max-w-[16rem] tw-break-all tw-px-2.5 tw-py-1 tw-font-mono tw-text-iron-200">
                {path}
              </td>
              <td className="tw-whitespace-nowrap tw-px-2.5 tw-py-1 tw-text-iron-400 max-sm:tw-hidden">
                {role}
              </td>
              <td className="tw-whitespace-nowrap tw-px-2.5 tw-py-1 tw-text-right tw-tabular-nums tw-text-iron-300">
                {formatBytes(bytes, text.sizes)}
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

function Detail({
  row,
  files,
  place,
  locked,
  onAccept,
  text,
}: {
  readonly row: AiPinnedRow;
  readonly files: FilesState | undefined;
  readonly place: Place;
  /** A conditional license not accepted yet: no CIDs, no files. */
  readonly locked: boolean;
  readonly onAccept: () => void;
  readonly text: AiPinnedText;
}) {
  const copyLabel = (what: string) =>
    fill(text.copyLabel, { what, name: row.name });
  const hidden = place !== "allowed" || locked;
  let gate: ReactNode = null;
  if (place !== "allowed") {
    gate = <GeoBlocked row={row} place={place} text={text.geo} />;
  } else if (locked) {
    gate = <AcceptLicense row={row} onAccept={onAccept} text={text.accept} />;
  }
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
        {!hidden && (
          <>
            <Fact label={text.table.folder}>
              <AiPinnedCid
                cid={row.filesCid}
                text={text.copy}
                label={copyLabel(text.copyWhat.folder)}
              />
            </Fact>
            <Fact label={text.table.manifest}>
              <AiPinnedCid
                cid={row.manifestCid}
                text={text.copy}
                label={copyLabel(text.copyWhat.manifest)}
              />
            </Fact>
          </>
        )}
        {row.source && (
          <Fact label={text.detail.source}>
            {row.sourceUrl ? (
              <a
                href={row.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                {row.source}
              </a>
            ) : (
              row.source
            )}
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
      {hidden ? (
        gate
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

/**
 * The registry's entries in one table, with a search over names,
 * publishers and CIDs and filters for what 6529 AI serves, the license
 * and the engine. A row opens to its details and its files, which load
 * when it first opens.
 */
export default function AiPinnedView({
  rows,
  engines,
  text,
}: {
  readonly rows: readonly AiPinnedRow[];
  readonly engines: readonly string[];
  readonly text: AiPinnedText;
}) {
  const [query, setQuery] = useState("");
  const [serve, setServe] = useState<Serve>("any");
  const [license, setLicense] = useState<License>("any");
  const [engine, setEngine] = useState("any");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [files, setFiles] = useState<Readonly<Record<string, FilesState>>>({});
  // Conditional licenses accepted on this visit: their CIDs and files show.
  const [accepted, setAccepted] = useState<ReadonlySet<string>>(new Set());
  // The site's country check. Without it, a territory-limited model stays
  // hidden: "unknown" never counts as allowed.
  const consent = useOptionalCookieConsent();
  const country = consent?.country ?? "";
  const pending = consent?.isCountryPending ?? false;

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((row) => {
      if (serve === "yes" && row.notServed) return false;
      if (serve === "no" && !row.notServed) return false;
      if (license === "conditional" && !row.conditional) return false;
      if (license === "permissive" && row.conditional) return false;
      if (engine !== "any" && !row.engines.includes(engine)) return false;
      if (words.length === 0) return true;
      const cids = row.conditional ? "" : `${row.filesCid} ${row.manifestCid}`;
      const haystack =
        `${row.name} ${row.model} ${row.publisher ?? ""} ${row.does} ${row.license} ${cids}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [rows, query, serve, license, engine]);

  const load = useCallback(async (name: string) => {
    setFiles((now) => ({ ...now, [name]: "loading" }));
    try {
      const response = await fetch(
        `/ai/models/pinned/files/${encodeURIComponent(name)}`
      );
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      const body = (await response.json()) as { files: Files };
      setFiles((now) => ({ ...now, [name]: body.files }));
    } catch {
      setFiles((now) => ({ ...now, [name]: "failed" }));
    }
  }, []);

  const place = (row: AiPinnedRow) => placeFor(row.excluded, country, pending);
  const locked = (row: AiPinnedRow) =>
    row.conditional && !accepted.has(row.name);
  const hidden = (row: AiPinnedRow) => place(row) !== "allowed" || locked(row);

  const loadOnce = (name: string) => {
    const state = files[name];
    if (state === undefined || state === "failed") {
      void load(name);
    }
  };

  const toggle = (row: AiPinnedRow) => {
    const next = new Set(open);
    if (next.has(row.name)) {
      next.delete(row.name);
    } else {
      next.add(row.name);
      if (!hidden(row)) {
        loadOnce(row.name);
      }
    }
    setOpen(next);
  };

  const accept = (row: AiPinnedRow) => {
    setAccepted((now) => new Set(now).add(row.name));
    if (place(row) === "allowed") {
      loadOnce(row.name);
    }
  };

  const openRow = (row: AiPinnedRow) => {
    if (!open.has(row.name)) {
      toggle(row);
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
              shown: formatNumber(DEFAULT_LOCALE, shown.length),
              total: formatNumber(DEFAULT_LOCALE, rows.length),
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
                        <span className="tw-block tw-truncate tw-pl-[1.375rem] tw-text-xs tw-text-iron-500">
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
                      {hidden(row) ? (
                        <td colSpan={2} className={`${cell} max-xl:tw-hidden`}>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              openRow(row);
                            }}
                            className="tw-inline-flex tw-min-h-8 tw-items-center tw-rounded-md tw-border-0 tw-bg-transparent tw-px-1 tw-text-xs tw-font-medium tw-text-amber-200 tw-underline tw-decoration-amber-200/40 tw-underline-offset-2 hover:tw-text-amber-100 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-amber-300"
                          >
                            {place(row) === "allowed"
                              ? text.accept.short
                              : text.geo.short}
                          </button>
                        </td>
                      ) : (
                        <>
                          <td className={`${cell} max-xl:tw-hidden`}>
                            <AiPinnedCid
                              cid={row.filesCid}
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
                              cid={row.manifestCid}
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
                            place={place(row)}
                            locked={locked(row)}
                            onAccept={() => accept(row)}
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
