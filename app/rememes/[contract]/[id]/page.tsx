import { LocalizedRoute } from "@/components/i18n/LocalizedRoute";
import {
  getAppMetadata,
  getLargeSocialCardMetadata,
  getNftSocialCardImagePath,
} from "@/components/providers/metadata";
import RememePage from "@/components/rememes/RememePage";
import {
  getRememesRouteLocale,
  getRememeDetailCanonicalPath,
  type RememesSearchParams,
} from "@/components/rememes/rememesRouteParams";
import { formatAddress } from "@/helpers/Helpers";
import { getAppCommonHeaders } from "@/helpers/server.app.helpers";
import { t } from "@/i18n/messages";
import { commonApiFetch } from "@/services/api/common-api";
import styles from "@/styles/Home.module.css";
import type { Rememe, RememesPage } from "@/services/api/rememes";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

type RememeDetailSearchParams = Pick<RememesSearchParams, "locale">;

type RememeRouteProps = {
  readonly params: Promise<{ contract: string; id: string }>;
  readonly searchParams?: Promise<RememeDetailSearchParams>;
};

type RememeLookup =
  | { readonly status: "found"; readonly rememe: Rememe }
  | { readonly status: "missing" }
  | { readonly status: "unavailable" };

// An empty answer means the API does not know this token; a failed request is
// only "unavailable", so the client page can still retry it.
const lookupRememe = cache(
  async (contract: string, id: string): Promise<RememeLookup> => {
    try {
      const headers = await getAppCommonHeaders();
      const response = await commonApiFetch<
        RememesPage | null,
        { contract: string; id: string }
      >({
        endpoint: "rememes",
        headers,
        params: { contract, id },
      });
      const data = response?.data;
      if (!Array.isArray(data)) {
        return { status: "unavailable" };
      }
      const [rememe] = data;
      return rememe === undefined
        ? { status: "missing" }
        : { status: "found", rememe };
    } catch (error) {
      console.error(
        `Failed to load ReMeme metadata for ${contract} #${id}`,
        error
      );
      return { status: "unavailable" };
    }
  }
);

const getNonEmptyText = (
  value: string | null | undefined
): string | undefined => {
  const normalized = value?.trim() ?? "";
  return normalized.length > 0 ? normalized : undefined;
};

const getRememeName = (rememe: Rememe): string | undefined => {
  const metadata = rememe.metadata as { name?: unknown } | null | undefined;
  return typeof metadata?.name === "string"
    ? getNonEmptyText(metadata.name)
    : undefined;
};

async function getRouteLocale(searchParams: RememeRouteProps["searchParams"]) {
  return getRememesRouteLocale(searchParams ? await searchParams : {});
}

export default async function ReMeme({
  params,
  searchParams,
}: RememeRouteProps) {
  const { contract, id } = await params;
  const resolvedSearchParams = (await searchParams) ?? {};
  const locale = getRememesRouteLocale(resolvedSearchParams);
  if ((await lookupRememe(contract, id)).status === "missing") notFound();

  return (
    <LocalizedRoute
      requestedLocale={resolvedSearchParams.locale}
      className={styles["main"]}
    >
      <RememePage contract={contract} id={id} locale={locale} />
    </LocalizedRoute>
  );
}

export async function generateMetadata({
  params,
  searchParams,
}: RememeRouteProps): Promise<Metadata> {
  const { contract, id } = await params;
  const locale = await getRouteLocale(searchParams);
  const rememesTitle = t(locale, "rememes.title");
  const lookup = await lookupRememe(contract, id);
  if (lookup.status === "missing") notFound();
  let name = `${formatAddress(contract)} #${id}`;
  const rememe = lookup.status === "found" ? lookup.rememe : undefined;
  if (rememe !== undefined) {
    name = getRememeName(rememe) ?? name;
  }

  return getAppMetadata(
    getLargeSocialCardMetadata({
      title: t(locale, "rememes.detail.documentTitle", { name }),
      description: rememesTitle,
      ogImage: getNftSocialCardImagePath({ contract, id }),
      ogImageAlt: `${name} ReMeme social card`,
    }),
    { canonicalPath: getRememeDetailCanonicalPath({ contract, id, locale }) }
  );
}
