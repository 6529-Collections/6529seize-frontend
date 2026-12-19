"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/wave-link-previews";
import { useEffect, useId, useMemo, useState } from "react";

import Image from "next/image";

import Button from "@/components/utils/button/Button";
import ButtonLink from "@/components/utils/button/ButtonLink";
import type { GoogleWorkspaceLinkPreview } from "@/services/api/link-preview-api";
import { LinkPreviewCardLayout } from "./OpenGraphPreview";

interface GoogleWorkspaceCardProps {
  readonly href: string;
  readonly data: GoogleWorkspaceLinkPreview;
}

const PRODUCT_CONFIG: Record<
  GoogleWorkspaceLinkPreview["type"],
  {
    readonly badge: string;
    readonly product: string;
    readonly fallbackTitleKey: MessageKey;
  }
> = {
  "google.docs": {
    badge: "Docs",
    product: "Google Docs",
    fallbackTitleKey: "waves.linkPreview.google.untitledDoc",
  },
  "google.sheets": {
    badge: "Sheets",
    product: "Google Sheets",
    fallbackTitleKey: "waves.linkPreview.google.untitledSheet",
  },
  "google.slides": {
    badge: "Slides",
    product: "Google Slides",
    fallbackTitleKey: "waves.linkPreview.google.untitledSlides",
  },
};

export default function GoogleWorkspaceCard({
  href,
  data,
}: GoogleWorkspaceCardProps) {
  const locale = useBrowserLocale();
  const previewContainerId = useId();
  const [showPreview, setShowPreview] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [data.thumbnail]);

  useEffect(() => {
    if (!showPreview) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowPreview(false);
      }
    };

    if (typeof globalThis.addEventListener !== "function") {
      return;
    }

    globalThis.addEventListener("keydown", handleKeyDown);
    return () => {
      globalThis.removeEventListener?.("keydown", handleKeyDown);
    };
  }, [showPreview]);

  const productConfig = PRODUCT_CONFIG[data.type];
  const productName = productConfig.product;
  const displayTitle = useMemo(() => {
    if (typeof data.title === "string" && data.title.trim().length > 0) {
      return data.title.trim();
    }
    return t(locale, productConfig.fallbackTitleKey);
  }, [data.title, locale, productConfig.fallbackTitleKey]);

  const thumbnailAlt = t(locale, "waves.linkPreview.google.thumbnail", {
    product: productName,
    title: displayTitle,
  });
  const previewUrl = useMemo(() => {
    const rawEmbedUrl =
      "embedPub" in data.links && typeof data.links.embedPub === "string"
        ? data.links.embedPub
        : undefined;
    if (rawEmbedUrl && rawEmbedUrl.length > 0) {
      return rawEmbedUrl;
    }

    return typeof data.links.preview === "string" &&
      data.links.preview.length > 0
      ? data.links.preview
      : undefined;
  }, [data.links]);
  const canShowPreview = Boolean(previewUrl);
  const viewLiveActive = showPreview && canShowPreview;
  const activePreviewUrl = viewLiveActive ? previewUrl : undefined;

  const domain = useMemo(() => {
    try {
      const parsed = new URL(data.links.open);
      return parsed.hostname.replace(/^www\./i, "");
    } catch {
      return "docs.google.com";
    }
  }, [data.links.open]);

  const openLabel = t(locale, "waves.linkPreview.google.open", {
    product: productName,
  });
  const previewLabel = viewLiveActive
    ? t(locale, "waves.linkPreview.google.hideLivePreview")
    : t(locale, "waves.linkPreview.google.viewLivePreview");
  const previewTitle = t(locale, "waves.linkPreview.google.livePreview", {
    product: productName,
  });
  const downloadLabel = t(locale, "waves.linkPreview.google.downloadPdf");
  const downloadUrl =
    "exportPdf" in data.links && typeof data.links.exportPdf === "string"
      ? data.links.exportPdf
      : undefined;

  const handleTogglePreview = () => {
    if (!canShowPreview) {
      return;
    }
    setShowPreview((prev) => !prev);
  };

  return (
    <LinkPreviewCardLayout href={href}>
      <div className="tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/40 tw-p-4">
        <div className="tw-flex tw-flex-col tw-gap-4">
          <div className="tw-flex tw-flex-col tw-gap-4 md:tw-flex-row">
            <div className="md:tw-w-64 md:tw-flex-shrink-0">
              <div className="tw-relative tw-aspect-video tw-w-full tw-overflow-hidden tw-rounded-lg tw-bg-iron-900/60">
                {data.thumbnail && !imageError ? (
                  <Image
                    src={data.thumbnail}
                    alt={thumbnailAlt}
                    fill
                    className="tw-h-full tw-w-full tw-object-cover"
                    sizes="(max-width: 768px) 100vw, 256px"
                    loading="lazy"
                    unoptimized
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <div className="tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center tw-rounded-lg tw-bg-iron-800/80">
                    <span className="tw-text-sm tw-font-semibold tw-text-iron-200">
                      {productConfig.badge}
                    </span>
                  </div>
                )}
              </div>
            </div>
            <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-3">
              <div className="tw-flex tw-items-center tw-gap-2">
                <span className="tw-inline-flex tw-items-center tw-rounded-full tw-bg-iron-800/80 tw-px-3 tw-py-1 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-200">
                  {productConfig.badge}
                </span>
                <span className="tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-iron-400">
                  {domain}
                </span>
              </div>
              <h3 className="tw-line-clamp-2 tw-text-lg tw-font-semibold tw-leading-snug tw-text-iron-100">
                {displayTitle}
              </h3>
              {data.availability === "restricted" ? (
                <p className="tw-m-0 tw-text-sm tw-text-amber-300">
                  {t(locale, "waves.linkPreview.google.restricted", {
                    product: productName,
                  })}
                </p>
              ) : null}
            </div>
          </div>
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
            <ButtonLink
              href={data.links.open}
              target="_blank"
              rel="noopener noreferrer"
              prefetch={false}
              variant="action"
              size="sm"
              aria-label={t(locale, "waves.linkPreview.google.newTab", {
                action: openLabel,
              })}
            >
              {openLabel}
            </ButtonLink>
            {canShowPreview ? (
              <Button
                type="button"
                onClick={handleTogglePreview}
                variant="tertiary"
                size="sm"
                aria-controls={previewContainerId}
                aria-expanded={viewLiveActive}
                aria-pressed={viewLiveActive}
                aria-label={t(
                  locale,
                  "waves.linkPreview.google.previewAction",
                  { action: previewLabel, product: productName }
                )}
              >
                {previewLabel}
              </Button>
            ) : null}
            {downloadUrl ? (
              <ButtonLink
                href={downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                prefetch={false}
                variant="tertiary"
                size="sm"
                aria-label={t(locale, "waves.linkPreview.google.pdfAction", {
                  action: downloadLabel,
                  product: productName,
                })}
              >
                {downloadLabel}
              </ButtonLink>
            ) : null}
          </div>
          {activePreviewUrl ? (
            <div
              className="tw-space-y-3"
              id={previewContainerId}
              role="region"
              aria-label={previewTitle}
            >
              <div className="tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/30 tw-p-2">
                <iframe
                  src={activePreviewUrl}
                  title={previewTitle}
                  className="tw-h-72 tw-w-full tw-rounded tw-border-0 tw-bg-iron-900"
                  sandbox="allow-scripts allow-same-origin allow-presentation"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  allowFullScreen
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </LinkPreviewCardLayout>
  );
}
