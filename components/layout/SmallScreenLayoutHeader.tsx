"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect } from "react";
import HeaderPlaceholder from "@/components/header/HeaderPlaceholder";
import { AppHeaderMenuActionContext } from "@/components/header/AppHeaderMenuActionContext";
import { useHeaderContext } from "@/contexts/HeaderContext";
import { useLayout } from "../brain/my-stream/layout/LayoutContext";
import MobileAppBanner from "@/components/mobile-app/MobileAppBanner";
import SmallScreenHeader from "./SmallScreenHeader";

const AppHeader = dynamic(() => import("@/components/header/AppHeader"), {
  ssr: false,
  loading: () => <HeaderPlaceholder />,
});

export default function SmallScreenLayoutHeader({
  active = true,
  useMessagesHeader = false,
  onMenuToggle,
  isMenuOpen,
}: {
  readonly active?: boolean;
  readonly useMessagesHeader?: boolean;
  readonly onMenuToggle: () => void;
  readonly isMenuOpen: boolean;
}) {
  const { registerRef } = useLayout();
  const { setHeaderRef } = useHeaderContext();
  const headerWrapperRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!active) return;
      registerRef("header", node);
      setHeaderRef(node);
    },
    [active, registerRef, setHeaderRef]
  );

  useEffect(
    () => () => {
      if (!active) return;
      registerRef("header", null);
      setHeaderRef(null);
    },
    [active, registerRef, setHeaderRef]
  );

  return (
    <div
      ref={headerWrapperRef}
      hidden={!active}
      data-web-small-header="true"
      className="group-has-[[data-encrypted-phone-header]]/encrypted-page:[&>header]:tw-hidden"
    >
      {active && <MobileAppBanner />}
      {active && useMessagesHeader ? (
        <header>
          <AppHeaderMenuActionContext.Provider value={onMenuToggle}>
            <AppHeader />
          </AppHeaderMenuActionContext.Provider>
        </header>
      ) : (
        <SmallScreenHeader
          interactive={active}
          onMenuToggle={onMenuToggle}
          isMenuOpen={isMenuOpen}
        />
      )}
    </div>
  );
}
