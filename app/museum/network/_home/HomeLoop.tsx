"use client";
import { acquisitionLabel } from "@/components/museum/catalogue/PathLine";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/museum-catalogue";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
} from "@heroicons/react/24/outline";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type TouchEvent,
} from "react";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import type { AcquisitionPath } from "@/lib/museum/catalogue/types";
import type { SignersReport } from "@/lib/museum/safeSigners";
import styles from "@/styles/MuseumHomeTour.module.css";
import type { LoopStory } from "./loopModel";
import { ProofBody } from "./loop/LoopProof";
import {
  Caption,
  FADE_IN,
  FOCUS,
  ICON_BUTTON,
  LINE_BUTTON,
  LoopMap,
  STATIONS,
} from "./loop/loopParts";
import {
  ChosenVisual,
  DoorsSwitch,
  DoorsVisual,
  FundsVisual,
  HeldVisual,
  JoinVisual,
  KeptVisual,
  OpeningVisual,
  TokenVisual,
  type SignersState,
} from "./loop/LoopStations";
import { headlineOf, lineOf, stationName, WAY_KEYS } from "./loop/loopText";

/** How long autoplay stays on a station. */
const DWELL_MS = 8000;
/** How long the opening waits before Surprise me runs on its own. */
const OPENING_MS = 4000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const VISITED_KEY = "museum.home.loop.played";
const SIGNERS_TIMEOUT_MS = 20_000;
/** A failed read of the signers is tried again this many times, after 10 s, then 20 s. */
const SIGNERS_RETRIES = 2;
const SIGNERS_RETRY_MS = 10_000;

function draw(count: number, random: () => number = Math.random): number {
  return Math.min(Math.floor(random() * count), Math.max(count - 1, 0));
}

/* ------------------------------------------------------------------ */
/* Motion, automation and visibility                                   */
/* ------------------------------------------------------------------ */

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia(REDUCED_MOTION).matches
  );
}

/** True in a browser under automation: nothing then moves on by itself. */
function automatedBrowser(): boolean {
  return navigator.webdriver;
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function pageVisible(): boolean {
  return document.visibilityState !== "hidden";
}

/** True when the tour may play by itself: a first visit, motion allowed, no automation. */
function autoplayAllowed(): boolean {
  return !prefersReducedMotion() && !automatedBrowser() && firstVisit();
}

/** A first visit: no earlier visit on this device has seen the loop play. */
function firstVisit(): boolean {
  try {
    return window.localStorage.getItem(VISITED_KEY) === null;
  } catch {
    return false;
  }
}

function rememberVisit(): void {
  try {
    window.localStorage.setItem(VISITED_KEY, "1");
  } catch {
    // Storage may be blocked; the loop then plays again on a later visit.
  }
}

/**
 * True while at least half of `element` is on screen. `onFirstView` runs
 * once, the first time it is.
 */
function useInView(
  element: { readonly current: HTMLElement | null },
  onFirstView: () => void
) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = element.current;
    if (node === null || typeof IntersectionObserver === "undefined") {
      return undefined;
    }
    let seen = false;
    const observer = new IntersectionObserver(
      (entries) => {
        const visibleNow = entries.some((entry) => entry.isIntersecting);
        setInView(visibleNow);
        if (visibleNow && !seen) {
          seen = true;
          onFirstView();
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [element, onFirstView]);
  return inView;
}

/* ------------------------------------------------------------------ */
/* The loop                                                            */
/* ------------------------------------------------------------------ */

/**
 * The tour's grid. On wide screens the stage keeps one height at every
 * station, so nothing below it moves, and sets the height of the first five
 * rows; an open proof takes a sixth row below them, so the headline stays
 * where it was.
 */
const TOUR_GRID =
  "tw-grid tw-grid-cols-1 lg:tw-grid-cols-[minmax(0,1.5fr)_minmax(21rem,1fr)] lg:tw-grid-rows-[auto_auto_auto_minmax(0,1fr)_auto_auto]";

/** "7 stations" at the opening, "Station 3 of 7" after it. */
function counterText(station: number, locale: MessageLocale): string {
  const total = formatInteger(locale, STATIONS);
  return station === 0
    ? t(locale, "museum.catalogue.home.loop.counterStart", { total })
    : t(locale, "museum.catalogue.home.loop.counter", {
        station: formatInteger(locale, station),
        total,
      });
}

function playLabelText(playing: boolean, locale: MessageLocale): string {
  return t(
    locale,
    playing
      ? "museum.catalogue.home.loop.pause"
      : "museum.catalogue.home.loop.play"
  );
}

/** True for focus a visitor moved with the keyboard, not by a click or tap. */
function keyboardFocused(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/** The visual of the station the tour is on. */
function StationVisual({
  station,
  story,
  signers,
  switchedOff,
  aboutHref,
  waveHref,
  nextWay,
  onFollow,
}: Readonly<{
  station: number;
  story: LoopStory;
  signers: SignersState;
  switchedOff: boolean;
  aboutHref: string;
  waveHref: string;
  nextWay: AcquisitionPath | null;
  onFollow: (way: AcquisitionPath) => void;
}>) {
  switch (station) {
    case 0:
      return <OpeningVisual story={story} />;
    case 1:
      return <TokenVisual story={story} />;
    case 2:
      return <ChosenVisual story={story} />;
    case 3:
      return <FundsVisual story={story} />;
    case 4:
      return <HeldVisual story={story} signers={signers} />;
    case 5:
      return <KeptVisual story={story} />;
    case 6:
      return <DoorsVisual story={story} off={switchedOff} />;
    default:
      return (
        <JoinVisual
          story={story}
          aboutHref={aboutHref}
          waveHref={waveHref}
          nextWay={nextWay}
          onFollow={onFollow}
        />
      );
  }
}

interface HomeLoopProps {
  readonly stories: readonly LoopStory[];
  readonly ways: readonly AcquisitionPath[];
  /** The story the visit opens on. */
  readonly openingId: string;
  /** The Safe that holds the works, from the records. */
  readonly safe: string | null;
  /** The registry the records are read from. */
  readonly registry: string | null;
  readonly aboutHref: string;
  readonly waveHref: string;
  readonly signersHref: string;
}

/**
 * One real work followed around the museum of the network: its token, the
 * vote that chose it, who paid, the Safe that holds it, its record, and the
 * doors that open it. A chooser at the top switches the way in at any
 * station, each way showing a real work that came that way. On a first
 * visit the loop plays by itself once it is in view, unless the visitor's
 * system asks for reduced motion or the browser is automated; any touch,
 * click or key stops it, and Pause stops it too.
 */
export function HomeLoop({
  stories,
  ways,
  openingId,
  safe,
  registry,
  aboutHref,
  waveHref,
  signersHref,
}: HomeLoopProps) {
  const locale = useBrowserLocale();

  const id = useId();
  const headlineId = `${id}-headline`;
  const proofId = `${id}-proof`;
  const root = useRef<HTMLElement>(null);
  const [storyId, setStoryId] = useState(openingId);
  const [station, setStation] = useState(0);
  const [proofOpen, setProofOpen] = useState(false);
  const [switchedOff, setSwitchedOff] = useState(false);
  const [chosenWay, setChosenWay] = useState<AcquisitionPath | null>(null);
  const [seenWays, setSeenWays] = useState<readonly AcquisitionPath[]>([]);
  const [announcement, setAnnouncement] = useState("");
  /** "pending" waits for the opening; "playing" moves on; "stopped" never again. */
  const [autoplay, setAutoplay] = useState<"pending" | "playing" | "stopped">(
    "pending"
  );
  const [signers, setSigners] = useState<SignersState>({ kind: "idle" });
  const touchStart = useRef<number | null>(null);

  const visible = useSyncExternalStore(
    subscribeVisibility,
    pageVisible,
    () => false
  );
  const story =
    stories.find((item) => item.id === storyId) ?? stories[0] ?? null;

  // The tour may start by itself only on a first visit, with motion allowed
  // and no automation; the server and hydration assume it may not.
  const autoAllowed = useSyncExternalStore(
    subscribeReducedMotion,
    autoplayAllowed,
    () => false
  );

  /** Reads the Safe's signers; `attempt` counts the reads since the first failed. */
  const readSigners = useCallback(
    (attempt: number) => {
      setSigners({ kind: "reading" });
      fetch(signersHref, { signal: AbortSignal.timeout(SIGNERS_TIMEOUT_MS) })
        .then(async (response) => {
          const body = (await response.json()) as {
            status?: string;
            report?: SignersReport;
          };
          setSigners(
            response.ok && body.status === "ready" && body.report !== undefined
              ? { kind: "read", report: body.report }
              : { kind: "failed", attempt }
          );
        })
        .catch(() => setSigners({ kind: "failed", attempt }));
    },
    [signersHref]
  );
  const loadSigners = useCallback(() => readSigners(0), [readSigners]);

  // A read that fails is tried again a little later, while the Held
  // station shows the Safe that holds the work.
  useEffect(() => {
    if (signers.kind !== "failed" || signers.attempt >= SIGNERS_RETRIES) {
      return undefined;
    }
    const next = signers.attempt + 1;
    const timer = window.setTimeout(
      () => readSigners(next),
      SIGNERS_RETRY_MS * next
    );
    return () => window.clearTimeout(timer);
  }, [signers, readSigners]);

  // The Safe's signers are read when the tour first comes into view, so
  // they are there by the Held station.
  const inView = useInView(root, loadSigners);
  // Timers run only while the tour is in view and the page is shown; Play
  // starts them under reduced motion too.
  const running = inView && visible;

  /**
   * Without a view report (an old browser), the signers are read on the way
   * to the Held station; a failed read is tried again on arriving there.
   */
  const approach = useCallback(
    (target: number) => {
      const due =
        (target >= 3 && signers.kind === "idle") ||
        (target === 4 && signers.kind === "failed");
      if (due) loadSigners();
    },
    [loadSigners, signers.kind]
  );

  const moving =
    running &&
    (autoplay === "playing" || (autoplay === "pending" && autoAllowed));

  useEffect(() => {
    if (!moving) return undefined;
    const delay = autoplay === "pending" ? OPENING_MS : DWELL_MS;
    const timer = window.setTimeout(() => {
      if (autoplay === "pending") {
        rememberVisit();
        setAutoplay("playing");
        setStation(1);
        if (story !== null) setSeenWays([story.way]);
        return;
      }
      if (station >= STATIONS) {
        setAutoplay("stopped");
        return;
      }
      setStation(station + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [moving, autoplay, station, story]);

  const stop = useCallback(() => {
    if (autoplay !== "stopped") {
      rememberVisit();
      setAutoplay("stopped");
    }
  }, [autoplay]);

  if (story === null) return null;

  const announce = (next: number, nextStory: LoopStory) =>
    setAnnouncement(
      next === 0
        ? headlineOf(0, nextStory, locale)
        : t(locale, "museum.catalogue.home.loop.announce", {
            station: formatInteger(locale, next),
            total: formatInteger(locale, STATIONS),
            name: stationName(next, locale),
            headline: headlineOf(next, nextStory, locale),
          })
    );

  const goTo = (next: number) => {
    const target = Math.max(0, Math.min(STATIONS, next));
    stop();
    approach(target);
    setStation(target);
    setProofOpen(false);
    announce(target, story);
  };

  /** A work that came `way`, drawn at random, other than the one shown. */
  const pickStory = (way: AcquisitionPath): LoopStory | null => {
    const onWay = stories.filter((item) => item.way === way);
    const others = onWay.filter((item) => item.id !== story.id);
    const pool = others.length > 0 ? others : onWay;
    return pool[draw(pool.length)] ?? null;
  };

  const chooseWay = (way: AcquisitionPath, surprise = false) => {
    const next = pickStory(way);
    if (next === null) return;
    stop();
    setStoryId(next.id);
    setChosenWay(surprise ? null : way);
    setSeenWays((seen) => (seen.includes(way) ? seen : [...seen, way]));
    setSwitchedOff(false);
    const target = station === 0 || station === STATIONS ? 1 : station;
    approach(target);
    setStation(target);
    announce(target, next);
  };

  const surprise = () => {
    const others = ways.filter((way) => way !== story.way);
    const pool = others.length > 0 ? others : ways;
    const way = pool[draw(pool.length)];
    if (way !== undefined) chooseWay(way, true);
  };

  const nextWay =
    ways.find((way) => !seenWays.includes(way) && way !== story.way) ??
    ways.find((way) => way !== story.way) ??
    null;

  /** Pause and Play decide autoplay themselves; any other touch or key stops it. */
  const onPlayControl = (target: EventTarget) =>
    target instanceof Element && target.closest("[data-loop-play]") !== null;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(station + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(station - 1);
    } else if (!onPlayControl(target)) {
      stop();
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!onPlayControl(event.target)) stop();
  };

  /** Keyboard focus entering the tour stops it, as a touch does. */
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    if (!onPlayControl(event.target) && keyboardFocused(event.target)) stop();
  };

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStart.current = event.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    const end = event.changedTouches[0]?.clientX;
    if (start === null || end === undefined) return;
    const distance = end - start;
    if (Math.abs(distance) < 48) return;
    goTo(station + (distance < 0 ? 1 : -1));
  };

  // The button acts on what it shows: Pause while the tour moves, else
  // Play. While the opening still waits on a repeat visit or under reduced
  // motion, the first press plays the tour. For a tour not yet in view, the
  // press arms play, and the tour moves once half of it is in view.
  const togglePlay = () => {
    if (moving) {
      stop();
      return;
    }
    rememberVisit();
    setAutoplay("playing");
    if (station >= STATIONS) setStation(0);
  };

  const playing = moving;
  const playLabel = playLabelText(playing, locale);
  const headline = headlineOf(station, story, locale);
  const line = lineOf(station, story, locale);
  const counter = counterText(station, locale);

  const visual = (
    <StationVisual
      station={station}
      story={story}
      signers={signers}
      switchedOff={switchedOff}
      aboutHref={aboutHref}
      waveHref={waveHref}
      nextWay={nextWay}
      onFollow={(way) => chooseWay(way)}
    />
  );

  const wayButton = (
    way: AcquisitionPath | "surprise",
    label: string,
    pressed: boolean,
    onClick: () => void
  ) => (
    <button
      key={way}
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`tw-inline-flex tw-min-h-11 tw-max-w-full tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-px-4 tw-text-sm tw-font-medium tw-transition-colors tw-duration-200 [overflow-wrap:anywhere] motion-reduce:tw-transition-none ${FOCUS} ${
        pressed
          ? "tw-border-iron-50 tw-bg-iron-50 tw-text-black"
          : "tw-border-iron-700 tw-bg-transparent tw-text-iron-200 hover:tw-border-iron-400 hover:tw-text-white"
      }`}
    >
      {label}
    </button>
  );

  const nextLabel = t(
    locale,
    station >= STATIONS
      ? "museum.catalogue.home.loop.restart"
      : "museum.catalogue.home.loop.next"
  );

  // Play, named in words: in the header on wide screens, beside Proof on
  // phones.
  const playButton = (where: string) => (
    <button
      type="button"
      data-loop-play=""
      onClick={togglePlay}
      className={`tw-min-h-11 tw-max-w-full tw-cursor-pointer tw-items-center tw-gap-2 tw-border-0 tw-bg-transparent tw-px-1 tw-text-sm tw-font-medium tw-text-iron-200 hover:tw-text-white ${FOCUS} ${where}`}
    >
      {playing ? (
        <PauseIcon aria-hidden="true" className="tw-size-5" />
      ) : (
        <PlayIcon aria-hidden="true" className="tw-size-5" />
      )}
      {playLabel}
    </button>
  );

  // Previous and Next: beside the counter on phones, where they never move,
  // and beside Proof on wide screens.
  const navButtons = (
    <>
      <button
        type="button"
        onClick={() => goTo(station - 1)}
        disabled={station === 0}
        aria-label={t(locale, "museum.catalogue.home.loop.previous")}
        title={t(locale, "museum.catalogue.home.loop.previous")}
        className={`${ICON_BUTTON} tw-border-iron-700 tw-bg-transparent tw-text-iron-100 hover:tw-border-iron-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-40`}
      >
        <ChevronLeftIcon aria-hidden="true" className="tw-size-4" />
      </button>
      <button
        type="button"
        onClick={() => goTo(station >= STATIONS ? 0 : station + 1)}
        aria-label={nextLabel}
        title={nextLabel}
        className={`${ICON_BUTTON} tw-border-iron-50 tw-bg-iron-50 tw-text-black hover:tw-bg-white`}
      >
        <ChevronRightIcon aria-hidden="true" className="tw-size-4" />
      </button>
    </>
  );

  return (
    <section
      ref={root}
      aria-label={t(locale, "museum.catalogue.home.loop.s0.headline")}
      onPointerDown={onPointerDown}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8 tw-@container/tour"
    >
      <div className={TOUR_GRID}>
        {/* Header: where the loop is, and Pause. */}
        <div className="tw-order-1 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-4 @[17rem]/tour:tw-flex-nowrap lg:tw-order-none lg:tw-col-start-2 lg:tw-row-start-1 lg:tw-pl-10">
          <p className="tw-m-0 tw-min-w-0 tw-text-sm tw-tabular-nums tw-text-iron-300 [overflow-wrap:anywhere]">
            <span>{counter}</span>
            {station === 0 ? null : (
              <span className="tw-text-iron-200 lg:tw-hidden">
                {" · "}
                {stationName(station, locale)}
              </span>
            )}
          </p>
          <div className="tw-flex tw-items-center tw-gap-2">
            <span className="tw-flex tw-items-center tw-gap-2 lg:tw-hidden">
              {navButtons}
            </span>
            {playButton("tw-hidden lg:tw-inline-flex")}
          </div>
        </div>

        {/* The chooser. */}
        <div className="tw-order-4 tw-mt-6 lg:tw-order-none lg:tw-col-start-2 lg:tw-row-start-2 lg:tw-mt-4 lg:tw-pl-10">
          <p
            id={`${id}-ways`}
            className="tw-m-0 tw-mb-2 tw-text-sm tw-text-iron-400"
          >
            {t(locale, "museum.catalogue.home.loop.waysLabel")}
          </p>
          <div
            role="group"
            aria-labelledby={`${id}-ways`}
            className="tw-flex tw-flex-wrap tw-gap-2"
          >
            {ways.map((way) =>
              wayButton(
                way,
                acquisitionLabel(locale, WAY_KEYS[way]),
                chosenWay === way,
                () => chooseWay(way)
              )
            )}
            {ways.length > 1
              ? wayButton(
                  "surprise",
                  t(locale, "museum.catalogue.home.loop.way.surprise"),
                  false,
                  surprise
                )
              : null}
          </div>
        </div>

        {/* The stage: the station's visual. */}
        <div
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="tw-relative tw-order-2 tw-mt-4 tw-flex tw-min-w-0 tw-flex-col tw-gap-3 lg:tw-order-none lg:tw-col-start-1 lg:tw-row-span-5 lg:tw-row-start-1 lg:tw-mt-0 lg:tw-h-[46rem] lg:tw-pb-4 lg:tw-pr-10"
        >
          <div
            key={`${station}-${story.id}`}
            className={`tw-min-h-0 lg:tw-flex-1 ${FADE_IN}`}
          >
            {visual}
          </div>
          <Caption story={story} />
          {playing ? (
            <span
              aria-hidden="true"
              className="tw-absolute tw-bottom-0 tw-left-0 tw-h-px tw-w-full tw-bg-iron-800 lg:tw-right-10 lg:tw-w-auto"
            >
              <span
                key={`${station}-${autoplay}`}
                className={`${styles["progress"] ?? ""} tw-block tw-h-px tw-origin-left tw-bg-primary-300`}
                style={{
                  animationDuration: `${autoplay === "pending" ? OPENING_MS : DWELL_MS}ms`,
                }}
              />
            </span>
          ) : null}
        </div>

        {/* The map of the loop, on wide screens. */}
        <nav
          aria-label={t(locale, "museum.catalogue.home.loop.mapLabel")}
          className="tw-hidden lg:tw-col-start-2 lg:tw-row-start-3 lg:tw-mt-6 lg:tw-flex lg:tw-items-center lg:tw-gap-6 lg:tw-border-x-0 lg:tw-border-y-0 lg:tw-border-l lg:tw-border-solid lg:tw-border-iron-800 lg:tw-pl-10"
        >
          {/* The ring shows its station on hover. */}
          <span title={counter} className="tw-flex tw-shrink-0">
            <LoopMap station={station} size={96} />
          </span>
          <ol className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0">
            {Array.from({ length: STATIONS }, (_, index) => {
              const number = index + 1;
              const current = number === station;
              return (
                <li key={number}>
                  <button
                    type="button"
                    aria-current={current ? "step" : undefined}
                    onClick={() => goTo(number)}
                    className={`tw-flex tw-min-h-6 tw-cursor-pointer tw-items-baseline tw-gap-2 tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-text-sm tw-leading-6 ${FOCUS} ${
                      current
                        ? "tw-text-primary-200 tw-font-medium"
                        : "tw-text-iron-300 hover:tw-text-iron-100"
                    }`}
                  >
                    <span className="tw-w-3 tw-tabular-nums">
                      {formatInteger(locale, number)}
                    </span>
                    {stationName(number, locale)}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* The station's headline and line. */}
        <div className="tw-order-3 tw-mt-6 tw-min-w-0 lg:tw-order-none lg:tw-col-start-2 lg:tw-row-start-4 lg:tw-mt-0 lg:tw-flex lg:tw-min-h-0 lg:tw-flex-col lg:tw-justify-end lg:tw-border-x-0 lg:tw-border-y-0 lg:tw-border-l lg:tw-border-solid lg:tw-border-iron-800 lg:tw-pl-10">
          <h2
            id={headlineId}
            className="tw-m-0 tw-text-[1.75rem] tw-font-semibold tw-leading-[1.12] tw-tracking-[-0.01em] tw-text-iron-50 sm:tw-text-4xl lg:tw-text-[2.25rem]"
          >
            {headline}
          </h2>
          <p className="tw-m-0 tw-mt-3 tw-max-w-xl tw-text-base tw-leading-7 tw-text-iron-300 sm:tw-text-lg sm:tw-leading-8">
            {line}
          </p>
          {station === 6 ? (
            <div className="tw-mt-4">
              <DoorsSwitch
                off={switchedOff}
                onToggle={() => setSwitchedOff((value) => !value)}
              />
            </div>
          ) : null}
        </div>

        {/* Proof, and the way round. */}
        <div className="tw-order-5 tw-mt-5 lg:tw-order-none lg:tw-col-start-2 lg:tw-row-start-5 lg:tw-mt-0 lg:tw-border-x-0 lg:tw-border-y-0 lg:tw-border-l lg:tw-border-solid lg:tw-border-iron-800 lg:tw-pl-10 lg:tw-pt-7">
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
            <button
              type="button"
              aria-expanded={proofOpen}
              aria-controls={proofId}
              onClick={() => setProofOpen((value) => !value)}
              className={LINE_BUTTON}
            >
              {t(locale, "museum.catalogue.home.loop.proof")}
              <ChevronDownIcon
                aria-hidden="true"
                className={`tw-size-4 tw-transition-transform tw-duration-200 motion-reduce:tw-transition-none ${proofOpen ? "tw-rotate-180" : ""}`}
              />
            </button>
            <span className="tw-flex-1" />
            {playButton("tw-inline-flex lg:tw-hidden")}
            <span className="tw-hidden tw-items-center tw-gap-2 lg:tw-flex">
              {navButtons}
            </span>
          </div>
        </div>

        {/* The proof, opened below the stage. */}
        <div className="tw-order-6 tw-min-w-0 lg:tw-order-none lg:tw-col-start-2 lg:tw-row-start-6 lg:tw-border-x-0 lg:tw-border-y-0 lg:tw-border-l lg:tw-border-solid lg:tw-border-iron-800 lg:tw-pl-10">
          <div
            id={proofId}
            hidden={!proofOpen}
            className="tw-mt-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-4"
          >
            {proofOpen ? (
              <ProofBody
                station={station}
                story={story}
                safe={safe}
                registry={registry}
              />
            ) : null}
          </div>
        </div>
      </div>
      <p aria-live="polite" className="tw-sr-only">
        {announcement}
      </p>
    </section>
  );
}
