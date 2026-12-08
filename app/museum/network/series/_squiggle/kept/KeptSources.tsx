"use client";

import { CheckCircleIcon, XCircleIcon } from "@heroicons/react/20/solid";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  FOCUS_RING,
  QUIET_BUTTON,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { SizedFrame, type FrameWait } from "../SizedFrame";
import { MUSEUM_TOKEN } from "@/lib/museum/squiggle/tokenSet";
import {
  artBlocksGeneratorUrl,
  squiggleViewerFile,
  squiggleViewerUrl,
} from "@/lib/museum/squiggle/viewer";
import {
  CHECK_TIMEOUT_MS,
  compareDigests,
  digestPrefix,
  type Comparison,
  type Digest,
  type ReadOptions,
} from "./chain";
import {
  checkGeneratorPage,
  checkViewerFiles,
  overallComparison,
  type ReadPair,
} from "./checks";
import { KEPT_PAGE } from "./record";
import { addressWithArtBlocks } from "./switch";

const locale = DEFAULT_LOCALE;

type CheckState<R> =
  | { readonly phase: "idle" }
  | { readonly phase: "running" }
  | { readonly phase: "done"; readonly result: R }
  | { readonly phase: "timeout" }
  | { readonly phase: "failed" };

/**
 * A check that runs only when asked: one run at a time, stopped after
 * `CHECK_TIMEOUT_MS` (the "twenty seconds" in the timeout line) and when the
 * room unmounts.
 */
function useCheck<R>(run: (options: ReadOptions) => Promise<R>) {
  const [state, setState] = useState<CheckState<R>>({ phase: "idle" });
  const active = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    []
  );
  const start = useCallback(() => {
    if (active.current !== null) return;
    const controller = new AbortController();
    active.current = controller;
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CHECK_TIMEOUT_MS);
    setState({ phase: "running" });
    run({ signal: controller.signal })
      .then((result) => {
        if (active.current !== controller) return;
        setState(timedOut ? { phase: "timeout" } : { phase: "done", result });
      })
      .catch(() => {
        if (active.current !== controller) return;
        setState(timedOut ? { phase: "timeout" } : { phase: "failed" });
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (active.current === controller) active.current = null;
      });
  }, [run]);
  return { state, start };
}

interface PairRow {
  readonly key: string;
  readonly caption: string;
  readonly pair: ReadPair;
}

function generatorRows(result: { readonly page: ReadPair }): PairRow[] {
  return [
    {
      key: "page",
      caption: t(locale, "museum.squiggle.kept.check.page"),
      pair: result.page,
    },
  ];
}

function viewerRows(result: {
  readonly script: ReadPair;
  readonly p5: ReadPair;
}): PairRow[] {
  return [
    {
      key: "script",
      caption: t(locale, "museum.squiggle.kept.check.script"),
      pair: result.script,
    },
    {
      key: "p5",
      caption: t(locale, "museum.squiggle.kept.check.p5"),
      pair: result.p5,
    },
  ];
}

function statusText(
  phase: CheckState<unknown>["phase"],
  outcome: Comparison | null
): string {
  switch (phase) {
    case "idle":
      return "";
    case "running":
      return t(locale, "museum.squiggle.kept.check.reading");
    case "timeout":
      return t(locale, "museum.squiggle.kept.check.timeout");
    case "failed":
      return t(locale, "museum.squiggle.kept.check.unread");
    case "done":
      if (outcome === "same")
        return t(locale, "museum.squiggle.kept.check.same");
      if (outcome === "different") {
        return t(locale, "museum.squiggle.kept.check.different");
      }
      return t(locale, "museum.squiggle.kept.check.unread");
  }
}

function DigestCells({ digest }: Readonly<{ digest: Digest | null }>) {
  if (digest === null) {
    return (
      <td colSpan={2} className="tw-py-1.5 tw-text-iron-400">
        {t(locale, "museum.squiggle.kept.check.notRead")}
      </td>
    );
  }
  return (
    <>
      <td className="tw-py-1.5 tw-pr-3 tw-text-right tw-tabular-nums tw-text-iron-100">
        {formatInteger(locale, digest.bytes)}
      </td>
      <td className="tw-py-1.5 tw-font-mono tw-text-iron-100">
        {digestPrefix(digest.sha256)}
      </td>
    </>
  );
}

/** One file as read from Ethereum and from IPFS, and whether they match. */
function PairTable({ caption, pair }: Readonly<Omit<PairRow, "key">>) {
  const comparison = compareDigests(pair.ethereum, pair.ipfs);
  const rows = [
    {
      label: t(locale, "museum.squiggle.kept.check.ethereum"),
      digest: pair.ethereum,
    },
    { label: t(locale, "museum.squiggle.kept.check.ipfs"), digest: pair.ipfs },
  ];
  return (
    <div className="tw-min-w-0">
      <table className="tw-w-full tw-border-collapse tw-text-left tw-text-xs tw-leading-5">
        <caption className="tw-mb-1 tw-text-left tw-text-sm tw-font-medium tw-text-iron-100">
          {caption}
        </caption>
        <thead>
          <tr className="tw-text-iron-500">
            <th scope="col" className="tw-py-1 tw-pr-3 tw-font-normal">
              {t(locale, "museum.squiggle.kept.check.source")}
            </th>
            <th
              scope="col"
              className="tw-py-1 tw-pr-3 tw-text-right tw-font-normal"
            >
              {t(locale, "museum.squiggle.kept.check.bytes")}
            </th>
            <th scope="col" className="tw-py-1 tw-font-normal">
              {t(locale, "museum.squiggle.kept.check.sha256")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.label}
              className="tw-border-0 tw-border-t tw-border-solid tw-border-iron-800"
            >
              <th
                scope="row"
                className="tw-py-1.5 tw-pr-3 tw-font-normal tw-text-iron-300"
              >
                {row.label}
              </th>
              <DigestCells digest={row.digest} />
            </tr>
          ))}
        </tbody>
      </table>
      {comparison === "unread" ? null : (
        <p className="tw-m-0 tw-mt-2 tw-flex tw-items-center tw-gap-1.5 tw-text-sm tw-text-iron-100">
          {comparison === "same" ? (
            <CheckCircleIcon
              aria-hidden="true"
              className="tw-size-4 tw-shrink-0 tw-text-success"
            />
          ) : (
            <XCircleIcon
              aria-hidden="true"
              className="tw-size-4 tw-shrink-0 tw-text-error"
            />
          )}
          {comparison === "same"
            ? t(locale, "museum.squiggle.kept.check.pairSame")
            : t(locale, "museum.squiggle.kept.check.pairDifferent")}
        </p>
      )}
    </div>
  );
}

/**
 * A button that reads from Ethereum and IPFS in this browser and shows, for
 * each file, its length and SHA-256 from both and whether they match.
 */
function Check<R>({
  label,
  run,
  rowsOf,
}: Readonly<{
  label: string;
  run: (options: ReadOptions) => Promise<R>;
  rowsOf: (result: R) => PairRow[];
}>) {
  const { state, start } = useCheck(run);
  const running = state.phase === "running";
  const rows = state.phase === "done" ? rowsOf(state.result) : [];
  const outcome =
    state.phase === "done"
      ? overallComparison(rows.map((row) => row.pair))
      : null;
  const retry =
    state.phase === "timeout" ||
    state.phase === "failed" ||
    outcome === "unread";
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-4 lg:tw-row-start-5">
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2">
        <button
          type="button"
          onClick={running ? undefined : start}
          aria-disabled={running ? true : undefined}
          className={`${QUIET_BUTTON} aria-disabled:tw-cursor-wait aria-disabled:tw-opacity-60`}
        >
          {retry ? t(locale, "museum.squiggle.kept.check.retry") : label}
        </button>
        <p
          role="status"
          className="tw-m-0 tw-min-w-0 tw-text-sm tw-leading-6 tw-text-iron-300"
        >
          {statusText(state.phase, outcome)}
        </p>
      </div>
      {rows.map((row) => (
        <PairTable key={row.key} caption={row.caption} pair={row.pair} />
      ))}
    </div>
  );
}

/** What a frame's cover says, and the link it offers once the wait runs long. */
interface FrameWaitText {
  readonly loading: string;
  readonly slow: string;
  readonly open: string;
}

/**
 * The quiet line over a frame that has not loaded yet, then, after the
 * twenty seconds the checks also wait, a line saying so and the frame's
 * page in a new tab.
 */
function FrameCover({
  wait,
  href,
  text,
}: Readonly<{ wait: FrameWait; href: string; text: FrameWaitText }>) {
  return (
    <div
      aria-live="polite"
      className="tw-flex tw-h-full tw-w-full tw-flex-col tw-items-center tw-justify-center tw-gap-1 tw-bg-white tw-p-4 tw-text-center tw-text-sm tw-leading-6 tw-text-iron-600"
    >
      {wait === "loading" ? (
        <p className="tw-m-0">{text.loading}</p>
      ) : (
        <>
          <p className="tw-m-0 tw-text-iron-700">{text.slow}</p>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={`tw-inline-flex tw-min-h-11 tw-items-center tw-font-medium tw-text-primary-600 tw-underline tw-decoration-primary-600/40 tw-underline-offset-4 hover:tw-text-primary-500 ${FOCUS_RING}`}
          >
            {text.open}
            <span className="tw-sr-only">
              {` ${t(locale, "museum.squiggle.live.newTab")}`}
            </span>
          </a>
        </>
      )}
    </div>
  );
}

/**
 * A 3:2 white frame running a page with scripts only, no access to this one.
 * It loads with the room, not when scrolled to: the three frames are what
 * the room shows. Until a frame fires load, a line says where #6529 is
 * coming from.
 */
function RunningFrame({
  src,
  title,
  text,
}: Readonly<{ src: string; title: string; text: FrameWaitText }>) {
  return (
    <div className="tw-relative tw-aspect-[3/2] tw-w-full tw-overflow-hidden tw-bg-white">
      <SizedFrame
        src={src}
        title={title}
        timeoutMs={CHECK_TIMEOUT_MS}
        cover={(wait) => <FrameCover wait={wait} href={src} text={text} />}
      />
    </div>
  );
}

function SwitchedOff() {
  return (
    <div className="tw-flex tw-aspect-[3/2] tw-w-full tw-flex-col tw-items-center tw-justify-center tw-gap-2 tw-border tw-border-dashed tw-border-iron-700 tw-bg-iron-950 tw-p-6 tw-text-center">
      <p className="tw-m-0 tw-text-base tw-font-medium tw-leading-7 tw-text-iron-100">
        {t(locale, "museum.squiggle.kept.switchedOff")}
      </p>
      <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-400">
        {t(locale, "museum.squiggle.kept.switchedOffDetail")}
      </p>
    </div>
  );
}

function OpenLink({ href, label }: Readonly<{ href: string; label: string }>) {
  return (
    <p className="tw-m-0 tw-text-sm">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`${TEXT_LINK} tw-inline-flex tw-min-h-11 tw-items-center`}
      >
        {label}
        <span className="tw-sr-only">
          {` ${t(locale, "museum.squiggle.live.newTab")}`}
        </span>
      </a>
    </p>
  );
}

const COLUMN = {
  1: "lg:tw-col-start-1",
  2: "lg:tw-col-start-2",
  3: "lg:tw-col-start-3",
} as const;

/**
 * One source in its column. On a wide screen the three columns share rows
 * (a subgrid), so the frames line up whatever the length of the line above
 * them: label, frame, link, the controls line (row 4, across all three) and
 * the check.
 */
function SourceColumn({
  id,
  column,
  label,
  source,
  children,
}: Readonly<{
  id: string;
  column: keyof typeof COLUMN;
  label: string;
  source: string;
  children: ReactNode;
}>) {
  return (
    <section
      aria-labelledby={id}
      className={`tw-flex tw-min-w-0 tw-flex-col tw-gap-3 lg:tw-row-span-5 lg:tw-row-start-1 lg:tw-grid lg:tw-grid-rows-subgrid lg:tw-gap-y-3 ${COLUMN[column]}`}
    >
      <header className="tw-min-w-0">
        <h2
          id={id}
          className="tw-m-0 tw-text-lg tw-font-semibold tw-tracking-tight tw-text-iron-50"
        >
          {label}
        </h2>
        <p className="tw-m-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-400">
          {source}
        </p>
      </header>
      {children}
    </section>
  );
}

/**
 * The switch above the frames; pressed, Art Blocks' frame leaves the page.
 * Its label says what pressing does, then, pressed, the state it set.
 */
function ArtBlocksSwitch({
  off,
  onToggle,
}: Readonly<{ off: boolean; onToggle: () => void }>) {
  return (
    <button
      type="button"
      aria-pressed={off}
      onClick={onToggle}
      className={`tw-inline-flex tw-min-h-11 tw-items-center tw-gap-3 tw-self-start tw-rounded-full tw-border tw-border-solid tw-py-2 tw-pl-2.5 tw-pr-4 tw-text-sm tw-font-medium tw-transition-colors tw-duration-150 motion-reduce:tw-transition-none ${
        off
          ? "tw-border-iron-200 tw-bg-iron-100 tw-text-black"
          : "tw-border-iron-700 tw-bg-black tw-text-iron-100 hover:tw-border-iron-400"
      } ${FOCUS_RING}`}
    >
      <span
        aria-hidden="true"
        className={`tw-relative tw-inline-block tw-h-5 tw-w-9 tw-shrink-0 tw-rounded-full tw-transition-colors tw-duration-150 motion-reduce:tw-transition-none ${
          off ? "tw-bg-black" : "tw-bg-iron-700"
        }`}
      >
        <span
          className={`tw-absolute tw-left-0.5 tw-top-0.5 tw-size-4 tw-rounded-full tw-bg-white tw-transition-transform tw-duration-150 motion-reduce:tw-transition-none ${
            off ? "tw-translate-x-4" : "tw-translate-x-0"
          }`}
        />
      </span>
      {off
        ? t(locale, "museum.squiggle.kept.switchPressed")
        : t(locale, "museum.squiggle.kept.switch")}
    </button>
  );
}

/**
 * #6529 from three places side by side: Art Blocks' server, the page Art
 * Blocks' on-chain generator returns (from the Museum's copy on IPFS), and
 * the Museum's viewer on IPFS. Switched off, Art Blocks' frame is unmounted,
 * so the browser asks artblocks.io for nothing; the state lives in the
 * address as `?artblocks=off`.
 */
export function KeptSources({
  hash,
  initialArtBlocksOff,
}: Readonly<{
  /** #6529's hash, from the token set. */
  hash: string;
  initialArtBlocksOff: boolean;
}>) {
  const [off, setOff] = useState(initialArtBlocksOff);
  const toggle = () => {
    const next = !off;
    setOff(next);
    try {
      window.history.replaceState(
        null,
        "",
        addressWithArtBlocks(window.location.href, next)
      );
    } catch {
      // The address keeps its old state; the page has switched all the same.
    }
  };
  const copy = squiggleViewerFile(KEPT_PAGE.file);
  const viewer = squiggleViewerUrl(MUSEUM_TOKEN, hash);
  const artBlocks = artBlocksGeneratorUrl(MUSEUM_TOKEN);

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-8">
      <ArtBlocksSwitch off={off} onToggle={toggle} />
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-12 lg:tw-grid lg:tw-grid-cols-3 lg:tw-gap-x-6 lg:tw-gap-y-3">
        <SourceColumn
          id="kept-server"
          column={1}
          label={t(locale, "museum.squiggle.kept.server.label")}
          source={t(locale, "museum.squiggle.kept.server.source")}
        >
          {off ? (
            <SwitchedOff />
          ) : (
            <>
              <RunningFrame
                src={artBlocks}
                title={t(locale, "museum.squiggle.kept.server.frameTitle")}
                text={{
                  loading: t(
                    locale,
                    "museum.squiggle.kept.frame.loadingArtBlocks"
                  ),
                  slow: t(locale, "museum.squiggle.kept.frame.slowArtBlocks"),
                  open: t(locale, "museum.squiggle.kept.server.open"),
                }}
              />
              <OpenLink
                href={artBlocks}
                label={t(locale, "museum.squiggle.kept.server.open")}
              />
            </>
          )}
        </SourceColumn>
        <SourceColumn
          id="kept-ethereum"
          column={2}
          label={t(locale, "museum.squiggle.kept.ethereum.label")}
          source={t(locale, "museum.squiggle.kept.ethereum.source")}
        >
          <RunningFrame
            src={copy}
            title={t(locale, "museum.squiggle.kept.ethereum.frameTitle")}
            text={{
              loading: t(locale, "museum.squiggle.kept.frame.loadingIpfs"),
              slow: t(locale, "museum.squiggle.kept.frame.slowIpfs"),
              open: t(locale, "museum.squiggle.kept.ethereum.open"),
            }}
          />
          <OpenLink
            href={copy}
            label={t(locale, "museum.squiggle.kept.ethereum.open")}
          />
          <Check
            label={t(locale, "museum.squiggle.kept.ethereum.check")}
            run={checkGeneratorPage}
            rowsOf={generatorRows}
          />
        </SourceColumn>
        <SourceColumn
          id="kept-ipfs"
          column={3}
          label={t(locale, "museum.squiggle.kept.ipfs.label")}
          source={t(locale, "museum.squiggle.kept.ipfs.source")}
        >
          <RunningFrame
            src={viewer}
            title={t(locale, "museum.squiggle.kept.ipfs.frameTitle")}
            text={{
              loading: t(locale, "museum.squiggle.kept.frame.loadingIpfs"),
              slow: t(locale, "museum.squiggle.kept.frame.slowIpfs"),
              open: t(locale, "museum.squiggle.kept.ipfs.open"),
            }}
          />
          <OpenLink
            href={viewer}
            label={t(locale, "museum.squiggle.kept.ipfs.open")}
          />
          <Check
            label={t(locale, "museum.squiggle.kept.ipfs.check")}
            run={checkViewerFiles}
            rowsOf={viewerRows}
          />
        </SourceColumn>
        <div className="tw-flex tw-max-w-3xl tw-flex-col tw-gap-2 tw-text-sm tw-leading-6 tw-text-iron-300 lg:tw-col-span-3 lg:tw-col-start-1 lg:tw-row-start-4">
          <p className="tw-m-0">
            {t(locale, "museum.squiggle.kept.instructions")}
            {/* Keys help only where there is a keyboard to hand: a fine pointer (mouse or trackpad). */}
            <span className="tw-hidden [@media(pointer:fine)]:tw-inline">
              {` ${t(locale, "museum.squiggle.kept.keys")}`}
            </span>
          </p>
          <p className="tw-m-0">{t(locale, "museum.squiggle.kept.sizeNote")}</p>
        </div>
      </div>
    </div>
  );
}
