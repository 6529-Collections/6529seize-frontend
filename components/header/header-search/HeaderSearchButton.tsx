"use client";

import {
  EllipsisVerticalIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import { CompactMenu, type CompactMenuItem } from "@/components/compact-menu";
import CompactMenuMobileBottomSheet from "@/components/compact-menu/CompactMenuMobileBottomSheet";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useKey } from "react-use";
import IconButton from "@/components/utils/button/IconButton";

import LazyWaveDropsSearchModal, {
  preloadWaveDropsSearchModal,
  useWaveDropsSearchModalEarlyPreload,
} from "@/components/waves/drops/search/LazyWaveDropsSearchModal";
import { usePhoneNavigationScreenActive } from "@/contexts/PhoneNavigationScreenContext";
import { useWaveChatScrollOptional } from "@/contexts/wave/WaveChatScrollContext";
import type { ApiWave } from "@/generated/models/ApiWave";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { useSiteSearchRequest } from "@/hooks/useSiteSearchRequest";
import type { MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t } from "@/i18n/messages";

import LazyHeaderSearchModal, {
  preloadHeaderSearchModal,
  useHeaderSearchModalEarlyPreload,
} from "./LazyHeaderSearchModal";

interface HeaderSearchTrigger {
  readonly label: string;
  readonly lang: MessageLocale;
  readonly open: () => void;
}

interface HeaderSearchButtonProps {
  readonly wave: ApiWave | null;
  readonly additionalMenuItems?: readonly CompactMenuItem[] | undefined;
  readonly morePresentation?: "dropdown" | "sheet";
  readonly renderTrigger?:
    | ((trigger: HeaderSearchTrigger) => ReactNode)
    | undefined;
}

type OpenSearch = "site" | "wave" | null;

export default function HeaderSearchButton({
  wave,
  additionalMenuItems,
  morePresentation = "dropdown",
  renderTrigger,
}: HeaderSearchButtonProps) {
  const screenActive = usePhoneNavigationScreenActive();
  const [openSearch, setOpenSearch] = useState<OpenSearch>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const router = useRouter();
  const pathname = usePathname();
  const waveChatScroll = useWaveChatScrollOptional();
  const locale = useBrowserLocale();
  const searchLocale = useBrowserLocale("headerSearch");
  const hasHydrated = useHasHydrated();
  const { isApp } = useDeviceInfo();
  const isNativeWavesDirectory =
    isApp && wave === null && morePresentation === "sheet";

  useEffect(() => {
    let rafId: number | null = null;
    const isOpen = openSearch !== null;
    if (wasOpenRef.current && !isOpen) {
      rafId = window.requestAnimationFrame(() => {
        rootRef.current
          ?.querySelector("button")
          ?.focus({ preventScroll: true });
      });
    }
    wasOpenRef.current = isOpen;
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [openSearch]);

  const openContextSearch = () => setOpenSearch(wave ? "wave" : "site");
  const closeSearch = () => setOpenSearch(null);
  const hasWave = wave !== null;
  const preloadContextSearch = hasWave
    ? preloadWaveDropsSearchModal
    : preloadHeaderSearchModal;

  // Warm the modal this button opens from the visitor's first interaction (or
  // when idle), so the first open does not wait on the network. The chunk stays
  // out of first-load JS.
  useWaveDropsSearchModalEarlyPreload(hasWave);
  useHeaderSearchModalEarlyPreload(!hasWave);
  const handleSearchShortcut = (event?: KeyboardEvent) => {
    if (!screenActive) return;
    event?.preventDefault();
    openContextSearch();
  };

  useKey(
    (event) =>
      (event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k",
    handleSearchShortcut,
    { event: "keydown" }
  );

  // A site-search request (the desktop app's Ctrl/Cmd+F) opens site search
  // even inside a wave; the button and Ctrl/Cmd+K keep the wave search there.
  useSiteSearchRequest(() => {
    if (!screenActive) return false;
    setOpenSearch("site");
    return true;
  });

  const handleWaveResultSelect = (serialNo: number) => {
    if (!wave) return;
    if (waveChatScroll) {
      waveChatScroll.requestScrollToSerialNo({ waveId: wave.id, serialNo });
    } else {
      const params = new URLSearchParams(window.location.search);
      params.set("serialNo", String(serialNo));
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  };

  const buttonLabel = wave
    ? t(locale, "waves.drops.searchModal.inputLabel", { waveName: wave.name })
    : t(searchLocale, "headerSearch.inputLabel");
  const moreLabel = t(locale, "headerShare.social.more");
  const buttonLanguage = wave
    ? getMessageLocale(locale, "waves.drops.searchModal.inputLabel")
    : getMessageLocale(searchLocale, "headerSearch.inputLabel");
  const sheetItems: CompactMenuItem[] = (additionalMenuItems ?? []).map(
    (item) => {
      if (item.kind === "section" || !item.href) return item;
      const href = item.href;
      return {
        ...item,
        onSelect: () => {
          item.onSelect?.();
          router.push(href);
        },
      };
    }
  );
  return (
    <div
      ref={rootRef}
      className="tailwind-scope tw-flex tw-items-center tw-gap-0.5 tw-self-center"
    >
      {renderTrigger ? (
        renderTrigger({
          label: buttonLabel,
          lang: buttonLanguage,
          open: openContextSearch,
        })
      ) : (
        <IconButton
          type="button"
          size={isNativeWavesDirectory ? 44 : 40}
          variant={isApp ? "contrast" : "secondary"}
          disabled={!hasHydrated}
          lang={buttonLanguage}
          aria-label={buttonLabel}
          title={buttonLabel}
          onClick={openContextSearch}
          onPointerEnter={preloadContextSearch}
          onFocus={preloadContextSearch}
        >
          <MagnifyingGlassIcon
            className="tw-size-5 tw-flex-shrink-0"
            strokeWidth={isApp && !isNativeWavesDirectory ? 2 : 1.5}
          />
        </IconButton>
      )}
      {additionalMenuItems && morePresentation === "sheet" && (
        <CompactMenuMobileBottomSheet
          title={moreLabel}
          ariaLabel={moreLabel}
          disabled={!hasHydrated}
          items={sheetItems}
          trigger={
            <EllipsisVerticalIcon aria-hidden="true" className="tw-size-5" />
          }
          triggerClassName="tw-flex tw-size-11 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-black tw-text-iron-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
        />
      )}
      {additionalMenuItems && morePresentation === "dropdown" && (
        <CompactMenu
          aria-label={t(locale, "headerShare.social.more")}
          disabled={!hasHydrated}
          menuClassName="tailwind-scope"
          menuWidthClassName="tw-w-56 tw-max-w-[calc(100vw-2rem)]"
          itemClassName="tw-no-underline"
          triggerAsChild
          unstyledTrigger
          trigger={
            <button
              type="button"
              disabled={!hasHydrated}
              className="tw-flex tw-size-11 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-black tw-text-iron-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
            >
              <EllipsisVerticalIcon aria-hidden="true" className="tw-size-5" />
            </button>
          }
          items={additionalMenuItems}
        />
      )}

      {wave && (
        <LazyWaveDropsSearchModal
          isOpen={openSearch === "wave"}
          onClose={closeSearch}
          wave={wave}
          onSelectSerialNo={handleWaveResultSelect}
          onSearchAll={() => setOpenSearch("site")}
        />
      )}

      {openSearch === "site" && (
        <LazyHeaderSearchModal onClose={closeSearch} wave={null} />
      )}
    </div>
  );
}
