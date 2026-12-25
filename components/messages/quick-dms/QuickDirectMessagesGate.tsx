"use client";

import { SIDEBAR_MOBILE_BREAKPOINT } from "@/constants/sidebar";
import { useAuth } from "@/components/auth/Auth";
import { useIsTransferModeActive } from "@/components/nft-transfer/TransferState";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useSyncExternalStore } from "react";
import { isEncryptedMessagesPathname } from "@/helpers/navigation.helpers";
import { useLegacyDmClosed } from "@/components/e2ee/legacy/useLegacyDmClosed";
import {
  CREATE_WAVE_QUERY_PARAM,
  isCreateWaveSurface,
} from "@/helpers/waves/create-wave-route.helpers";

const LazyQuickDirectMessages = dynamic(() => import("./QuickDirectMessages"), {
  loading: () => null,
  ssr: false,
});

const DESKTOP_VIEWPORT_QUERY = `(min-width: ${SIDEBAR_MOBILE_BREAKPOINT}px)`;

type BrowserWindowWithOptionalMatchMedia = {
  matchMedia?: Window["matchMedia"];
};

const getBrowserWindow = (): BrowserWindowWithOptionalMatchMedia | undefined =>
  (globalThis as { window?: BrowserWindowWithOptionalMatchMedia }).window;

const getDesktopViewportSnapshot = (): boolean => {
  return (
    getBrowserWindow()?.matchMedia?.(DESKTOP_VIEWPORT_QUERY).matches ?? false
  );
};

const subscribeDesktopViewport = (onStoreChange: () => void): (() => void) => {
  const mediaQuery = getBrowserWindow()?.matchMedia?.(DESKTOP_VIEWPORT_QUERY);

  if (mediaQuery === undefined) {
    return () => undefined;
  }

  mediaQuery.addEventListener("change", onStoreChange);
  return () => mediaQuery.removeEventListener("change", onStoreChange);
};

const useCanMountQuickDirectMessages = (): boolean => {
  const { connectedProfile, showWaves } = useAuth();
  const { isApp, isMobileDevice } = useDeviceInfo();
  const isTransferModeActive = useIsTransferModeActive();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isDesktopViewport = useSyncExternalStore(
    subscribeDesktopViewport,
    getDesktopViewportSnapshot,
    () => false
  );
  const isCreatingWave = isCreateWaveSurface({
    pathname,
    createParam: searchParams.get(CREATE_WAVE_QUERY_PARAM),
  });

  // Encrypted chats have their own composer at the bottom right; the
  // launcher would sit on its Send button, and quick DMs are plaintext.
  const isEncryptedMessages = isEncryptedMessagesPathname(pathname);
  // Quick DMs list only unencrypted DMs: none are left once those are closed.
  const legacyDmsClosed = useLegacyDmClosed();

  return Boolean(
    !legacyDmsClosed &&
    !isApp &&
    !isMobileDevice &&
    !isTransferModeActive &&
    !isCreatingWave &&
    !isEncryptedMessages &&
    isDesktopViewport &&
    connectedProfile?.handle &&
    showWaves
  );
};

function QuickDirectMessagesLauncher() {
  const canMountQuickDirectMessages = useCanMountQuickDirectMessages();

  if (!canMountQuickDirectMessages) {
    return null;
  }

  return <LazyQuickDirectMessages />;
}

// It reads the create-wave query and only mounts for connected desktop users
// in the browser, so its own Suspense boundary lets a prerendered page render
// without it.
export default function QuickDirectMessagesGate() {
  return (
    <Suspense fallback={null}>
      <QuickDirectMessagesLauncher />
    </Suspense>
  );
}
