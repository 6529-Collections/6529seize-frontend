"use client";
import type { ArtworkCaption } from "./workCaption";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { ArrowsPointingOutIcon } from "@heroicons/react/24/outline";
import { useRef, useState, type ReactElement, type ReactNode } from "react";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import type { CatalogueImage } from "@/lib/museum/catalogue/types";
import { ArtworkZoomDialog } from "./ArtworkZoomDialog";
import { QUIET_BUTTON } from "./styles";
import { useVerifiedImage, type VerifiedImageState } from "./verifiedImage";

interface ArtworkViewerProps {
  readonly image: CatalogueImage;
  /** Caption text for the dialog's accessible name: "Artist, Title, date". */
  readonly caption: ArtworkCaption;
  /** The work's copyright line, set under the full-screen caption. */
  readonly copyright?: string | null;
  /** `hero` fills the page width; `card` is a thumbnail. */
  readonly size: "hero" | "card";
  readonly priority?: boolean;
  /**
   * Hero only: shown in the frame in place of the image, such as a playing
   * animation. Full screen is hidden while it shows; it opens the image.
   */
  readonly stage?: ReactElement | null;
  /** Hero only: false withdraws Full screen, as a stage does. */
  readonly fullScreen?: boolean;
  /** Hero only: set under the frame's controls, in the image's column. */
  readonly children?: ReactNode;
}

/** The hero never grows taller than this share of the viewport. */
const HERO_MAX_VIEWPORT_HEIGHT = 0.82;

/** A small outlined button, for the card's compact Try again, above the card's link. */
const SMALL_BUTTON =
  "tw-relative tw-z-20 tw-inline-flex tw-min-h-8 tw-items-center tw-rounded tw-border tw-border-solid tw-border-iron-600 tw-bg-black/60 tw-px-2 tw-text-xs tw-font-medium tw-text-iron-100 hover:tw-border-iron-400 hover:tw-text-white focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

/**
 * What the frame says when the image is not shown: that it could not be
 * loaded (with Try again), or that its bytes did not match the record.
 */
function FrameMessage({
  state,
  compact,
  onRetry,
}: Readonly<{
  state: VerifiedImageState;
  compact: boolean;
  onRetry: () => void;
}>) {
  const locale = useBrowserLocale();

  if (state.kind !== "unavailable" && state.kind !== "mismatch") return null;
  const text =
    state.kind === "unavailable"
      ? t(locale, "museum.catalogue.work.viewer.unavailable")
      : t(locale, "museum.catalogue.work.viewer.mismatch");
  return (
    <div
      className={`tw-absolute tw-inset-0 tw-flex tw-flex-col tw-items-center tw-justify-center tw-text-center tw-text-iron-300 ${compact ? "tw-gap-2 tw-p-3 tw-text-xs tw-leading-5" : "tw-gap-4 tw-p-6 tw-text-sm tw-leading-6"}`}
    >
      <p className="tw-m-0 tw-max-w-xs tw-break-words">{text}</p>
      {state.kind === "unavailable" ? (
        <button
          type="button"
          onClick={onRetry}
          className={compact ? SMALL_BUTTON : QUIET_BUTTON}
        >
          {t(locale, "museum.catalogue.work.viewer.retry")}
        </button>
      ) : null}
    </div>
  );
}

/**
 * The verified image, or a quiet frame of its proportions while it is
 * checked; a short line when it could not be loaded or did not match its
 * record. The alt text stays with the frame for assistive technology.
 */
function ImageFrame({
  state,
  altText,
  fit,
  compact,
  onRetry,
}: Readonly<{
  state: VerifiedImageState;
  altText: string;
  fit: "contain" | "cover";
  compact: boolean;
  onRetry: () => void;
}>) {
  if (state.kind !== "verified") {
    return (
      <>
        <div
          role="img"
          aria-label={altText}
          className="tw-absolute tw-inset-0"
        />
        <FrameMessage state={state} compact={compact} onRetry={onRetry} />
      </>
    );
  }
  return (
    // A verified blob URL: next/image cannot load object URLs.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={state.url}
      alt={altText}
      decoding="async"
      className={`tw-absolute tw-inset-0 tw-h-full tw-w-full ${fit === "cover" ? "tw-object-cover" : "tw-object-contain"}`}
    />
  );
}

function CardViewer({
  image,
  priority,
}: Readonly<{ image: CatalogueImage; priority: boolean }>) {
  const frame = useRef<HTMLDivElement>(null);
  const { state, retry } = useVerifiedImage(image.derivatives, frame, {
    eager: priority,
  });
  return (
    <div
      ref={frame}
      className="tw-relative tw-aspect-square tw-w-full tw-overflow-hidden tw-bg-iron-950"
    >
      <ImageFrame
        state={state}
        altText={image.altText}
        fit="cover"
        compact
        onRetry={retry}
      />
    </div>
  );
}

function HeroViewer({
  image,
  caption,
  copyright,
  priority,
  stage,
  fullScreen,
  children,
}: Readonly<{
  image: CatalogueImage;
  caption: ArtworkCaption;
  copyright: string | null;
  priority: boolean;
  stage: ReactElement | null;
  fullScreen: boolean;
  children: ReactNode;
}>) {
  const locale = useBrowserLocale();

  const frame = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const { state, retry } = useVerifiedImage(image.derivatives, frame, {
    eager: priority,
  });
  const ratio = image.aspectRatio ?? 1;

  return (
    // The image and its controls share one column, so Full screen sits
    // under the image's left edge.
    <div
      className="tw-mx-auto tw-w-full"
      style={{
        maxWidth: `calc(${HERO_MAX_VIEWPORT_HEIGHT * 100}svh * ${ratio})`,
      }}
    >
      <div
        ref={frame}
        className="tw-relative tw-w-full tw-overflow-hidden tw-bg-iron-950"
        style={{ aspectRatio: ratio }}
      >
        {stage ?? (
          <ImageFrame
            state={state}
            altText={image.altText}
            fit="contain"
            compact={false}
            onRetry={retry}
          />
        )}
      </div>
      <div className="tw-mt-3 tw-flex tw-min-h-11 tw-items-center tw-justify-start">
        {state.kind === "verified" && stage === null && fullScreen ? (
          <button
            ref={trigger}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className={QUIET_BUTTON}
          >
            <ArrowsPointingOutIcon aria-hidden="true" className="tw-size-4" />
            {t(locale, "museum.catalogue.shell.viewer.open")}
          </button>
        ) : null}
      </div>
      {children}
      {open && state.kind === "verified" ? (
        <ArtworkZoomDialog
          image={image}
          caption={caption}
          copyright={copyright}
          previewUrl={state.url}
          previewWidth={state.width}
          onClose={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * A work's verified image, fetched by CID and checked against its SHA-256.
 * `hero` shows it whole at its own proportions with Full screen under it
 * (zoom and pan); `card` is a square thumbnail that fills its frame. While
 * the check runs the frame stays quiet; if the bytes cannot be fetched it
 * says so with Try again, and if they do not match the record it says the
 * image is not shown. A hero's `stage` takes the image's place in the frame
 * and hides Full screen while it shows.
 */
export function ArtworkViewer({
  image,
  caption,
  copyright = null,
  size,
  priority = false,
  stage = null,
  fullScreen = true,
  children = null,
}: ArtworkViewerProps) {
  if (size === "card") {
    return <CardViewer image={image} priority={priority} />;
  }
  return (
    <HeroViewer
      image={image}
      caption={caption}
      copyright={copyright}
      priority={priority}
      stage={stage}
      fullScreen={fullScreen}
    >
      {children}
    </HeroViewer>
  );
}
