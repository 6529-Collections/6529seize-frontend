import { LocalizedRoute } from "@/components/i18n/LocalizedRoute";
import {
  getAppMetadata,
  getCollectionSocialCardImagePath,
  getLargeSocialCardMetadata,
} from "@/components/providers/metadata";
import Rememes from "@/components/rememes/Rememes";
import {
  getInitialRememesMemeId,
  getRememesBrowseQuery,
  getRememesRouteLocale,
  shouldNormalizeRememesMemeId,
  type RememesSearchParams,
} from "@/components/rememes/rememesRouteParams";
import { t } from "@/i18n/messages";
import styles from "@/styles/Home.module.css";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

type RememesPageProps = {
  readonly searchParams?: Promise<RememesSearchParams>;
};

export default async function ReMemesPage({
  searchParams,
}: RememesPageProps = {}) {
  const resolvedSearchParams = (await searchParams) ?? {};
  const locale = getRememesRouteLocale(resolvedSearchParams);
  const initialMemeId = getInitialRememesMemeId(resolvedSearchParams);

  if (shouldNormalizeRememesMemeId(resolvedSearchParams)) {
    const nextQuery = getRememesBrowseQuery({
      locale,
      memeId: initialMemeId,
      searchParams: resolvedSearchParams,
    });
    redirect(nextQuery ? `/rememes?${nextQuery}` : "/rememes");
  }

  return (
    <LocalizedRoute
      requestedLocale={resolvedSearchParams.locale}
      className={styles["main"]}
    >
      <Rememes
        initialMemeId={initialMemeId}
        locale={locale}
        searchParams={resolvedSearchParams}
      />
    </LocalizedRoute>
  );
}

export async function generateMetadata({
  searchParams,
}: RememesPageProps = {}): Promise<Metadata> {
  const locale = getRememesRouteLocale((await searchParams) ?? {});

  return getAppMetadata(
    getLargeSocialCardMetadata({
      title: t(locale, "rememes.documentTitle"),
      description: t(locale, "rememes.description.collections"),
      ogImage: getCollectionSocialCardImagePath("rememes"),
      ogImageAlt: "ReMemes collection social card",
    })
  );
}
