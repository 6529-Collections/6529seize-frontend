"use client";

import { RootProvider } from "fumadocs-ui/provider/next";
import type { ReactNode } from "react";
import { StaticSearchDialog } from "@/components/search";

export function Provider({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <RootProvider
      // 6529.io is dark-only; the docs match it.
      theme={{ forcedTheme: "dark", defaultTheme: "dark", enableSystem: false }}
      search={{ SearchDialog: StaticSearchDialog }}
    >
      {children}
    </RootProvider>
  );
}
