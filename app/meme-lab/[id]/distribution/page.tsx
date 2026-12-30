import { LocalizedRoute } from "@/components/i18n/LocalizedRoute";
import styles from "@/styles/Home.module.css";

import DistributionComponent from "@/components/distribution/Distribution";
import {
  getDistributionRouteLocale,
  type DistributionSearchParams,
} from "@/components/distribution/distributionRouteParams";
import {
  getSharedAppServerSideProps,
  MEME_FOCUS,
} from "@/components/the-memes/MemeShared";
import { MEMELAB_CONTRACT } from "@/constants/constants";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveMemeLabRoute } from "../memeLabRouteResolution";

type MemeDistributionPageProps = {
  readonly params: Promise<{ id: string }>;
  readonly searchParams: Promise<DistributionSearchParams>;
};

export default async function MemeDistributionPage({
  params,
  searchParams,
}: MemeDistributionPageProps) {
  const [{ id }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  if ((await resolveMemeLabRoute(id)).kind === "missing") notFound();
  const locale = getDistributionRouteLocale(resolvedSearchParams);

  return (
    <LocalizedRoute
      requestedLocale={resolvedSearchParams.locale}
      className={`${styles["main"] ?? ""} tailwind-scope`}
    >
      <DistributionComponent
        key={id}
        nftId={Number(id)}
        header="Meme Lab"
        contract={MEMELAB_CONTRACT}
        locale={locale}
      />
    </LocalizedRoute>
  );
}

export async function generateMetadata({
  params,
  searchParams,
}: MemeDistributionPageProps): Promise<Metadata> {
  const [{ id }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  const locale = getDistributionRouteLocale(resolvedSearchParams);

  return getSharedAppServerSideProps(
    MEMELAB_CONTRACT,
    id,
    MEME_FOCUS.LIVE,
    true,
    locale
  );
}
