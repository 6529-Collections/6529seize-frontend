import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { getAppMetadata } from "@/components/providers/metadata";
import styles from "@/components/museum/catalogue/MuseumLayout.module.css";
import { MuseumFooter } from "@/components/museum/catalogue/MuseumFooter";
import { MuseumNav } from "@/components/museum/catalogue/MuseumNav";
import { SearchBox } from "@/components/museum/catalogue/SearchBox";
import { FOCUS_RING, PAGE_COLUMN } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { CatalogueSource } from "@/lib/museum/catalogue/types";

// Defaults for every Museum page; each page sets its own title, description
// and canonical address through museumMetadata().
export const metadata: Metadata = getAppMetadata({
  title: t(DEFAULT_LOCALE, "museum.catalogue.shell.name"),
  description: t(DEFAULT_LOCALE, "museum.catalogue.shell.description"),
});

async function catalogueSource(): Promise<CatalogueSource | null> {
  try {
    const state = await getCatalogue();
    return state.status === "ready" ? state.catalogue.source : null;
  } catch {
    // Pages say when the registry cannot be read; the frame still renders.
    return null;
  }
}

// Keep this layout free of Suspense boundaries: a boundary above the page would
// commit a 200 status before a detail route can answer with a real 404.
export default async function MuseumNetworkLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  await connection();
  const source = await catalogueSource();

  return (
    <div
      className={`${styles["root"] ?? ""} tailwind-scope tw-min-h-screen tw-min-w-0 tw-overflow-x-clip tw-bg-black tw-text-iron-100`}
    >
      {/* Shown only where the site's rail gives way to the reading column. */}
      <nav
        aria-label={t(DEFAULT_LOCALE, "museum.catalogue.shell.siteNav")}
        className={`${styles["siteLink"] ?? ""} tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-py-1`}
      >
        <Link
          href="/"
          className={`hover:tw-text-primary-200 tw-inline-flex tw-min-h-11 tw-items-center tw-text-sm tw-text-primary-300 tw-no-underline hover:tw-underline ${FOCUS_RING}`}
        >
          {t(DEFAULT_LOCALE, "museum.catalogue.shell.siteHome")}
        </Link>
      </nav>
      <header className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800">
        <div
          className={`${PAGE_COLUMN} tw-flex tw-flex-col tw-gap-3 tw-py-4 lg:tw-flex-row lg:tw-items-center lg:tw-justify-between lg:tw-gap-8 lg:tw-py-5`}
        >
          <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1 md:tw-flex-row md:tw-items-center md:tw-gap-8">
            <Link
              href={museumRoutes.home}
              prefetch={false}
              className={`tw-inline-flex tw-min-h-11 tw-shrink-0 tw-items-center tw-text-base tw-font-semibold tw-tracking-tight tw-text-iron-50 tw-no-underline hover:tw-text-white ${FOCUS_RING}`}
            >
              {t(DEFAULT_LOCALE, "museum.catalogue.shell.name")}
            </Link>
            <MuseumNav />
          </div>
          <SearchBox id="museum-search-header" />
        </div>
      </header>
      <div className={`${PAGE_COLUMN} tw-py-8 sm:tw-py-12 lg:tw-py-14`}>
        {children}
      </div>
      <MuseumFooter source={source} />
    </div>
  );
}
