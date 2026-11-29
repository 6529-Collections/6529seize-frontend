import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { getMuseumOnchainFixtureRoot } from "@/config/museumPublicationEnv.server";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { onchainMuseumMetadata } from "./_components/metadata";
import styles from "./_components/OnchainLayout.module.css";
import { OnchainFrame } from "./_components/OnchainParts";

// An unlinked test of the Museum read from the Sepolia ProvenanceRegistry. It
// stays out of search, the sitemap and site navigation until it replaces
// /museum/network.
export const metadata: Metadata = onchainMuseumMetadata(
  t(DEFAULT_LOCALE, "museum.onchain.title"),
  t(DEFAULT_LOCALE, "museum.onchain.description")
);

export default async function OnchainMuseumLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  await connection();
  return (
    <div className={styles["root"]}>
      {/* Shown only where the site's rail gives way to the reading column. */}
      <nav
        aria-label={t(DEFAULT_LOCALE, "museum.onchain.layout.siteNav")}
        className={`${styles["siteLink"] ?? ""} tailwind-scope tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-bg-black tw-px-4 tw-py-2`}
      >
        <Link
          href="/"
          className="hover:tw-text-primary-200 tw-inline-flex tw-min-h-11 tw-items-center tw-text-sm tw-text-primary-300 tw-no-underline hover:tw-underline focus-visible:tw-rounded-sm focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        >
          {t(DEFAULT_LOCALE, "museum.onchain.layout.siteHome")}
        </Link>
      </nav>
      <OnchainFrame fixture={getMuseumOnchainFixtureRoot() !== null}>
        {children}
      </OnchainFrame>
    </div>
  );
}
