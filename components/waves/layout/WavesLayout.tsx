"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { usePhoneNavigationScreen } from "@/contexts/PhoneNavigationScreenContext";
import { isCompetitionPathname } from "@/helpers/competition.helpers";
import { isDesktopApp } from "@/helpers/desktop-shell";
import { getWaveIdFromPathname } from "@/helpers/navigation.helpers";
import { useEffect, type ReactNode } from "react";
import { useAuthenticatedContent } from "../../../hooks/useAuthenticatedContent";
import useDeviceInfo from "../../../hooks/useDeviceInfo";
import {
  markMobileLaunchStep,
  scheduleMobileLaunchFlush,
} from "../../../utils/monitoring/mobileLaunchTiming";
import WavesMobile from "../WavesMobile";
import WavesRouteLoading from "../WavesRouteLoading";
import useBodyScrollLock from "@/hooks/useBodyScrollLock";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-stream-controls";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import clsx from "clsx";
import styles from "./WavesLayout.module.css";

type WavesBranchProps = {
  readonly children: ReactNode;
};

type WavesContentState = ReturnType<
  typeof useAuthenticatedContent
>["contentState"];

const WAVES_CONTENT_STATE_PUBLIC = "not-authenticated";
const WAVES_CONTENT_STATE_READY = "ready";
const WAVES_CONTENT_STATE_LOADING = "loading";
const WAVES_CONTENT_STATE_MEASURING = "measuring";
const WAVES_CONTENT_STATE_NEEDS_PROFILE = "needs-profile";
const WAVES_CONTENT_STATE_NOT_AVAILABLE = "not-available";

function WavesBranchLoadingFallback() {
  return (
    <div className="tw-flex tw-min-h-screen tw-flex-1 tw-bg-black">
      <WavesRouteLoading showSidebar />
    </div>
  );
}

const WavesDesktop = dynamic<WavesBranchProps>(
  () => import("../WavesDesktop"),
  {
    loading: () => <WavesBranchLoadingFallback />,
  }
);

function WavesContentLoadingFallback() {
  const locale = useBrowserLocale();

  return (
    <div
      className="tw-flex tw-h-full tw-min-h-[min(100dvh,720px)] tw-flex-col tw-gap-4 tw-overflow-hidden tw-px-4 tw-py-8 sm:tw-px-6 lg:tw-px-8"
      role="status"
      aria-live="polite"
      aria-label={t(locale, "waves.loadingStatus")}
    >
      <div className="tw-mx-auto tw-flex tw-w-full tw-max-w-6xl tw-flex-col tw-gap-4">
        <div className="tw-space-y-3">
          <div className="tw-h-5 tw-w-48 tw-animate-pulse tw-rounded tw-bg-iron-800" />
          <div className="tw-h-3 tw-w-full tw-max-w-md tw-animate-pulse tw-rounded tw-bg-iron-900" />
        </div>
        <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-2 xl:tw-grid-cols-3">
          {["left", "middle", "right"].map((column) => (
            <div
              key={`waves-content-loading-${column}`}
              className={`tw-flex tw-flex-col tw-gap-4 ${
                column === "middle" ? "tw-hidden md:tw-flex" : ""
              } ${column === "right" ? "tw-hidden xl:tw-flex" : ""}`}
            >
              {[0, 1, 2].map((item) => (
                <div
                  key={`waves-content-loading-${column}-${item}`}
                  className="tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950/75"
                >
                  <div className="tw-h-44 tw-animate-pulse tw-bg-iron-900" />
                  <div className="tw-space-y-3 tw-p-4">
                    <div className="tw-h-4 tw-w-3/4 tw-animate-pulse tw-rounded tw-bg-iron-800" />
                    <div className="tw-h-3 tw-w-full tw-animate-pulse tw-rounded tw-bg-iron-900" />
                    <div className="tw-h-3 tw-w-2/3 tw-animate-pulse tw-rounded tw-bg-iron-900" />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WavesContentUnavailable() {
  const locale = useBrowserLocale();
  return (
    <h1 className="tw-text-xl tw-font-bold">
      {t(locale, "waveStreamControls.actions.contentUnavailable")}
    </h1>
  );
}
function getConnectPrompt(contentState: WavesContentState): ReactNode {
  switch (contentState) {
    case WAVES_CONTENT_STATE_NOT_AVAILABLE:
      return <WavesContentUnavailable />;
    case WAVES_CONTENT_STATE_LOADING:
    case WAVES_CONTENT_STATE_MEASURING:
    case WAVES_CONTENT_STATE_PUBLIC:
    case WAVES_CONTENT_STATE_NEEDS_PROFILE:
    case WAVES_CONTENT_STATE_READY:
    default:
      return null;
  }
}

function isResolvedWavesContentState(contentState: WavesContentState): boolean {
  return (
    contentState === WAVES_CONTENT_STATE_READY ||
    contentState === WAVES_CONTENT_STATE_PUBLIC ||
    contentState === WAVES_CONTENT_STATE_NEEDS_PROFILE ||
    contentState === WAVES_CONTENT_STATE_NOT_AVAILABLE
  );
}

function getWavesContent({
  children,
  containerClassName,
  isApp,
}: {
  readonly children: ReactNode;
  readonly containerClassName: string;
  readonly isApp: boolean;
}): ReactNode {
  const Component = isApp ? WavesMobile : WavesDesktop;

  return (
    <div className="tw-flex-1" id="waves-content">
      <Component>
        <div className={containerClassName}>{children}</div>
      </Component>
    </div>
  );
}

function fitDesktopWaveViewport(shell: HTMLDivElement | null) {
  const viewport = globalThis.visualViewport;
  if (!shell || !viewport || isDesktopApp()) return;

  // Pinch zoom can move the visible bottom without changing CSS viewport units.
  // Both the wave list and chat inherit this height. Keep the override local
  // so the native keyboard and other routes retain their own sizing.
  let previousBottom: number | undefined;
  const updateHeight = () => {
    const bottom = viewport.offsetTop + viewport.height;
    if (
      viewport.height <= 0 ||
      !Number.isFinite(bottom) ||
      bottom === previousBottom
    )
      return;
    previousBottom = bottom;
    shell.style.setProperty(
      "--layout-viewport-height",
      `min(100svh, ${bottom}px)`
    );
  };
  updateHeight();
  viewport.addEventListener("resize", updateHeight);
  viewport.addEventListener("scroll", updateHeight, { passive: true });
  globalThis.addEventListener("resize", updateHeight);
  globalThis.addEventListener("pageshow", updateHeight);
  return () => {
    viewport.removeEventListener("resize", updateHeight);
    viewport.removeEventListener("scroll", updateHeight);
    globalThis.removeEventListener("resize", updateHeight);
    globalThis.removeEventListener("pageshow", updateHeight);
    shell.style.removeProperty("--layout-viewport-height");
  };
}

// Main layout content that uses the Layout context
function WavesLayoutContent({ children }: { readonly children: ReactNode }) {
  const { contentState } = useAuthenticatedContent();
  const currentPathname = usePathname();
  const retainedScreen = usePhoneNavigationScreen();
  const pathname = retainedScreen?.pathname ?? currentPathname;
  const isWaveView = Boolean(getWaveIdFromPathname(pathname));
  const hasRouteWave = isWaveView && !isCompetitionPathname(pathname);
  const { isApp, isMobileDevice, isAppleMobile, hasTouchScreen } =
    useDeviceInfo();
  const fitDesktopWave =
    hasRouteWave &&
    !isApp &&
    !isMobileDevice &&
    !isAppleMobile &&
    !hasTouchScreen;

  // The chat/feed views manage their own internal scroll, so WavesLayout locks
  // document scroll and clips its content. The create-wave route owns its
  // scroll the same way: CreateWave bounds its scroll region to the layout
  // system's measured content height (see CreateWaveFlow.nativeBoundedStyle),
  // so the sticky footer pins inside the app shell's transformed wrappers
  // instead of relying on document scroll (which the transforms break).
  useBodyScrollLock();

  // tw-min-h-0 lets this flex item shrink below its content height so a child
  // (e.g. the create-wave flow) can own an internal scroll region instead of
  // overflowing the scroll-locked app shell.
  const containerClassName =
    "tw-relative tw-flex tw-min-h-0 tw-flex-col tw-flex-1 tailwind-scope";
  const connectPrompt = getConnectPrompt(contentState);
  const shouldRenderWavesContent =
    contentState === WAVES_CONTENT_STATE_READY ||
    contentState === WAVES_CONTENT_STATE_PUBLIC ||
    contentState === WAVES_CONTENT_STATE_NEEDS_PROFILE ||
    contentState === WAVES_CONTENT_STATE_LOADING ||
    contentState === WAVES_CONTENT_STATE_MEASURING;
  const hasUsefulWavesContent =
    contentState === WAVES_CONTENT_STATE_READY ||
    contentState === WAVES_CONTENT_STATE_PUBLIC ||
    contentState === WAVES_CONTENT_STATE_NEEDS_PROFILE ||
    contentState === WAVES_CONTENT_STATE_MEASURING;
  const hasVisibleLaunchContent =
    hasUsefulWavesContent || connectPrompt !== null;

  let content: ReactNode = null;

  if (shouldRenderWavesContent) {
    content = getWavesContent({
      children:
        contentState === WAVES_CONTENT_STATE_LOADING && !hasRouteWave ? (
          <WavesContentLoadingFallback />
        ) : (
          children
        ),
      containerClassName,
      isApp,
    });
  } else {
    content =
      connectPrompt === null ? null : (
        <div className="tw-flex tw-min-h-screen tw-items-center tw-justify-center tw-px-6">
          <div className="tw-flex tw-flex-col tw-items-center tw-gap-4 tw-text-center">
            {connectPrompt}
          </div>
        </div>
      );
  }

  useEffect(() => {
    markMobileLaunchStep("waves_layout_mounted");
  }, []);

  useEffect(() => {
    if (retainedScreen?.active === false || !hasVisibleLaunchContent) {
      return;
    }

    markMobileLaunchStep("waves_first_content_visible");
    markMobileLaunchStep("route_first_useful_content");
    scheduleMobileLaunchFlush("waves_content_visible", 250);
  }, [hasVisibleLaunchContent, retainedScreen?.active]);

  useEffect(() => {
    if (!isResolvedWavesContentState(contentState)) {
      return;
    }

    markMobileLaunchStep("waves_content_state_resolved");
  }, [contentState]);

  return (
    <div
      ref={fitDesktopWave ? fitDesktopWaveViewport : undefined}
      data-wave-view={isWaveView || undefined}
      className={clsx(
        "tailwind-scope tw-flex tw-flex-col tw-overflow-hidden tw-bg-black",
        isWaveView && styles["waveView"]
      )}
    >
      {content}
    </div>
  );
}

export default function WavesLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <WavesLayoutContent>{children}</WavesLayoutContent>;
}
