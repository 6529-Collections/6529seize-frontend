"use client";

import CommonDropdownItemsMobileWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsMobileWrapper";
import ContentModerationDropActions from "@/components/content-moderation/ContentModerationDropActions";
import ReportDropModal from "@/components/content-moderation/ReportDropModal";
import { isDropCardSurfaceClick } from "@/components/waves/drops/isDropCardSurfaceClick";
import WaveDropMobileMenuCopyLink from "@/components/waves/drops/WaveDropMobileMenuCopyLink";
import WaveDropMobileMenuOpen from "@/components/waves/drops/WaveDropMobileMenuOpen";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import useLongPressInteraction from "@/hooks/useLongPressInteraction";
import { createPortal } from "react-dom";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import React from "react";

// Portal events bubble through the React tree even though the menu is outside the card.
const isClickFromCardDom = (
  event: React.MouseEvent<HTMLDivElement>
): boolean => {
  return event.currentTarget.contains(event.target as Node);
};

export function useWaveWinnerMenu(
  extendedDrop: ExtendedDrop,
  onDropClick: (drop: ExtendedDrop) => void
) {
  const { hasTouchScreen } = useDeviceInfo();
  const [isReportOpen, setIsReportOpen] = React.useState(false);
  const suppressNextClickRef = React.useRef(false);

  const handleInteractionStart = React.useCallback(() => {
    suppressNextClickRef.current = true;
  }, []);

  const handleClickCapture = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!isClickFromCardDom(event) || !suppressNextClickRef.current) {
        return;
      }

      suppressNextClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    []
  );

  const handleMenuClickCapture = React.useCallback(() => {
    suppressNextClickRef.current = false;
  }, []);

  const { isActive, setIsActive, touchHandlers } = useLongPressInteraction({
    hasTouchScreen,
    onInteractionStart: handleInteractionStart,
    preventDefault: false,
  });

  const handleMobileMenuOpenChange = React.useCallback(
    (nextIsActive: boolean) => {
      if (!nextIsActive) {
        suppressNextClickRef.current = false;
      }

      setIsActive(nextIsActive);
    },
    [setIsActive]
  );

  const handleMobileMenuClose = React.useCallback(() => {
    handleMobileMenuOpenChange(false);
  }, [handleMobileMenuOpenChange]);

  const openDrop = React.useCallback(() => {
    onDropClick(extendedDrop);
  }, [extendedDrop, onDropClick]);

  const handleClick = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (isDropCardSurfaceClick(event)) openDrop();
    },
    [openDrop]
  );

  const menu = (
    <>
      {hasTouchScreen &&
        createPortal(
          <CommonDropdownItemsMobileWrapper
            isOpen={isActive}
            setOpen={handleMobileMenuOpenChange}
          >
            <div
              onClickCapture={handleMenuClickCapture}
              className="tw-grid tw-grid-cols-1 tw-gap-y-2"
            >
              <WaveDropMobileMenuOpen
                drop={extendedDrop}
                onOpenChange={handleMobileMenuClose}
              />
              <WaveDropMobileMenuCopyLink
                drop={extendedDrop}
                onCopy={handleMobileMenuClose}
              />
              <ContentModerationDropActions
                drop={extendedDrop}
                mobile
                onReport={() => {
                  handleMobileMenuClose();
                  setIsReportOpen(true);
                }}
              />
            </div>
          </CommonDropdownItemsMobileWrapper>,
          document.body
        )}
      <ReportDropModal
        drop={extendedDrop}
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
      />
    </>
  );

  return {
    hasTouchScreen,
    openDrop,
    handleClick,
    handleClickCapture,
    touchHandlers,
    menu,
  };
}
