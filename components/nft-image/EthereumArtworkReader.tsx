"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import SandboxedExternalIframe from "@/components/common/SandboxedExternalIframe";
import InteractiveMediaLoadGate from "@/components/drops/media/InteractiveMediaLoadGate";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/latest-drop";
import { resolveArtwork, type Artwork } from "@/lib/media/ethereum-artwork";
import { getMediaGatewayFallbackUrls } from "./utils/gateway-fallback";
import { getNFTMediaRendererAttributes } from "./media-renderer-marker";
import { ModelViewer } from "./NFTModel";

import { mainnetCalls } from "@/lib/media/ethereum-call";
import type { EthereumArtworkProps as Props } from "./EthereumArtwork";

type Display = { mime: string; url: string; html?: string | undefined };

function display(art: Artwork): Display {
  if ("url" in art) {
    const url = getMediaGatewayFallbackUrls(art.url)[0];
    if (!url) throw Error("No gateway");
    return { url, mime: art.mime };
  }
  // SVG documents must never have an app-origin blob URL if opened outside the image element.
  if (art.mime === "image/svg+xml")
    return {
      mime: art.mime,
      url:
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(
          new TextDecoder("utf-8", { fatal: true }).decode(art.bytes)
        ),
    };
  if (art.mime === "text/html")
    return {
      mime: art.mime,
      url: "",
      html: new TextDecoder("utf-8", { fatal: true }).decode(art.bytes),
    };
  return {
    mime: art.mime,
    url: URL.createObjectURL(
      new Blob([new Uint8Array(art.bytes)], { type: art.mime })
    ),
  };
}

function focusArtwork(element: HTMLDivElement | null) {
  element?.focus({ preventScroll: true });
}

function Poster({
  media,
  fallback,
  passive,
}: {
  readonly media: Display | null | undefined;
  readonly fallback: ReactNode;
  readonly passive: boolean | undefined;
}) {
  const [active, setActive] = useState(false);
  const locale = useBrowserLocale();
  const load = t(locale, "latestDrop.loadInteractiveArtwork");
  const loading = media === undefined;
  const poster = loading && passive ? null : fallback;
  const missingPoster = poster === null || poster === undefined;
  // Keep the same poster mounted from the start of the read through consent
  // or failure. Its image may itself be a multi-call Ethereum read.
  if (!media || !active)
    return (
      <div
        {...(media ? getNFTMediaRendererAttributes("html") : {})}
        className={
          media
            ? "tw-relative tw-h-[min(70vh,650px)] tw-min-h-64 tw-w-full"
            : "tw-h-full tw-w-full"
        }
      >
        {poster}
        {media && (
          <div className="tw-absolute tw-inset-0">
            <InteractiveMediaLoadGate
              onLoad={() => setActive(true)}
              ariaLabel={load}
              buttonLabel={load}
            />
          </div>
        )}
        {loading && (
          <span
            role="status"
            className={missingPoster ? undefined : "tw-sr-only"}
          >
            {t(locale, "common.loading")}
          </span>
        )}
        {media === null && missingPoster && (
          <span role="status">
            {t(locale, "drop.media.previewUnavailable")}
          </span>
        )}
      </div>
    );
  return (
    <div
      {...getNFTMediaRendererAttributes("html")}
      ref={focusArtwork}
      role="group"
      aria-label={t(locale, "media.interactive.frameTitle")}
      tabIndex={-1}
      className="tw-h-[min(70vh,650px)] tw-min-h-64 tw-w-full"
    >
      <SandboxedExternalIframe
        src={media.url}
        inlineArtwork={media.html}
        title={t(locale, "media.interactive.frameTitle")}
        showFullscreenControl
        fallback={fallback}
      />
    </div>
  );
}

export function EthereumArtworkReader({
  request,
  label,
  id,
  fallback,
  passive,
}: Props) {
  const [media, setMedia] = useState<Display | null>();
  // The keyed parent remounts this reader for every new token or reference.
  const source = useRef(request);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = globalThis.setTimeout(() => {
      controller.abort();
      setMedia(null);
    }, 30000);
    let temporary: string | undefined;
    async function read() {
      const result = await resolveArtwork(
        source.current,
        mainnetCalls(controller.signal)
      );
      if (controller.signal.aborted) return;
      const next = display(result);
      if (next.url.startsWith("blob:")) temporary = next.url;
      setMedia(next);
    }
    void read()
      .catch(() => {
        if (!controller.signal.aborted) setMedia(null);
      })
      .finally(() => globalThis.clearTimeout(timeout));
    return () => {
      controller.abort();
      globalThis.clearTimeout(timeout);
      if (temporary) URL.revokeObjectURL(temporary);
    };
  }, [source]);
  if (
    !media ||
    media.mime === "text/html" ||
    (passive && !media.mime.startsWith("image/"))
  ) {
    return (
      <Poster
        media={media && passive ? null : media}
        fallback={fallback}
        passive={passive}
      />
    );
  }
  const { url, mime } = media;
  const props = {
    id,
    className: "tw-h-full tw-max-h-full tw-w-full tw-object-contain",
    onError: () => setMedia(null),
  };
  if (mime.startsWith("image/"))
    return (
      <Image
        {...props}
        {...getNFTMediaRendererAttributes("image")}
        alt={label}
        width={640}
        height={640}
        src={url}
        unoptimized
      />
    );
  if (mime === "model/gltf-binary")
    return <ModelViewer src={url} name={label} id={id} />;
  if (mime.startsWith("audio/"))
    return (
      <audio
        {...props}
        aria-label={label}
        src={url}
        controls
        preload="metadata"
      >
        <track kind="captions" />
      </audio>
    );
  return (
    <video
      {...props}
      {...getNFTMediaRendererAttributes("video")}
      aria-label={label}
      src={url}
      playsInline
      controls
      preload="metadata"
    >
      <track kind="captions" />
    </video>
  );
}
