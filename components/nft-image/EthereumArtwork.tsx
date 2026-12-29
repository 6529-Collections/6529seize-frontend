"use client";

import { useInView } from "@/hooks/useInView";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import SandboxedExternalIframe from "@/components/common/SandboxedExternalIframe";
import InteractiveMediaLoadGate from "@/components/drops/media/InteractiveMediaLoadGate";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/latest-drop";
import type { Artwork, ArtworkRequest } from "@/lib/media/ethereum-artwork";
import { getMediaGatewayFallbackUrls } from "./utils/gateway-fallback";
import { getNFTMediaRendererAttributes } from "./media-renderer-marker";
import { ModelViewer } from "./NFTModel";

interface Props {
  readonly request: ArtworkRequest;
  readonly label: string;
  readonly fallback: ReactNode;
  readonly id?: string | undefined;
  readonly lazy?: boolean | undefined;
  readonly passive?: boolean | undefined;
}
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

function Interactive({
  media,
  fallback,
}: {
  readonly media: Display;
  readonly fallback: ReactNode;
}) {
  const [active, setActive] = useState(false);
  const locale = useBrowserLocale();
  const load = t(locale, "latestDrop.loadInteractiveArtwork");
  if (!active)
    return (
      <InteractiveMediaLoadGate
        onLoad={() => setActive(true)}
        ariaLabel={load}
        buttonLabel={load}
      >
        {fallback}
      </InteractiveMediaLoadGate>
    );
  return (
    <div
      ref={focusArtwork}
      role="group"
      aria-label={t(locale, "media.interactive.frameTitle")}
      tabIndex={-1}
      className="tw-h-full tw-w-full"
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

function Reader({ request, label, id, fallback, passive }: Props) {
  const locale = useBrowserLocale();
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
      const [{ resolveArtwork }, { mainnetCalls }] = await Promise.all([
        import("@/lib/media/ethereum-artwork"),
        import("@/lib/media/ethereum-call"),
      ]);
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
  if (media === null || (passive && media && !media.mime.startsWith("image/")))
    return (
      fallback ?? (
        <span role="status">{t(locale, "drop.media.previewUnavailable")}</span>
      )
    );
  if (!media)
    return (
      <>
        {passive ? null : fallback}
        <span
          role="status"
          className={
            passive || fallback === null || fallback === undefined
              ? undefined
              : "tw-sr-only"
          }
        >
          {t(locale, "common.loading")}
        </span>
      </>
    );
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
  if (mime === "text/html")
    return (
      <div
        {...getNFTMediaRendererAttributes("html")}
        className="tw-h-[min(70vh,650px)] tw-min-h-64 tw-w-full"
      >
        <Interactive media={media} fallback={fallback} />
      </div>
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

export default function EthereumArtwork(props: Props) {
  const key = JSON.stringify(props.request);
  if (props.passive) return <PassivePreview key={key} {...props} />;
  if (props.lazy) return <LazyPreview key={key} {...props} />;
  return <Reader key={key} {...props} />;
}

function LazyPreview(props: Props) {
  const [ref, visible] = useInView<HTMLDivElement>({ rootMargin: "150px" });
  return (
    <div ref={ref} className="tw-h-full tw-w-full">
      {visible ? <Reader {...props} /> : props.fallback}
    </div>
  );
}

function PassivePreview(props: Props) {
  const [started, setStarted] = useState(false);
  const locale = useBrowserLocale();
  if (started)
    return (
      <div
        className="tw-h-full tw-max-h-72 tw-w-full"
        role="group"
        aria-label={props.label}
        tabIndex={-1}
        ref={focusArtwork}
      >
        <Reader {...props} />
      </div>
    );
  return (
    <>
      {props.fallback}
      <button
        type="button"
        className="tw-min-h-11 tw-rounded-lg tw-border tw-border-iron-600 tw-bg-iron-900 tw-px-3 tw-text-sm tw-text-iron-100 hover:tw-bg-iron-800 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setStarted(true);
        }}
      >
        {t(locale, "drop.additionalInfo.openPreviewImage")}
      </button>
    </>
  );
}
