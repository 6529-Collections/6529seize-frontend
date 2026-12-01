import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProvenanceTermsMarkdown from "@/components/provenance/terms/ProvenanceTermsMarkdown";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-terms";
import { loadTermPage } from "@/lib/provenance-terms/load.server";
import {
  PROVENANCE_TERMS_SOURCE,
  termPagePath,
} from "@/lib/provenance-terms/source";

// The pages that define the 6529 Provenance profile's terms. The Linked Art IDs the provenance
// toolkit writes, such as /provenance/terms/families/PRV_ENTITY.md#kind-work, resolve here. Each
// page is read from IPFS and checked against its SHA-256 before it is shown.

interface ProvenanceTermsPageProps {
  readonly params: Promise<{ path?: string[] }>;
}

const pageName = (page: string): string =>
  page === "README.md"
    ? t(DEFAULT_LOCALE, "provenance.terms.name")
    : (page.split("/").pop() ?? page).replace(/\.md$/u, "");

export async function generateMetadata({
  params,
}: ProvenanceTermsPageProps): Promise<Metadata> {
  const page = termPagePath((await params).path);
  if (page === null) notFound();
  return getAppMetadata({
    title:
      page === "README.md"
        ? t(DEFAULT_LOCALE, "provenance.terms.name")
        : t(DEFAULT_LOCALE, "provenance.terms.title", { page: pageName(page) }),
    description: t(DEFAULT_LOCALE, "provenance.terms.description"),
  });
}

export default async function ProvenanceTermsPage({
  params,
}: ProvenanceTermsPageProps) {
  const page = termPagePath((await params).path);
  if (page === null) notFound();
  const loaded = await loadTermPage(page);
  return (
    <article className="tw-mx-auto tw-flex tw-w-full tw-max-w-4xl tw-flex-col tw-gap-6 tw-px-4 tw-py-10 tw-text-iron-200 sm:tw-px-6">
      <p className="tw-text-xs tw-font-semibold tw-uppercase tw-leading-4 tw-text-iron-400">
        <Link
          href="/provenance/terms"
          className="tw-text-iron-400 tw-no-underline hover:tw-text-iron-200"
        >
          {t(DEFAULT_LOCALE, "provenance.terms.name")}
        </Link>
      </p>
      {loaded.status === "ready" ? (
        <ProvenanceTermsMarkdown markdown={loaded.markdown} page={page} />
      ) : (
        <>
          <h1 className="tw-mb-0 tw-mt-2 tw-text-3xl tw-font-semibold tw-leading-tight tw-text-iron-50">
            {pageName(page)}
          </h1>
          <p className="tw-leading-7 tw-text-iron-300">
            {t(
              DEFAULT_LOCALE,
              loaded.status === "mismatch"
                ? "provenance.terms.mismatch"
                : "provenance.terms.unavailable"
            )}
          </p>
        </>
      )}
      <p className="tw-border-t tw-border-iron-800 tw-pt-4 tw-text-xs tw-leading-5 tw-text-iron-500">
        {t(DEFAULT_LOCALE, "provenance.terms.source", {
          cid: PROVENANCE_TERMS_SOURCE.cid,
          version: PROVENANCE_TERMS_SOURCE.toolkitVersion,
        })}
      </p>
    </article>
  );
}
