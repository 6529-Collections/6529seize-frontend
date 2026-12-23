"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import {
  FOCUS_RING,
  QUIET_BUTTON,
  SCROLL_AREA,
} from "@/components/museum/catalogue/styles";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import {
  BACKGROUND_GREYS,
  squiggleParams,
  type SquiggleType,
} from "@/lib/museum/squiggle/script";
import {
  indexHash,
  isSquiggleIndex,
  type SquiggleIndex,
} from "@/lib/museum/squiggle/tokenSet";
import { AnotherToken, type StepToken } from "./AnotherToken";
import { ByteDetail, ByteGrid, typeHref, typeLinkText } from "./ByteGrid";
import { ChangesPanel } from "./ChangesPanel";
import { ExplorerCanvas, type LiveState } from "./ExplorerCanvas";
import { ScriptPanel, type ScriptState } from "./ScriptPanel";
import { readScriptLines } from "./scriptSource";
import {
  applyEdits,
  byteLines,
  byteRole,
  decimal,
  editedBytes,
  LAYER_IDS,
  positionCount,
  speedDown,
  speedUp,
  STEP_IDS,
  STEP_LAYERS,
  stepBytes,
  stepLines,
  tokenWithHash,
  whole,
  withEdit,
  type Edits,
  type LayerId,
  type Layers,
  type StepId,
} from "./stepModel";
import {
  changedText,
  drawingLabel,
  groundGrey,
  heightBytes,
  stepName,
  stepParagraphs,
} from "./stepText";

const LAST_STEP = STEP_IDS.length - 1;

/** The byte each type turns on, chosen when the Type step opens. */
const TYPE_BYTE: Readonly<Record<SquiggleType, number>> = {
  Normal: 24,
  Ribbed: 24,
  Bold: 23,
  Slinky: 31,
  Pipe: 22,
  Fuzzy: 22,
};

/** The byte a step chooses when it opens, if any. */
function stepByte(step: StepId, type: SquiggleType): number | null {
  switch (step) {
    case "parameters":
      return 26;
    case "points":
      return 27;
    case "colour":
      return 28;
    case "type":
      return TYPE_BYTE[type];
    case "hash":
    case "curve":
    case "discs":
    case "finished":
      return null;
  }
}

const STILL: LiveState = { moving: false, speed: 1, backgroundIndex: 0 };

async function fetchIndex(): Promise<SquiggleIndex | null> {
  try {
    const response = await fetch(squiggleRoutes.index);
    if (!response.ok) return null;
    const body: unknown = await response.json();
    return isSquiggleIndex(body) ? body : null;
  } catch {
    return null;
  }
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeToMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION).matches;
}

/** False on the server and while hydrating; then the visitor's setting. */
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToMotion,
    prefersReducedMotion,
    () => false
  );
}

/** The words a changed hash gets once the index says which token has it. */
function matchText(
  match: { readonly hash: string; readonly token: number | null } | null,
  drawnHash: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  if (match?.hash !== drawnHash) return null;
  if (match.token === null) {
    return t(locale, "museum.squiggle.steps.changed.none");
  }
  return t(locale, "museum.squiggle.steps.changed.match", {
    match: match.token,
  });
}

/** A layer switch: unavailable, on, or off. */
function layerClass(disabled: boolean, on: boolean): string {
  if (disabled)
    return "tw-cursor-not-allowed tw-border-iron-800 tw-text-iron-600";
  if (on) return "tw-cursor-pointer tw-border-iron-300 tw-text-iron-50";
  return "tw-cursor-pointer tw-border-iron-700 tw-text-iron-300 hover:tw-border-iron-400";
}

function chipClass(active: boolean): string {
  return `tw-inline-flex tw-min-h-11 tw-max-w-full tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-solid tw-px-3.5 tw-text-sm ${
    active
      ? "tw-border-iron-200 tw-bg-iron-100 tw-font-semibold tw-text-black"
      : "tw-border-iron-800 tw-bg-transparent tw-text-iron-200 hover:tw-border-iron-500 hover:tw-text-white"
  } ${FOCUS_RING}`;
}

const SECTION_HEADING =
  "tw-m-0 tw-mb-4 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";

const SMALL_LABEL =
  "tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500";

/*
 * The drawing stays in view while the bytes and changes beside it redraw it.
 * From lg up its whole column (drawing, layers, positions drawn) is sticky
 * beside the steps, bytes and changes, and scrolls on its own if it is taller
 * than the window. Below lg the column dissolves into the stack and only the
 * drawing is pinned, at most 40% of the window high; everything after it
 * keeps clear of it when focus scrolls it into view.
 */
const DRAWING_COLUMN = `tw-contents lg:tw-sticky lg:tw-top-24 lg:-tw-m-1 lg:tw-flex lg:tw-max-h-[calc(100svh-7rem)] lg:tw-min-w-0 lg:tw-flex-col lg:tw-gap-5 lg:tw-self-start lg:tw-overflow-y-auto lg:tw-p-1 ${SCROLL_AREA}`;
const DRAWING_PIN =
  "tw-sticky tw-top-[var(--desktop-top-inset,0px)] tw-z-10 tw-bg-black tw-py-2 lg:tw-static lg:tw-py-0";
const DRAWING_SIZE = "tw-mx-auto tw-max-w-[60svh] lg:tw-max-w-none";
const BESIDE_DRAWING =
  "tw-mt-5 tw-flex tw-min-w-0 tw-flex-col tw-gap-12 lg:tw-mt-0 max-lg:[&_*]:tw-scroll-mt-[calc(40svh+2rem)]";

/**
 * The script explorer: any Squiggle drawn from its hash one step at a time,
 * with parts of the drawing to switch on and off, the order the script
 * draws in, the bytes and what each decides, controls that change bytes,
 * the script's own live controls, and the script itself below them all.
 */
export function ScriptExplorer({
  museum,
  initial,
  pending,
}: Readonly<{
  museum: StepToken;
  initial: StepToken;
  /** A token the address asked for that the server could not find. */
  pending: number | null;
}>) {
  const locale = useBrowserLocale();

  const [token, setToken] = useState<StepToken>(initial);
  const [edits, setEdits] = useState<Edits>({});
  const [current, setCurrent] = useState(0);
  const [layers, setLayers] = useState<Layers>(STEP_LAYERS.hash);
  const [limit, setLimit] = useState<number | null>(null);
  const [selected, setSelected] = useState(0);
  const [live, setLive] = useState<LiveState>(STILL);
  const [script, setScript] = useState<ScriptState>({ status: "loading" });
  const [match, setMatch] = useState<{
    readonly hash: string;
    readonly token: number | null;
  } | null>(null);
  const reducedMotion = useReducedMotion();
  const index = useRef<SquiggleIndex | null>(null);
  const indexRequest = useRef<Promise<SquiggleIndex | null> | null>(null);
  const stepButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const backButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const baseId = useId();
  const keysId = `${baseId}-keys`;
  const scrubId = `${baseId}-scrub`;

  const original = useMemo(() => squiggleParams(token.hash), [token.hash]);
  const hash = useMemo(
    () => applyEdits(token.hash, edits),
    [token.hash, edits]
  );
  const params = useMemo(() => squiggleParams(hash), [hash]);
  const changed = editedBytes(edits).length > 0;
  const step = STEP_IDS[current]!;
  const total = positionCount(params);
  const drawn = limit === null ? total : Math.min(limit, total);
  const isLive = step === "finished";

  useEffect(() => {
    const controller = new AbortController();
    void readScriptLines(controller.signal).then((lines) => {
      if (controller.signal.aborted) return;
      setScript(
        lines === null ? { status: "unavailable" } : { status: "ready", lines }
      );
    });
    return () => controller.abort();
  }, []);

  const loadIndex = useCallback((): Promise<SquiggleIndex | null> => {
    if (index.current !== null) return Promise.resolve(index.current);
    indexRequest.current ??= fetchIndex().then((loaded) => {
      index.current = loaded;
      if (loaded === null) indexRequest.current = null;
      return loaded;
    });
    return indexRequest.current;
  }, []);

  const resolve = useCallback(
    async (id: number): Promise<StepToken | null> => {
      if (id === museum.id) return museum;
      const loaded = await loadIndex();
      return loaded === null ? null : { id, hash: indexHash(loaded, id) };
    },
    [loadIndex, museum]
  );

  // A changed hash: say whether any token has it, once the index is read.
  useEffect(() => {
    if (!changed) return;
    let active = true;
    void loadIndex().then((loaded) => {
      if (!active || loaded === null) return;
      setMatch({ hash, token: tokenWithHash(loaded.hashes, hash) });
    });
    return () => {
      active = false;
    };
  }, [changed, hash, loadIndex]);

  const showToken = useCallback(
    (next: StepToken) => {
      setToken(next);
      setEdits({});
      setLimit(null);
      setLive(STILL);
      const url = new URL(window.location.href);
      if (next.id === museum.id) url.searchParams.delete("token");
      else url.searchParams.set("token", String(next.id));
      window.history.replaceState(null, "", url.toString());
    },
    [museum.id]
  );

  const goTo = (target: number) => {
    const next = Math.min(LAST_STEP, Math.max(0, target));
    const nextStep = STEP_IDS[next]!;
    setCurrent(next);
    setLayers(STEP_LAYERS[nextStep]);
    setLimit(null);
    if (nextStep !== "finished")
      setLive((state) => ({ ...state, moving: false }));
    const byte = stepByte(nextStep, params.type);
    if (byte !== null) setSelected(byte);
  };

  const back = () => {
    goTo(current - 1);
    if (current - 1 <= 0) nextButton.current?.focus();
  };
  const next = () => {
    goTo(current + 1);
    if (current + 1 >= LAST_STEP) backButton.current?.focus();
  };

  const onListKey = (event: KeyboardEvent<HTMLOListElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const focused = stepButtons.current.findIndex(
      (button) => button === document.activeElement
    );
    if (focused === -1) return;
    event.preventDefault();
    const target = Math.min(
      LAST_STEP,
      Math.max(0, focused + (event.key === "ArrowRight" ? 1 : -1))
    );
    goTo(target);
    stepButtons.current[target]?.focus();
  };

  const changeBytes = (changes: Record<number, number>) => {
    const keys = Object.keys(changes).map(Number);
    setEdits((previous) =>
      keys.reduce(
        (result, key) => withEdit(result, original.bytes, key, changes[key]!),
        previous
      )
    );
    setLimit(null);
    if (keys.length === 1) setSelected(keys[0]!);
  };

  const toggleLayer = (layer: LayerId) =>
    setLayers((state) => ({ ...state, [layer]: !state[layer] }));

  const toggleMoving = () =>
    setLive((state) => ({ ...state, moving: !state.moving }));
  const changeSpeed = (up: boolean, wholeStep: boolean) =>
    setLive((state) => ({
      ...state,
      speed: up
        ? speedUp(state.speed, wholeStep)
        : speedDown(state.speed, wholeStep),
    }));
  const changeGround = () =>
    setLive((state) => ({
      ...state,
      backgroundIndex: (state.backgroundIndex + 1) % BACKGROUND_GREYS.length,
    }));

  const lit = useMemo(() => new Set(stepBytes(step, params)), [step, params]);
  const position = t(
    locale,
    changed
      ? "museum.squiggle.steps.positionChanged"
      : "museum.squiggle.steps.position",
    { id: token.id, number: current + 1, total: STEP_IDS.length }
  );
  const paragraphs = stepParagraphs(step, params, locale);

  // Screen readers hear a step's words when the step or the token changes,
  // not at every change of a byte: the words are kept from the render where
  // the step or the token became new.
  const [announced, setAnnounced] = useState({
    current,
    id: token.id,
    text: "",
  });
  if (announced.current !== current || announced.id !== token.id) {
    setAnnounced({
      current,
      id: token.id,
      text: [position, stepName(step, locale), ...paragraphs].join(" "),
    });
  }
  const announcement = announced.text;
  const matched = matchText(match, hash, locale);

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-12">
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-5 lg:tw-grid lg:tw-grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:tw-gap-x-12">
        <div className={DRAWING_COLUMN}>
          {changed ? (
            <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-primary-400/50 tw-px-4 tw-py-3">
              <p className="tw-m-0 tw-min-w-0 tw-text-sm tw-leading-6 tw-text-iron-100">
                {changedText(token.id, edits, locale)}
                {matched === null ? null : ` ${matched}`}
              </p>
              <button
                type="button"
                onClick={() => setEdits({})}
                className={QUIET_BUTTON}
              >
                {t(locale, "museum.squiggle.steps.changed.reset", {
                  id: token.id,
                })}
              </button>
            </div>
          ) : null}

          <div className={DRAWING_PIN}>
            <div className={DRAWING_SIZE}>
              <ExplorerCanvas
                params={params}
                layers={layers}
                limit={layers.discs ? limit : null}
                labels={!layers.discs}
                live={isLive}
                state={live}
                resetKey={`${token.id}`}
                label={drawingLabel(
                  {
                    id: token.id,
                    changed,
                    layers,
                    drawn,
                    total,
                  },
                  locale
                )}
                describedBy={keysId}
                reducedMotion={reducedMotion}
                onToggle={toggleMoving}
                onSpeedKey={changeSpeed}
                onGround={changeGround}
              />
            </div>
          </div>

          {isLive ? (
            <div
              role="group"
              aria-label={t(locale, "museum.squiggle.steps.live.group")}
              className="tw-flex tw-flex-col tw-gap-3"
            >
              <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
                <button
                  type="button"
                  onClick={toggleMoving}
                  className={QUIET_BUTTON}
                >
                  {t(
                    locale,
                    live.moving
                      ? "museum.squiggle.steps.live.stop"
                      : "museum.squiggle.steps.live.start"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => changeSpeed(false, false)}
                  className={QUIET_BUTTON}
                >
                  {t(locale, "museum.squiggle.steps.live.slower")}
                </button>
                <button
                  type="button"
                  onClick={() => changeSpeed(true, false)}
                  className={QUIET_BUTTON}
                >
                  {t(locale, "museum.squiggle.steps.live.faster")}
                </button>
                <span
                  aria-live="polite"
                  className="tw-px-1 tw-text-sm tw-tabular-nums tw-text-iron-300"
                >
                  {t(locale, "museum.squiggle.steps.live.speed", {
                    speed: decimal(live.speed, 1, locale),
                  })}
                </span>
                <button
                  type="button"
                  onClick={changeGround}
                  className={QUIET_BUTTON}
                >
                  {t(locale, "museum.squiggle.steps.live.ground")}
                </button>
                <span
                  aria-live="polite"
                  className="tw-px-1 tw-text-sm tw-tabular-nums tw-text-iron-300"
                >
                  {t(locale, "museum.squiggle.steps.live.groundValue", {
                    grey: groundGrey(live.backgroundIndex),
                  })}
                </span>
              </div>
              <p
                id={keysId}
                className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-400"
              >
                {t(locale, "museum.squiggle.steps.live.keys")}
              </p>
            </div>
          ) : null}

          <fieldset className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0">
            <legend className={`tw-mb-2 tw-p-0 ${SMALL_LABEL}`}>
              {t(locale, "museum.squiggle.steps.layers.label")}
            </legend>
            <div className="tw-flex tw-flex-wrap tw-gap-2">
              {LAYER_IDS.map((layer) => {
                const disabled = layer === "ribs" && params.type !== "Ribbed";
                return (
                  <label
                    key={layer}
                    className={`tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-solid tw-px-3.5 tw-text-sm has-[:focus-visible]:tw-ring-2 has-[:focus-visible]:tw-ring-primary-400 ${layerClass(
                      disabled,
                      layers[layer]
                    )}`}
                  >
                    <input
                      type="checkbox"
                      checked={layers[layer] && !disabled}
                      disabled={disabled}
                      onChange={() => toggleLayer(layer)}
                      className="tw-size-4 tw-accent-iron-100 focus-visible:tw-outline-none"
                    />
                    {t(locale, `museum.squiggle.steps.layer.${layer}`)}
                  </label>
                );
              })}
            </div>
          </fieldset>

          {layers.discs ? (
            <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
              <div className="tw-flex tw-items-baseline tw-justify-between tw-gap-3">
                <label htmlFor={scrubId} className={SMALL_LABEL}>
                  {t(locale, "museum.squiggle.steps.scrub.label")}
                </label>
                <output
                  htmlFor={scrubId}
                  className="tw-text-sm tw-tabular-nums tw-text-iron-200"
                >
                  {t(locale, "museum.squiggle.steps.scrub.value", {
                    drawn: whole(drawn, locale),
                    total: whole(total, locale),
                  })}
                </output>
              </div>
              <input
                id={scrubId}
                type="range"
                min={0}
                max={total}
                step={1}
                value={drawn}
                aria-valuetext={t(locale, "museum.squiggle.steps.scrub.value", {
                  drawn: whole(drawn, locale),
                  total: whole(total, locale),
                })}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setLimit(value >= total ? null : value);
                }}
                className={`tw-h-11 tw-w-full tw-cursor-pointer tw-accent-iron-200 ${FOCUS_RING}`}
              />
            </div>
          ) : null}
        </div>

        <div className={BESIDE_DRAWING}>
          <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-6">
            <div className="tw-flex tw-flex-wrap tw-gap-3">
              <button
                ref={backButton}
                type="button"
                onClick={back}
                disabled={current === 0}
                className={`${QUIET_BUTTON} tw-flex-1 sm:tw-min-w-[8rem] sm:tw-flex-none`}
              >
                <span aria-hidden="true">←</span>
                {t(locale, "museum.squiggle.steps.back")}
              </button>
              <button
                ref={nextButton}
                type="button"
                onClick={next}
                disabled={current === LAST_STEP}
                className={`${QUIET_BUTTON} tw-flex-1 sm:tw-ml-auto sm:tw-min-w-[8rem] sm:tw-flex-none`}
              >
                {t(locale, "museum.squiggle.steps.next")}
                <span aria-hidden="true">→</span>
              </button>
            </div>
            <ol
              aria-label={t(locale, "museum.squiggle.steps.listLabel")}
              onKeyDown={onListKey}
              className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-2 tw-p-0"
            >
              {STEP_IDS.map((id, at) => (
                <li key={id}>
                  <button
                    ref={(button) => {
                      stepButtons.current[at] = button;
                    }}
                    type="button"
                    aria-current={at === current ? "step" : undefined}
                    onClick={() => goTo(at)}
                    className={chipClass(at === current)}
                  >
                    <span
                      className={`tw-tabular-nums ${at === current ? "tw-text-iron-700" : "tw-text-iron-500"}`}
                    >
                      {at + 1}
                    </span>
                    {stepName(id, locale)}
                  </button>
                </li>
              ))}
            </ol>

            <div className="tw-min-w-0">
              <p className={`tw-m-0 tw-mb-2 ${SMALL_LABEL} tw-text-sm`}>
                {position}
              </p>
              <h2 className={SECTION_HEADING}>{stepName(step, locale)}</h2>
              <div className="tw-flex tw-flex-col tw-gap-3 tw-text-base tw-leading-7 tw-text-iron-200">
                {paragraphs.map((paragraph) => (
                  <p key={paragraph} className="tw-m-0">
                    {paragraph}
                  </p>
                ))}
              </div>
              <p aria-live="polite" aria-atomic="true" className="tw-sr-only">
                {announcement}
              </p>
            </div>

            {step === "hash" ? (
              <p className="tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
                <span className={SMALL_LABEL}>
                  {t(locale, "museum.squiggle.steps.hash.label")}
                </span>
                <span className="tw-break-all tw-font-mono tw-text-sm tw-leading-6 tw-text-iron-100">
                  {hash}
                </span>
              </p>
            ) : null}
            {step === "points" ? (
              <p className="tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
                <span className={SMALL_LABEL}>
                  {t(locale, "museum.squiggle.steps.points.heights", {
                    last: params.spans + 2,
                  })}
                </span>
                <span className="tw-font-mono tw-text-sm tw-leading-6 tw-text-iron-100">
                  {heightBytes(params)}
                </span>
              </p>
            ) : null}
            {step === "type" ? (
              <p className="tw-m-0 tw-text-sm">
                <Link
                  href={typeHref(params.type)}
                  className={`${QUIET_BUTTON} tw-no-underline`}
                >
                  {typeLinkText(params.type, locale)}
                  <span aria-hidden="true">→</span>
                </Link>
              </p>
            ) : null}
            {step === "finished" ? (
              <p className="tw-m-0">
                <Link
                  href={squiggleRoutes.token(token.id)}
                  className={`${QUIET_BUTTON} tw-no-underline`}
                >
                  {t(locale, "museum.squiggle.steps.finished.link", {
                    id: token.id,
                  })}
                  <span aria-hidden="true">→</span>
                </Link>
              </p>
            ) : null}
          </div>

          <section aria-labelledby={`${baseId}-bytes`} className="tw-min-w-0">
            <h2 id={`${baseId}-bytes`} className={SECTION_HEADING}>
              {t(locale, "museum.squiggle.steps.bytes.heading")}
            </h2>
            <ByteGrid
              params={params}
              original={original.bytes}
              selected={selected}
              lit={lit}
              onSelect={setSelected}
            />
            <ByteDetail
              key={selected}
              params={params}
              index={selected}
              original={original.bytes[selected]!}
              onChange={(at, value) => changeBytes({ [at]: value })}
            />
          </section>

          <section aria-labelledby={`${baseId}-changes`} className="tw-min-w-0">
            <h2 id={`${baseId}-changes`} className={SECTION_HEADING}>
              {t(locale, "museum.squiggle.steps.changes.heading")}
            </h2>
            <p className="tw-m-0 tw-mb-5 tw-text-sm tw-leading-6 tw-text-iron-400">
              {t(locale, "museum.squiggle.steps.changes.lead")}
            </p>
            <ChangesPanel params={params} onBytes={changeBytes} />
          </section>

          <AnotherToken
            current={token}
            museum={museum}
            pending={pending}
            resolve={resolve}
            onToken={showToken}
          />
        </div>
      </div>

      <div className="tw-min-w-0">
        <ScriptPanel
          script={script}
          stepLines={stepLines(step, params)}
          byteLines={byteLines(byteRole(params, selected))}
          byteNumber={selected}
        />
      </div>
    </div>
  );
}
