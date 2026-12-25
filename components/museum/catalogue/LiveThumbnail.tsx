"use client";
import Link from "next/link";
import { formatWorkCaption, type ArtworkCaption } from "./workCaption";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useCallback, useState, useSyncExternalStore } from "react";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import { FOCUS_RING } from "./styles";

/** How far outside the viewport a card's generator starts running. */
const NEAR_VIEW_MARGIN = "200px";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeToMotion(onChange: () => void): () => void {
  if (typeof globalThis.matchMedia !== "function") return () => {};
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

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="tw-h-4 tw-w-4">
      <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="tw-h-3 tw-w-3 sm:tw-h-4 sm:tw-w-4"
    >
      <path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" />
    </svg>
  );
}

const CONTROL = `tw-pointer-events-auto tw-inline-flex tw-cursor-pointer tw-items-center tw-justify-center tw-border tw-border-solid tw-border-iron-600 tw-bg-black/80 tw-text-iron-100 hover:tw-border-iron-400 hover:tw-text-white ${FOCUS_RING}`;

/**
 * A generative work's thumbnail: its generator running in a sandboxed frame
 * that takes no input and is hidden from assistive technology (the card's
 * link names the work). The frame exists only while the card is in view (or
 * within 200 px of it), so a grid runs no more generators than it shows.
 * Every card can be paused; under reduced motion it starts paused, with a
 * Play button in place of the running work. The controls sit above the
 * card's link (z-20 over its z-10), so the rest of the frame opens the work.
 */
export function LiveThumbnail({
  src,
  caption: sourceCaption,
}: Readonly<{ src: string; caption: ArtworkCaption }>) {
  const locale = useBrowserLocale();
  const caption = formatWorkCaption(sourceCaption, locale);

  const [inView, setInView] = useState(false);
  const [choice, setChoice] = useState<"play" | "pause" | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeToMotion,
    prefersReducedMotion,
    () => false
  );
  const paused = choice === null ? reducedMotion : choice === "pause";

  // A ref callback with a cleanup: watch the box while it is mounted.
  const observe = useCallback((element: HTMLDivElement | null) => {
    if (element === null || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (entry !== undefined) setInView(entry.isIntersecting);
      },
      { rootMargin: NEAR_VIEW_MARGIN }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={observe}
      className="tw-relative tw-aspect-square tw-w-full tw-overflow-hidden tw-bg-black"
    >
      {inView && !paused ? (
        <iframe
          src={src}
          title={t(locale, "museum.catalogue.shell.live.frameTitle", {
            caption,
          })}
          aria-hidden="true"
          tabIndex={-1}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          className="tw-pointer-events-none tw-absolute tw-inset-0 tw-h-full tw-w-full tw-border-0"
        />
      ) : null}
      {paused ? (
        <div className="tw-pointer-events-none tw-absolute tw-inset-0 tw-z-20 tw-flex tw-items-center tw-justify-center">
          <button
            type="button"
            onClick={() => setChoice("play")}
            aria-label={t(locale, "museum.catalogue.shell.live.play", {
              caption,
            })}
            className={`${CONTROL} tw-min-h-11 tw-gap-2 tw-rounded-full tw-px-4 tw-text-sm`}
          >
            <PlayIcon />
            {t(locale, "museum.catalogue.shell.live.playLabel")}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setChoice("pause")}
          aria-label={t(locale, "museum.catalogue.shell.live.pause", {
            caption,
          })}
          className={`${CONTROL} tw-absolute tw-bottom-1.5 tw-right-1.5 tw-z-20 tw-h-6 tw-w-6 tw-rounded-full tw-p-0 sm:tw-bottom-2 sm:tw-right-2 sm:tw-h-8 sm:tw-w-8`}
        >
          <PauseIcon />
        </button>
      )}
    </div>
  );
}

/** Caption-only name for a link overlaying a thumbnail without visible text. */
export function ThumbnailLink({
  href,
  caption,
}: Readonly<{ href: string; caption: ArtworkCaption }>) {
  const locale = useBrowserLocale();
  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={formatWorkCaption(caption, locale)}
      className="tw-absolute tw-inset-0 tw-z-10 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400"
    />
  );
}
