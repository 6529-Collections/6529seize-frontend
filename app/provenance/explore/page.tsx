import type { Metadata } from "next";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-explorer";
import { initialFromSearchParams } from "@/lib/provenance-site/explorerParams";
import ProvenanceNav from "../_components/ProvenanceNav";
import { H1, LEAD, PAGE } from "../_components/ui";
import RegistryExplorer from "./_components/RegistryExplorer";

export const metadata: Metadata = getAppMetadata(
  {
    title: t(DEFAULT_LOCALE, "provenance.explorer.title"),
    description: t(DEFAULT_LOCALE, "provenance.explorer.description"),
  },
  { canonicalPath: "/provenance/explore" }
);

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
    <div className={PAGE}>
      <ProvenanceNav current="explore" />
      <header className="tw-flex tw-flex-col tw-gap-3">
        <h1 className={H1}>
          {t(DEFAULT_LOCALE, "provenance.explorer.heading")}
        </h1>
        <p className={LEAD}>{t(DEFAULT_LOCALE, "provenance.explorer.intro")}</p>
      </header>
      <RegistryExplorer initial={initial} />
    </div>
  );
}
