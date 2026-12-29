"use client";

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
    <SandboxedExternalIframe
      src={media.url}
      inlineArtwork={media.html}
      title={t(locale, "media.interactive.frameTitle")}
      showFullscreenControl
      fallback={fallback}
    />
  );
}

function Reader({ request, label, id, fallback, passive }: Props) {
  const [media, setMedia] = useState<Display>();
  const [failed, setFailed] = useState(false);
  // The keyed parent remounts this reader for every new token or reference.
  const source = useRef(request);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = globalThis.setTimeout(() => controller.abort(), 30000);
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
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => globalThis.clearTimeout(timeout));
    return () => {
      controller.abort();
      globalThis.clearTimeout(timeout);
      if (temporary) URL.revokeObjectURL(temporary);
    };
  }, [source]);
  if (!media || failed) return fallback;
  const { url, mime } = media;
  const props = {
    id,
    className: "tw-h-full tw-max-h-full tw-w-full tw-object-contain",
    onError: () => setFailed(true),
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
  if (passive) return fallback;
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
  return <Reader key={JSON.stringify(props.request)} {...props} />;
}
