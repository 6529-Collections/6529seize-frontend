import type { Metadata } from "next";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-site";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import { RELEASE_LINKS, TOOLKIT_URL } from "@/lib/provenance-deploy/build";
import { explorerQuery } from "@/lib/provenance-site/explorerParams";
import OverviewContent from "./OverviewContent";

const locale = DEFAULT_LOCALE;
const tr = (key: MessageKey, params?: Record<string, string | number>) =>
  t(locale, key, params);

export const metadata: Metadata = getAppMetadata({
  title: tr("provenance.site.overview.title"),
  description: tr("provenance.site.overview.description"),
});

/** The explorer, opened on the registry the Museum's pages read. */
const MUSEUM_REGISTRY_HREF = `/provenance/explore${explorerQuery(
  ONCHAIN_MUSEUM_SOURCE
)}`;

export default function ProvenanceOverviewPage() {
  return (
    <OverviewContent
      registryHref={MUSEUM_REGISTRY_HREF}
      toolkitUrl={TOOLKIT_URL}
      links={{
        repository: RELEASE_LINKS.repository,
        specification: RELEASE_LINKS.specification,
        deployments: RELEASE_LINKS.deployments,
        security: RELEASE_LINKS.security,
      }}
    />
  );
}
