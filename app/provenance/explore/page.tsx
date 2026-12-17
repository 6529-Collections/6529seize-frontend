import type { Metadata } from "next";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-explorer";
import { initialFromSearchParams } from "@/lib/provenance-site/explorerParams";
import ProvenanceNav from "../_components/ProvenanceNav";
import { H1 } from "../_components/ui";
import RegistryExplorer from "./_components/RegistryExplorer";

const explorerMetadata = getAppMetadata(
  {
    title: t(DEFAULT_LOCALE, "provenance.explorer.title"),
    description: t(DEFAULT_LOCALE, "provenance.explorer.description"),
  },
  { canonicalPath: "/provenance/explore" }
);

export const metadata: Metadata = {
  ...explorerMetadata,
  alternates: {
    ...explorerMetadata.alternates,
    types: { "application/json": "/provenance/registries.v1.json" },
  },
};

interface ExplorePageProps {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * A reader for any 6529 Provenance registry. The page reads its query parameters on the server and
 * hands plain values to the client, which does every chain and IPFS read in the browser.
 */
export default async function ProvenanceExplorePage({
  searchParams,
}: ExplorePageProps) {
  const initial = initialFromSearchParams(await searchParams);
  return (
    <div className="tailwind-scope tw-mx-auto tw-flex tw-w-full tw-max-w-6xl tw-flex-col tw-gap-5 tw-px-4 tw-pb-16 tw-pt-4 sm:tw-px-6">
      <ProvenanceNav current="explore" />
      <header className="tw-flex tw-flex-col tw-gap-1">
        <h1 className={H1}>
          {t(DEFAULT_LOCALE, "provenance.explorer.heading")}
        </h1>
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          {t(DEFAULT_LOCALE, "provenance.explorer.intro")}
        </p>
      </header>
      <RegistryExplorer initial={initial} />
    </div>
  );
}
