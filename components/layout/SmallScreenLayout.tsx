"use client";

import { useCallback, useState } from "react";
import { SIDEBAR_WIDTHS } from "../../constants/sidebar";
import { SidebarProvider } from "../../hooks/useSidebarState";
import WebSidebar from "./sidebar/WebSidebar";
import SkipToMain from "./SkipToMain";
import SmallScreenLayoutHeader from "./SmallScreenLayoutHeader";
import type { ReactNode } from "react";

interface Props {
  readonly children: ReactNode;
}

export default function SmallScreenLayout({ children }: Props) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const toggleMenu = useCallback(() => {
    setIsMenuOpen((prev) => !prev);
  }, []);

  const closeMenu = useCallback(() => {
    setIsMenuOpen(false);
  }, []);

  return (
    <SidebarProvider>
      <div className="tw-overflow-auto tw-bg-black">
        <SkipToMain targetId="main-content" />
        <SmallScreenLayoutHeader
          onMenuToggle={toggleMenu}
          isMenuOpen={isMenuOpen}
        />

        <div className="tailwind-scope">
          <WebSidebar
            isCollapsed={false}
            onToggle={toggleMenu}
            isMobile={true}
            isOffcanvasOpen={isMenuOpen}
            onCloseOffcanvas={closeMenu}
            sidebarWidth={SIDEBAR_WIDTHS.EXPANDED}
          />
        </div>

        <main
          id="main-content"
          tabIndex={-1}
          className="tw-transition-opacity tw-duration-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-primary-300"
        >
          {children}
        </main>
      </div>
    </SidebarProvider>
  );
}
