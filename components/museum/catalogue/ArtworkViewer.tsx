"use client";

import { ArrowsPointingOutIcon } from "@heroicons/react/24/outline";
import { useRef, useState } from "react";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import type { CatalogueImage } from "@/lib/museum/catalogue/types";
import { ArtworkZoomDialog } from "./ArtworkZoomDialog";
import { QUIET_BUTTON } from "./styles";
import { useVerifiedImage } from "./verifiedImage";

interface ArtworkViewerProps {
  readonly image: CatalogueImage;
  /** Caption text for the dialog's accessible name: "Artist, Title, date". */
  readonly caption: string;
  /** `hero` fills the page width; `card` is a thumbnail. */
  readonly size: "hero" | "card";
  readonly priority?: boolean;
}

/** The hero never grows taller than this share of the viewport. */
const HERO_MAX_VIEWPORT_HEIGHT = 0.82;

/**
 * The verified image, or a blank frame of its proportions while it is
 * checked or when the check fails. The alt text is there for assistive
 * technology either way; nothing is written on the frame.
 */
function ImageFrame({
  state,
  altText,
}: Readonly<{
  state: ReturnType<typeof useVerifiedImage>;
  altText: string;
}>) {
  if (state.kind !== "verified") {
    return (
      <div role="img" aria-label={altText} className="tw-absolute tw-inset-0" />
    );
  }
  return (
    // A verified blob URL: next/image cannot load object URLs.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={state.url}
      alt={altText}
      decoding="async"
      className="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-object-contain"
    />
  );
}

function CardViewer({
  image,
  priority,
}: Readonly<{ image: CatalogueImage; priority: boolean }>) {
  const frame = useRef<HTMLDivElement>(null);
  const state = useVerifiedImage(image.derivatives, frame, { eager: priority });
  return (
    <div
      ref={frame}
      className="tw-relative tw-aspect-square tw-w-full tw-overflow-hidden tw-bg-iron-950"
    >
      <ImageFrame state={state} altText={image.altText} />
    </div>
  );
}

function HeroViewer({
  image,
  caption,
  priority,
}: Readonly<{ image: CatalogueImage; caption: string; priority: boolean }>) {
  const frame = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const state = useVerifiedImage(image.derivatives, frame, { eager: priority });
  const ratio = image.aspectRatio ?? 1;

  return (
    <div className="tw-w-full">
      <div
        ref={frame}
        className="tw-relative tw-mx-auto tw-w-full tw-overflow-hidden tw-bg-iron-950"
        style={{
          aspectRatio: ratio,
          maxWidth: `calc(${HERO_MAX_VIEWPORT_HEIGHT * 100}svh * ${ratio})`,
        }}
      >
        <ImageFrame state={state} altText={image.altText} />
      </div>
      <div className="tw-mt-3 tw-flex tw-min-h-11 tw-justify-end">
        {state.kind === "verified" ? (
          <button
            ref={trigger}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className={QUIET_BUTTON}
          >
            <ArrowsPointingOutIcon aria-hidden="true" className="tw-size-4" />
            {t(DEFAULT_LOCALE, "museum.catalogue.shell.viewer.open")}
          </button>
        ) : null}
      </div>
      {open && state.kind === "verified" ? (
        <ArtworkZoomDialog
          image={image}
          caption={caption}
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
 * `hero` shows it at its own proportions across the page with a full-screen
 * view that zooms and pans; `card` is a square thumbnail with no controls.
 * Never shows loading or fallback text: until the check passes, and if it
 * fails, the frame stays blank with the alt text for assistive technology.
 */
export function ArtworkViewer({
  image,
  caption,
  size,
  priority = false,
}: ArtworkViewerProps) {
  if (size === "card") {
    return <CardViewer image={image} priority={priority} />;
  }
  return <HeroViewer image={image} caption={caption} priority={priority} />;
}
