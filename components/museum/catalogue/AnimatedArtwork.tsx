"use client";
import type { ArtworkCaption } from "./workCaption";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import {
  ExclamationTriangleIcon,
  PlayIcon,
  StopIcon,
} from "@heroicons/react/20/solid";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import "@/i18n/namespaces/museum-catalogue";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import type {
  CatalogueAnimation,
  CatalogueImage,
  CataloguePlayback,
} from "@/lib/museum/catalogue/types";
import { ArtworkViewer } from "./ArtworkViewer";
import { QUIET_BUTTON } from "./styles";
import { useVerifiedImage, type VerifiedImageState } from "./verifiedImage";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
/** A warning's first sentence is set in bold when it is a short heading, such as "Flashing imagery." */
const WARNING_HEAD = /^([^.]{1,40}\.)\s+(.+)$/su;

function subscribeToMotion(onChange: () => void): () => void {
  if (typeof globalThis.matchMedia !== "function") return () => undefined;
  const query = globalThis.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function prefersReducedMotion(): boolean {
  return (
    typeof globalThis.matchMedia === "function" &&
    globalThis.matchMedia(REDUCED_MOTION).matches
  );
}

/**
 * The server cannot know the visitor's setting, so it renders the warning
 * and Play, and CSS hides them under reduced motion until the page reads
 * the setting and removes them.
 */
function serverPrefersReducedMotion(): boolean {
  return false;
}

/** No file is fetched until the visitor asks for the animation. */
const NO_FILES: CataloguePlayback["file"][] = [];

/**
 * Where the player stands: the still; the animation asked for and being
 * checked; playing; or asked for and not shown, because no gateway served
 * it or its bytes did not match the record.
 */
type Phase = "still" | "loading" | "playing" | "unavailable" | "mismatch";

function phaseOf(requested: boolean, state: VerifiedImageState): Phase {
  if (!requested) return "still";
  if (state.kind === "pending") return "loading";
  if (state.kind === "verified") return "playing";
  return state.kind;
}

/** Focuses a control as it appears, once the visitor has used one. */
function useFocusOnAppear(acted: {
  readonly current: boolean;
}): (element: HTMLButtonElement | null) => void {
  return useCallback(
    (element: HTMLButtonElement | null) => {
      if (element !== null && acted.current) element.focus();
    },
    [acted]
  );
}

/**
 * The verified animation in the hero frame, centred on the page's black:
 * no larger than its size limit on each side or the frame's width, never
 * larger than its own pixels, and letterboxed, never cropped. It is a
 * background image, so the browser offers no "open image" or drag that
 * would show it larger.
 */
function AnimationStage({
  url,
  playback,
}: Readonly<{ url: string; playback: CataloguePlayback }>) {
  const { file, maxCssPx } = playback;
  const width = Math.min(maxCssPx, file.width);
  const height = Math.min(maxCssPx, file.height);
  return (
    <div className="tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center tw-bg-black">
      <div
        role="img"
        aria-label={playback.altText}
        data-animation-stage=""
        className="tw-max-w-full tw-bg-contain tw-bg-center tw-bg-no-repeat"
        style={{
          width: `min(${width}px, 100%)`,
          maxHeight: `min(${height}px, 100%)`,
          aspectRatio: `${file.width} / ${file.height}`,
          backgroundImage: `url("${url}")`,
        }}
      />
    </div>
  );
}

/** The record's warning, its short opening sentence in bold. */
function WarningText({ text }: Readonly<{ text: string }>) {
  const parts = WARNING_HEAD.exec(text);
  if (parts === null) return <>{text}</>;
  return (
    <>
      <strong className="tw-font-semibold tw-text-iron-50">{parts[1]}</strong>{" "}
      {parts[2]}
    </>
  );
}

/** The animation's largest side as shown, in CSS pixels. */
function shownSize(playback: CataloguePlayback): number {
  const { file, maxCssPx } = playback;
  return Math.min(maxCssPx, Math.max(file.width, file.height));
}

/**
 * The line under the frame: the still's label, or while the animation
 * plays, its size. Both share one grid cell, so the slot keeps the taller
 * one's height and the controls below never move on Play or Stop. When the
 * records offer the animation, a second line, shown by CSS alone under
 * reduced motion, says why it is not offered there; the playing label then
 * takes no room.
 */
function StillLabels({
  frameCount,
  playback,
  playing,
}: Readonly<{
  frameCount: number;
  playback: CataloguePlayback | null;
  playing: boolean;
}>) {
  const locale = useBrowserLocale();

  const cell = "tw-col-start-1 tw-row-start-1";
  return (
    <>
      <p className="tw-m-0 tw-mt-1 tw-grid tw-text-sm tw-leading-6 tw-text-iron-400">
        <span
          aria-hidden={playing ? true : undefined}
          className={playing ? `${cell} tw-invisible` : cell}
        >
          {t(locale, "museum.catalogue.work.animation.still", {
            count: formatInteger(locale, frameCount),
          })}
        </span>
        {playback === null ? null : (
          <span
            aria-hidden={playing ? undefined : true}
            // Under reduced motion nothing plays, so it holds no height.
            className={
              playing ? cell : `${cell} tw-invisible motion-reduce:tw-hidden`
            }
          >
            {t(locale, "museum.catalogue.work.animation.playing", {
              size: formatInteger(locale, shownSize(playback)),
            })}
          </span>
        )}
      </p>
      {playback === null ? null : (
        <p className="tw-m-0 tw-hidden tw-text-sm tw-leading-6 tw-text-iron-400 motion-reduce:tw-block">
          {t(locale, "museum.catalogue.work.animation.reducedMotion")}
        </p>
      )}
    </>
  );
}

function statusText(
  phase: Phase,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  switch (phase) {
    case "loading":
      return t(locale, "museum.catalogue.work.animation.loading");
    case "unavailable":
      return t(locale, "museum.catalogue.work.animation.unavailable");
    case "mismatch":
      return t(locale, "museum.catalogue.work.animation.mismatch");
    case "still":
    case "playing":
      return "";
  }
}

/**
 * A work shown as the still of a flashing animation. The still comes first,
 * labelled as the animation's first frame, with Full screen and zoom as on
 * every work. When the records allow the animation, its warning sits beside
 * Play before it is used. Play fetches the token's file and shows it only
 * after its size and SHA-256 match the record, in the frame at no more than
 * its size limit; Full screen is hidden while it plays. Stop, or Escape,
 * returns to the still. Under reduced motion there is the still alone.
 */
export function AnimatedArtwork({
  image,
  caption,
  copyright,
  animation,
}: Readonly<{
  image: CatalogueImage;
  /** "Artist, Title, date", for the full-screen view's name. */
  caption: ArtworkCaption;
  copyright: string | null;
  animation: CatalogueAnimation;
}>) {
  const locale = useBrowserLocale();

  const { playback } = animation;
  const reduced = useSyncExternalStore(
    subscribeToMotion,
    prefersReducedMotion,
    serverPrefersReducedMotion
  );
  const offered = playback !== null && !reduced;
  const [requested, setRequested] = useState(false);
  const probe = useRef<HTMLSpanElement>(null);
  const files = useMemo(
    () => (offered && requested ? [playback.file] : NO_FILES),
    [offered, requested, playback]
  );
  const { state, retry } = useVerifiedImage(files, probe, {
    eager: true,
    release: true,
    mediaType: playback?.mediaType ?? "image/gif",
  });
  /** Focus follows the controls only after the visitor has used one. */
  const acted = useRef(false);
  const focusOnAppear = useFocusOnAppear(acted);
  const warningId = useId();

  // Reduced motion turned on while the animation loads or plays: back to
  // the still, so it does not start again if the setting is turned off.
  if (reduced && requested) setRequested(false);

  const phase = phaseOf(offered && requested, state);
  const stop = useCallback(() => {
    acted.current = true;
    setRequested(false);
  }, []);
  const play = () => {
    acted.current = true;
    // Back to pending, so an earlier result is not read as this one's.
    retry();
    setRequested(true);
  };

  useEffect(() => {
    if (!requested) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") stop();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [requested, stop]);

  const stage =
    offered && state.kind === "verified" && phase === "playing" ? (
      <AnimationStage url={state.url} playback={playback} />
    ) : null;

  return (
    <ArtworkViewer
      image={image}
      caption={caption}
      copyright={copyright}
      size="hero"
      priority
      stage={stage}
      // Gone from Play on, so the zoom view is never open when the stage
      // replaces the still.
      fullScreen={phase !== "loading" && phase !== "playing"}
    >
      <StillLabels
        frameCount={animation.frameCount}
        playback={playback}
        playing={stage !== null}
      />
      {offered ? (
        <div className="tw-mt-5 tw-max-w-2xl motion-reduce:tw-hidden">
          <p
            id={warningId}
            className="tw-m-0 tw-flex tw-gap-3 tw-border-y-0 tw-border-l-2 tw-border-r-0 tw-border-solid tw-border-yellow-400/70 tw-pl-4 tw-text-sm tw-leading-6 tw-text-iron-200"
          >
            <ExclamationTriangleIcon
              aria-hidden="true"
              className="tw-mt-0.5 tw-size-5 tw-shrink-0 tw-text-yellow-300"
            />
            <span>
              <WarningText text={playback.warningText} />
            </span>
          </p>
          <div className="tw-mt-4 tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2">
            {phase === "loading" || phase === "playing" ? (
              <button
                key="stop"
                ref={focusOnAppear}
                type="button"
                onClick={stop}
                className={QUIET_BUTTON}
              >
                <StopIcon aria-hidden="true" className="tw-size-4" />
                {t(locale, "museum.catalogue.work.animation.stop")}
              </button>
            ) : (
              <button
                key="play"
                ref={focusOnAppear}
                type="button"
                onClick={play}
                aria-describedby={warningId}
                className={QUIET_BUTTON}
              >
                <PlayIcon aria-hidden="true" className="tw-size-4" />
                {playback.playName}
              </button>
            )}
            <span role="status" className="tw-text-sm tw-text-iron-400">
              {statusText(phase, locale)}
            </span>
          </div>
          <span ref={probe} hidden />
        </div>
      ) : null}
    </ArtworkViewer>
  );
}
