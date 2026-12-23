"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/museum-catalogue";
import {
  ArrowsPointingOutIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import {
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch as ReactDispatch,
  type FocusEvent,
  type PointerEvent,
} from "react";
import { flushSync } from "react-dom";
import { ArtworkZoomDialog } from "@/components/museum/catalogue/ArtworkZoomDialog";
import { QUIET_BUTTON } from "@/components/museum/catalogue/styles";
import { useVerifiedImage } from "@/components/museum/catalogue/verifiedImage";
import { formatInteger, formatList } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { INDEX_LINK, LinkList, NAME_LINK, type HeroSlide } from "./homeFormat";
import { HERO_FRAME_RATIO } from "./homeModel";
import {
  initialShow,
  mountedSlides,
  showReducer,
  type ShowAction,
  type ShowState,
} from "./heroShow";

/** How long each work stays before the next one fades in. */
const DWELL_MS = 8000;
/**
 * The frame's height leaves room in the first screen for the page heading
 * and intro above it and the controls and a caption line below it.
 */
const FRAME_HEIGHT = "max(16rem, calc(100svh - 30rem))";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const ICON_BUTTON = `${QUIET_BUTTON} tw-w-11 tw-min-w-0 !tw-px-0`;

type Dispatch = ReactDispatch<ShowAction>;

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

function subscribeNever(): () => void {
  return () => undefined;
}

/**
 * True in a browser under automation. The show then starts stopped, as
 * under reduced motion, so its timer does not change the work during
 * browser checks; Play still starts it.
 */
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

/** True for focus a visitor moved with the keyboard, not by a click or tap. */
function keyboardFocus(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/**
 * One slide's image: fetched by CID and checked against its SHA-256 as the
 * Museum's other images are, then reported to the show. It fades in when it
 * becomes the shown slide and out when the next one takes its place.
 */
function SlideLayer({
  slide,
  index,
  visible,
  dispatch,
}: Readonly<{
  slide: HeroSlide;
  index: number;
  visible: boolean;
  dispatch: Dispatch;
}>) {
  const layer = useRef<HTMLDivElement>(null);
  const { state } = useVerifiedImage(slide.image.derivatives, layer, {
    eager: true,
    release: true,
  });

  useEffect(() => {
    if (state.kind === "verified") {
      dispatch({
        type: "loaded",
        index,
        image: { url: state.url, width: state.width },
      });
      return () => dispatch({ type: "unloaded", index });
    }
    if (state.kind === "unavailable" || state.kind === "mismatch") {
      dispatch({ type: "failed", index, failure: state.kind });
    }
    return undefined;
  }, [state, index, dispatch]);

  const shown = visible && state.kind === "verified";
  return (
    <div
      ref={layer}
      aria-hidden={shown ? undefined : true}
      className={`tw-absolute tw-inset-0 tw-transition-opacity tw-duration-1000 tw-ease-in-out motion-reduce:tw-transition-none ${shown ? "tw-opacity-100" : "tw-opacity-0"}`}
    >
      {state.kind === "verified" ? (
        // A verified blob URL: next/image cannot load object URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={state.url}
          alt={shown ? slide.image.altText : ""}
          decoding="async"
          className="tw-h-full tw-w-full tw-object-contain"
        />
      ) : null}
    </div>
  );
}

/**
 * In the frame while the shown slide's image is not in: a quiet panel of
 * the image's proportions, and, once the show has stopped looking, why it
 * is not shown, with Try again.
 */
function FramePlaceholder({
  slide,
  state,
  dispatch,
}: Readonly<{ slide: HeroSlide; state: ShowState; dispatch: Dispatch }>) {
  const locale = useBrowserLocale();

  const ratio = slide.image.aspectRatio ?? HERO_FRAME_RATIO;
  const failure =
    state.target === state.shown ? state.failed.get(state.shown) : undefined;
  return (
    <div className="tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center">
      <div
        role="img"
        aria-label={slide.image.altText}
        className="tw-max-h-full tw-max-w-full tw-bg-iron-950"
        style={{
          aspectRatio: ratio,
          ...(ratio >= HERO_FRAME_RATIO
            ? { width: "100%" }
            : { height: "100%" }),
        }}
      />
      {failure === undefined ? null : (
        <div className="tw-absolute tw-inset-0 tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-4 tw-p-6 tw-text-center tw-text-sm tw-leading-6 tw-text-iron-300">
          <p className="tw-m-0 tw-max-w-xs tw-break-words">
            {t(
              locale,
              failure === "unavailable"
                ? "museum.catalogue.work.viewer.unavailable"
                : "museum.catalogue.work.viewer.mismatch"
            )}
          </p>
          {failure === "unavailable" ? (
            <button
              type="button"
              onClick={() => dispatch({ type: "retry" })}
              className={QUIET_BUTTON}
            >
              {t(locale, "museum.catalogue.work.viewer.retry")}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** "Artist, Title, date", the credit line and the copyright line. */
function CaptionLines({
  slide,
  linked,
}: Readonly<{ slide: HeroSlide; linked: boolean }>) {
  const locale = useBrowserLocale();
  const title = <i>{slide.title}</i>;
  return (
    <>
      <span className="tw-block tw-text-base tw-leading-7 tw-text-iron-100">
        {slide.artistNames === "" ? null : (
          <>
            {linked ? (
              <LinkList
                language={locale}
                links={slide.artists}
                className={NAME_LINK}
              />
            ) : (
              formatList(
                locale,
                slide.artists.map((artist) => artist.label)
              )
            )}
            {", "}
          </>
        )}
        {linked ? (
          <Link href={slide.href} className={NAME_LINK}>
            {title}
          </Link>
        ) : (
          title
        )}
        {slide.date === null ? null : <>, {slide.date}</>}
      </span>
      {slide.creditLine === null ? null : (
        <span className="tw-mt-1 tw-block tw-text-xs tw-leading-5 tw-text-iron-500">
          {slide.creditLine}
        </span>
      )}
      {slide.copyright === null ? null : (
        <span className="tw-block tw-text-xs tw-leading-5 tw-text-iron-500">
          {slide.copyright}
        </span>
      )}
    </>
  );
}

/** The link to every work, beside the caption or, on phones, in the controls row. */
function AllWorksLink({ className }: Readonly<{ className: string }>) {
  const locale = useBrowserLocale();

  return (
    <Link
      href={museumRoutes.collection}
      className={`${INDEX_LINK} ${className}`}
    >
      {t(locale, "museum.catalogue.home.allWorks")}
      <span aria-hidden="true">→</span>
    </Link>
  );
}

/**
 * The home page's slideshow of works in the Collection, in the order the
 * server drew for this visit. A work stays for about eight seconds, then
 * the next fades in once its image has passed the check; only the next
 * image is fetched ahead. The show pauses while the pointer is over it,
 * stops when keyboard focus enters it or Pause is pressed, and does not
 * play by itself when the visitor's system asks for reduced motion or the
 * browser is automated. The
 * frame keeps one size, and the caption keeps the height of the longest,
 * so nothing below moves as the works change.
 */
export function HeroSlideshow({
  slides,
}: Readonly<{ slides: readonly HeroSlide[] }>) {
  const locale = useBrowserLocale();

  const [state, dispatch] = useReducer(showReducer, slides.length, initialShow);
  const [choice, setChoice] = useState<"auto" | "playing" | "paused">("auto");
  const [hovered, setHovered] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const zoomTrigger = useRef<HTMLButtonElement>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false
  );
  const automated = useSyncExternalStore(
    subscribeNever,
    automatedBrowser,
    () => false
  );
  const pageShown = useSyncExternalStore(
    subscribeVisibility,
    pageVisible,
    () => true
  );
  const several = slides.length > 1;
  const playing =
    several &&
    (choice === "playing" ||
      (choice === "auto" && !reducedMotion && !automated));
  const running = playing && !hovered && !zoomOpen && pageShown;
  const shownImage = state.loaded.get(state.shown);
  const resting = state.target === state.shown && shownImage !== undefined;

  useEffect(() => {
    if (!running || !resting) return undefined;
    const timer = window.setTimeout(
      () => dispatch({ type: "step", direction: 1 }),
      DWELL_MS
    );
    return () => window.clearTimeout(timer);
  }, [running, resting, state.shown]);

  const slide = slides[state.shown];
  if (slide === undefined) return null;

  const onPointer = (event: PointerEvent<HTMLElement>, over: boolean) => {
    // A touch has no hover; a tap must not leave the show paused.
    if (event.pointerType !== "touch") setHovered(over);
  };
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const from = event.relatedTarget;
    if (from instanceof Node && event.currentTarget.contains(from)) return;
    if (keyboardFocus(event.target)) setChoice("paused");
  };

  return (
    <section
      aria-roledescription={t(locale, "museum.catalogue.home.hero.carousel")}
      aria-label={t(locale, "museum.catalogue.home.hero.label")}
      className="tw-mt-6 sm:tw-mt-10"
      onPointerEnter={(event) => onPointer(event, true)}
      onPointerLeave={(event) => onPointer(event, false)}
      onFocus={onFocus}
    >
      <div
        className="tw-mx-auto tw-w-full"
        style={{
          maxWidth: `calc(${FRAME_HEIGHT} * ${HERO_FRAME_RATIO})`,
        }}
      >
        <div
          role="group"
          aria-roledescription={t(
            locale,
            "museum.catalogue.home.hero.slideRole"
          )}
          aria-label={t(locale, "museum.catalogue.home.hero.slide", {
            position: formatInteger(locale, state.shown + 1),
            count: formatInteger(locale, slides.length),
          })}
        >
          <figure className="tw-m-0">
            <div
              className="tw-relative tw-w-full tw-overflow-hidden"
              style={{ aspectRatio: HERO_FRAME_RATIO }}
            >
              {shownImage === undefined ? (
                <FramePlaceholder
                  slide={slide}
                  state={state}
                  dispatch={dispatch}
                />
              ) : null}
              {mountedSlides(state).map((index) => {
                const layerSlide = slides[index];
                return layerSlide === undefined ? null : (
                  <SlideLayer
                    key={`${layerSlide.id}-${state.attempt}`}
                    slide={layerSlide}
                    index={index}
                    visible={index === state.shown}
                    dispatch={dispatch}
                  />
                );
              })}
            </div>
            <div className="tw-mt-3 tw-flex tw-min-h-11 tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
              {shownImage === undefined ? (
                <span />
              ) : (
                <button
                  ref={zoomTrigger}
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setZoomOpen(true)}
                  className={QUIET_BUTTON}
                >
                  <ArrowsPointingOutIcon
                    aria-hidden="true"
                    className="tw-size-4"
                  />
                  <span className="tw-sr-only sm:tw-not-sr-only">
                    {t(locale, "museum.catalogue.shell.viewer.open")}
                  </span>
                </button>
              )}
              {/* Below sm, All works sits in the controls row, so a short
                  caption leaves no gap above it. */}
              <AllWorksLink className="tw-mr-auto sm:tw-hidden" />
              {several ? (
                <div className="tw-ml-auto tw-flex tw-max-w-full tw-items-center tw-gap-2">
                  <button
                    type="button"
                    onClick={() => dispatch({ type: "step", direction: -1 })}
                    aria-label={t(
                      locale,
                      "museum.catalogue.home.hero.previous"
                    )}
                    className={ICON_BUTTON}
                  >
                    <ChevronLeftIcon aria-hidden="true" className="tw-size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setChoice(playing ? "paused" : "playing")}
                    aria-label={t(
                      locale,
                      playing
                        ? "museum.catalogue.home.hero.pause"
                        : "museum.catalogue.home.hero.play"
                    )}
                    className={ICON_BUTTON}
                  >
                    {playing ? (
                      <PauseIcon aria-hidden="true" className="tw-size-5" />
                    ) : (
                      <PlayIcon aria-hidden="true" className="tw-size-5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: "step", direction: 1 })}
                    aria-label={t(locale, "museum.catalogue.home.hero.next")}
                    className={ICON_BUTTON}
                  >
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="tw-size-5"
                    />
                  </button>
                </div>
              ) : null}
            </div>
            <figcaption className="tw-mt-4 tw-grid tw-grid-cols-1 tw-gap-x-8 tw-gap-y-2 sm:tw-grid-cols-[minmax(0,1fr)_auto] sm:tw-items-baseline">
              {/* Every caption sits in one cell, the hidden ones holding
                  its height at the longest, so nothing below moves. */}
              <span className="tw-grid tw-min-w-0">
                <span
                  aria-live={running ? "off" : "polite"}
                  className="tw-col-start-1 tw-row-start-1 tw-min-w-0"
                >
                  <CaptionLines slide={slide} linked />
                </span>
                {slides.map((other) => (
                  <span
                    key={other.id}
                    aria-hidden="true"
                    className="tw-invisible tw-col-start-1 tw-row-start-1 tw-min-w-0"
                  >
                    <CaptionLines slide={other} linked={false} />
                  </span>
                ))}
              </span>
              <AllWorksLink className="tw-hidden sm:tw-inline-flex" />
            </figcaption>
          </figure>
        </div>
      </div>
      {zoomOpen && shownImage !== undefined ? (
        <ArtworkZoomDialog
          image={slide.image}
          caption={
            slide.artistNames === ""
              ? slide.caption
              : formatList(
                  locale,
                  slide.artists.map((artist) => artist.label)
                ) + slide.caption.slice(slide.artistNames.length)
          }
          copyright={slide.copyright}
          previewUrl={shownImage.url}
          previewWidth={shownImage.width}
          onClose={() => {
            // The modal makes the page inert until React removes it.
            flushSync(() => setZoomOpen(false));
            zoomTrigger.current?.focus();
          }}
        />
      ) : null}
    </section>
  );
}
