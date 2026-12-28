"use client";

import "@/i18n/namespaces/wave-sidebar";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import AuthorBadgeButton, {
  type AuthorBadgeSize,
} from "@/components/common/profile/AuthorBadgeButton";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWater } from "@fortawesome/free-solid-svg-icons";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import HoverCard from "@/components/utils/tooltip/HoverCard";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { SIDEBAR_MOBILE_BREAKPOINT } from "@/constants/sidebar";
import type { CurationPreviewHoverLayout } from "./curation-preview/types";

function PreviewLoading() {
  const locale = useBrowserLocale();
  return (
    <output
      lang={locale}
      className="tw-block tw-p-4 tw-text-sm tw-text-iron-300"
    >
      {t(locale, "waves.loadingWaves")}
    </output>
  );
}

const CurationWavePreviewCard = dynamic(
  () =>
    import("./CurationWavePreviewCard").then(
      (mod) => mod.CurationWavePreviewCard
    ),
  { loading: PreviewLoading }
);

interface CurationWaveBadgeProps {
  readonly waveId: string;
  readonly tooltipId?: string | undefined;
  readonly onBadgeClick?: (() => void) | undefined;
  readonly size?: AuthorBadgeSize | undefined;
  readonly profileIdentity?: string | null | undefined;
  readonly waveName?: string | null | undefined;
  readonly wavePfp?: string | null | undefined;
}

const IMAGE_SIZE: Record<AuthorBadgeSize, number> = {
  default: 20,
  compact: 18,
};

const getTrimmedText = (value?: string | null): string | null => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed.length === 0 ? null : trimmed;
};

const subscribeToClientRender = () => () => {};
const getClientRenderSnapshot = () => true;
const getServerRenderSnapshot = () => false;

// HoverCard mounts its content only while open, so closed badges do no layout work.
function CurationHoverPreview({
  updateLayout,
  children,
}: {
  readonly updateLayout: () => void;
  readonly children: React.ReactNode;
}) {
  useEffect(() => {
    let layoutFrame: number | null = null;
    const scheduleLayoutUpdate = () => {
      if (layoutFrame !== null) return;
      layoutFrame = globalThis.requestAnimationFrame(() => {
        layoutFrame = null;
        updateLayout();
      });
    };
    updateLayout();
    globalThis.addEventListener("resize", scheduleLayoutUpdate);
    globalThis.addEventListener("scroll", scheduleLayoutUpdate, {
      capture: true,
      passive: true,
    });
    globalThis.visualViewport?.addEventListener("resize", scheduleLayoutUpdate);
    globalThis.visualViewport?.addEventListener(
      "scroll",
      scheduleLayoutUpdate,
      {
        passive: true,
      }
    );
    return () => {
      globalThis.removeEventListener("resize", scheduleLayoutUpdate);
      globalThis.removeEventListener("scroll", scheduleLayoutUpdate, true);
      globalThis.visualViewport?.removeEventListener(
        "resize",
        scheduleLayoutUpdate
      );
      globalThis.visualViewport?.removeEventListener(
        "scroll",
        scheduleLayoutUpdate
      );
      if (layoutFrame !== null) globalThis.cancelAnimationFrame(layoutFrame);
    };
  }, [updateLayout]);
  return children;
}

export const CurationWaveBadge: React.FC<CurationWaveBadgeProps> = ({
  waveId,
  tooltipId = "wave-creator-badge",
  onBadgeClick,
  size = "default",
  profileIdentity,
  waveName,
  wavePfp,
}) => {
  const locale = useBrowserLocale();
  const { hasTouchScreen } = useDeviceInfo();
  const isMobileLayoutViewport = useIsMobileLayoutViewport();
  const isClientHydrated = useSyncExternalStore(
    subscribeToClientRender,
    getClientRenderSnapshot,
    getServerRenderSnapshot
  );
  const [failedImageSrc, setFailedImageSrc] = useState<string | null>(null);
  const [isMobilePreviewOpen, setIsMobilePreviewOpen] = useState(false);
  const badgeRef = useRef<HTMLButtonElement>(null);
  const [hoverLayout, setHoverLayout] = useState<CurationPreviewHoverLayout>();
  const updatePreviewLayout = useCallback(() => {
    const rect = badgeRef.current?.getBoundingClientRect();
    if (!rect) return;
    const viewport = globalThis.visualViewport;
    const viewportRight =
      (viewport?.offsetLeft ?? 0) + (viewport?.width ?? globalThis.innerWidth);
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportHeight = viewport?.height ?? globalThis.innerHeight;
    const viewportBottom = viewportTop + viewportHeight;
    const spaceAbove = rect.top - viewportTop;
    const spaceBelow = viewportBottom - rect.bottom;
    const availableHeight = Math.max(spaceAbove, spaceBelow) - 20;
    setHoverLayout({
      canExpandSideways: viewportRight - rect.left - 10 >= 720,
      placement: spaceAbove >= spaceBelow ? "top" : "bottom",
      // Fit the anchor gap and the viewport gutters, including the card border.
      maxHeight: Math.max(
        0,
        Math.floor(Math.min(availableHeight, viewportHeight - 18))
      ),
    });
  }, []);
  useEffect(() => {
    if (!isMobilePreviewOpen || hasTouchScreen) return;
    const closeSheetOnDesktop = () => {
      if (globalThis.innerWidth >= SIDEBAR_MOBILE_BREAKPOINT) {
        setIsMobilePreviewOpen(false);
      }
    };
    globalThis.addEventListener("resize", closeSheetOnDesktop);
    return () => {
      globalThis.removeEventListener("resize", closeSheetOnDesktop);
    };
  }, [hasTouchScreen, isMobilePreviewOpen]);
  const normalizedWaveName = getTrimmedText(waveName);
  const normalizedWavePfp = getTrimmedText(wavePfp);
  const waveImageSrc = normalizedWavePfp
    ? getScaledImageUri(normalizedWavePfp, ImageScale.W_AUTO_H_50)
    : null;
  const waveLabel = normalizedWaveName ?? t(locale, "waves.featuredFallback");
  const ariaLabel = normalizedWaveName
    ? t(locale, "waves.sidebar.highlyRatedPreviewOpenAriaLabel.none", {
        waveName: normalizedWaveName,
      })
    : t(locale, "waves.openFeatured");
  const imageSize = IMAGE_SIZE[size];
  const showImage = waveImageSrc !== null && failedImageSrc !== waveImageSrc;
  const imageSrc = showImage ? waveImageSrc : null;
  const usesSheetPreview =
    isClientHydrated && (hasTouchScreen || isMobileLayoutViewport);

  const previewCard = (
    <CurationWavePreviewCard
      waveId={waveId}
      profileIdentity={profileIdentity}
      fallbackName={normalizedWaveName}
      fallbackPfp={normalizedWavePfp}
      variant={usesSheetPreview ? "sheet" : "hovercard"}
      hoverLayout={hoverLayout}
    />
  );

  const button = (
    <AuthorBadgeButton
      ref={badgeRef}
      onMouseEnter={updatePreviewLayout}
      onFocus={updatePreviewLayout}
      size={size}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (usesSheetPreview) {
          setIsMobilePreviewOpen(true);
          return;
        }

        onBadgeClick?.();
      }}
      aria-label={ariaLabel}
      aria-haspopup={usesSheetPreview ? "dialog" : undefined}
      aria-expanded={usesSheetPreview ? isMobilePreviewOpen : undefined}
      data-wave-id={waveId}
      data-tooltip-id={tooltipId}
    >
      {imageSrc ? (
        <Image
          src={imageSrc}
          alt=""
          width={imageSize}
          height={imageSize}
          unoptimized
          className="tw-block tw-rounded-full tw-object-cover"
          style={{
            width: `${imageSize}px`,
            height: `${imageSize}px`,
            objectFit: "cover",
          }}
          onError={() => setFailedImageSrc(imageSrc)}
        />
      ) : (
        <FontAwesomeIcon
          icon={faWater}
          className="tw-flex-shrink-0 tw-text-current"
          aria-hidden="true"
        />
      )}
    </AuthorBadgeButton>
  );

  // Keep the trigger mounted so the dialog can return focus after a resize.
  return (
    <>
      <HoverCard
        content={
          <CurationHoverPreview updateLayout={updatePreviewLayout}>
            {previewCard}
          </CurationHoverPreview>
        }
        ariaLabel={t(locale, "waves.waveDetails", { name: waveLabel })}
        placement={hoverLayout?.placement ?? "bottom"}
        alignment="start"
        delayShow={500}
        delayHide={0}
        disabled={usesSheetPreview}
        offset={10}
      >
        {button}
      </HoverCard>
      {usesSheetPreview && (
        <MobileWrapperDialog
          ariaLabel={t(locale, "waves.waveDetails", { name: waveLabel })}
          isOpen={isMobilePreviewOpen}
          onClose={() => setIsMobilePreviewOpen(false)}
          noPadding
          showScrollbar
          showHeaderCloseButton={false}
          zIndexClassName="tw-z-[1200]"
        >
          {previewCard}
        </MobileWrapperDialog>
      )}
    </>
  );
};
