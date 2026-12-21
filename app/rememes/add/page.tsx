import { LocalizedRoute } from "@/components/i18n/LocalizedRoute";
import type { RememesSearchParams } from "@/components/rememes/rememesRouteParams";
import {
  getAppMetadata,
  getCollectionSocialCardImagePath,
  getLargeSocialCardMetadata,
} from "@/components/providers/metadata";
import RememeAddPage from "@/components/rememes/RememeAddPage";
import styles from "@/styles/Home.module.css";
import type { Metadata } from "next";

export default async function ReMemesAddPage({
  searchParams,
}: {
  readonly searchParams?: Promise<RememesSearchParams>;
} = {}) {
  const requestedLocale = (await searchParams)?.locale;
  return (
    <LocalizedRoute
      requestedLocale={requestedLocale}
      className={`${styles["main"] ?? ""} tailwind-scope`}
    >
      <RememeAddPage />
    </LocalizedRoute>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  return getAppMetadata(
    getLargeSocialCardMetadata({
      title: "Add ReMemes | Collections",
      description: "Collections",
      ogImage: getCollectionSocialCardImagePath("rememes", {
        variant: "add",
      }),
      ogImageAlt: "Add ReMeme social card",
    })
  );
}
