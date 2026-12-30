import {
  MuseumLabel,
  MuseumLanguage,
} from "@/components/museum/catalogue/MuseumLanguage";
import { museumText } from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { getAppMetadata } from "@/components/providers/metadata";
import styles from "@/styles/MuseumLayout.module.css";
import { MuseumFooter } from "@/components/museum/catalogue/MuseumFooter";
import { MuseumNav } from "@/components/museum/catalogue/MuseumNav";
import { RevealHashTarget } from "@/components/museum/catalogue/RevealHashTarget";
import { SearchBox } from "@/components/museum/catalogue/SearchBox";
import { FOCUS_RING, PAGE_COLUMN } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { CatalogueSource } from "@/lib/museum/catalogue/types";
import type { RegistryFreeze } from "@/lib/museum/onchain/registry";
import { getRegistryFreeze } from "@/lib/museum/onchain/runtime.server";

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

/** A frozen registry and the successor it names, for the footer; else null. */
async function registryFreeze(): Promise<RegistryFreeze | null> {
  try {
    return await getRegistryFreeze();
  } catch {
    return null;
  }
}

// Keep this layout free of Suspense boundaries: a boundary above the page would
// commit a 200 status before a detail route can answer with a real 404.
export default async function MuseumNetworkLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  await connection();
  const [source, freeze] = await Promise.all([
    catalogueSource(),
    registryFreeze(),
  ]);

  return (
    <MuseumLanguage
      className={`${styles["root"] ?? ""} tailwind-scope tw-min-h-screen tw-min-w-0 tw-overflow-x-clip tw-bg-black tw-text-iron-100 [overflow-wrap:anywhere]`}
    >
      {/* Shown only where the site's rail gives way to the reading column. */}
      <MuseumLabel
        as="nav"
        labelName="siteNavigation"
        className={`${styles["siteLink"] ?? ""} tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-py-1`}
      >
        <Link
          href="/"
          className={`hover:tw-text-primary-200 tw-inline-flex tw-min-h-11 tw-items-center tw-text-sm tw-text-primary-300 tw-no-underline hover:tw-underline ${FOCUS_RING}`}
        >
          {museumText("museum.catalogue.shell.siteHome")}
        </Link>
      </MuseumLabel>
      {/*
        Narrow screens: the name on one row, the navigation under it (two
        rows on a phone), ending in Search, so the page has one search control
        beside the site's own. From lg up the search box stays open. It moves
        below the links when larger type leaves too little room beside them.
      */}
      <header className="tw-relative tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800">
        <div
          className={`${PAGE_COLUMN} tw-grid tw-grid-cols-1 tw-items-center tw-gap-x-4 tw-py-1 lg:tw-flex lg:tw-flex-wrap lg:tw-gap-x-8 lg:tw-gap-y-3 lg:tw-py-5`}
        >
          <div className="tw-contents lg:tw-flex lg:tw-min-w-0 lg:tw-grow lg:tw-basis-96 lg:tw-flex-wrap lg:tw-items-center lg:tw-gap-x-8">
            <Link
              href={museumRoutes.home}
              prefetch={false}
              className={`tw-inline-flex tw-min-h-11 tw-min-w-0 tw-shrink-0 tw-items-center tw-justify-self-start tw-text-base tw-font-semibold tw-tracking-tight tw-text-iron-50 tw-no-underline hover:tw-text-white ${FOCUS_RING}`}
            >
              {museumText("museum.catalogue.shell.name")}
            </Link>
            <MuseumNav className="tw-row-start-2 lg:tw-row-auto lg:tw-grow lg:tw-basis-32" />
          </div>
          <div className="tw-hidden lg:tw-ml-auto lg:tw-flex lg:tw-max-w-full">
            <SearchBox id="museum-search-header" />
          </div>
        </div>
      </header>
      <div className={`${PAGE_COLUMN} tw-py-8 sm:tw-py-12 lg:tw-py-14`}>
        {children}
      </div>
      <MuseumFooter source={source} freeze={freeze} />
      <RevealHashTarget />
    </MuseumLanguage>
  );
}
