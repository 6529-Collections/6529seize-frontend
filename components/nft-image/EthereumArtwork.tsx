"use client";

import { lazy, Suspense, useState, type ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useInView } from "@/hooks/useInView";
import { t } from "@/i18n/messages";
import type { ArtworkRequest } from "@/lib/media/ethereum-artwork";

const ArtworkReader = lazy(() =>
  import("./EthereumArtworkReader")
    .then((viewer) => ({ default: viewer.EthereumArtworkReader }))
    .catch(() => ({ default: Unavailable }))
);

export interface EthereumArtworkProps {
  readonly request: ArtworkRequest;
  readonly label: string;
  readonly fallback: ReactNode;
  readonly id?: string | undefined;
  readonly lazy?: boolean | undefined;
  readonly passive?: boolean | undefined;
}

function focusArtwork(element: HTMLDivElement | null) {
  element?.focus({ preventScroll: true });
}

function Unavailable({ fallback }: EthereumArtworkProps) {
  const locale = useBrowserLocale();
  return (
    fallback ?? (
      <span role="status">{t(locale, "drop.media.previewUnavailable")}</span>
    )
  );
}

function isActiveMedia({ uri, mime }: ArtworkRequest) {
  const active = /^(?:text\/html|audio\/|video\/|model\/)/i;
  return (
    active.test(mime?.trim() ?? "") ||
    (/^(?:data|onchain):/i.test(uri) &&
      active.test(uri.slice(uri.indexOf(":") + 1)))
  );
}

function Reader(props: EthereumArtworkProps) {
  const locale = useBrowserLocale();
  const loading = <span role="status">{t(locale, "common.loading")}</span>;
  return (
    <Suspense fallback={props.passive ? loading : (props.fallback ?? loading)}>
      <ArtworkReader {...props} />
    </Suspense>
  );
}

export default function EthereumArtwork(props: EthereumArtworkProps) {
  const key = JSON.stringify(props.request);
  if (props.passive) return <PassivePreview key={key} {...props} />;
  if (props.lazy) return <LazyPreview key={key} {...props} />;
  return <Reader key={key} {...props} />;
}

function LazyPreview(props: EthereumArtworkProps) {
  const [ref, visible] = useInView<HTMLDivElement>({ rootMargin: "150px" });
  return (
    <div ref={ref} className="tw-h-full tw-w-full">
      {visible ? <Reader {...props} /> : props.fallback}
    </div>
  );
}

function PassivePreview(props: EthereumArtworkProps) {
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
        {isActiveMedia(props.request) ? (
          <Unavailable {...props} />
        ) : (
          <Reader {...props} />
        )}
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
