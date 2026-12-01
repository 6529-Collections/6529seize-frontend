import {
  getAppMetadata,
  getCollectionSocialCardImagePath,
  getLargeSocialCardMetadata,
} from "@/components/providers/metadata";
import type { ApiNextgenCollection } from "@/generated/models/ApiNextgenCollection";
import type { ApiNextgenFeaturedCollectionResponse } from "@/generated/models/ApiNextgenFeaturedCollectionResponse";
import { getAppCommonHeaders } from "@/helpers/server.app.helpers";
import JsonLdScript from "@/lib/structured-data/json-ld";
import { buildNextgenLandingPageJsonLd } from "@/lib/structured-data/nextgen";
import { commonApiFetch } from "@/services/api/common-api";
import type { Metadata } from "next";
import { getNextgenTitle } from "../title-utils";
import NextGenPageClient from "./NextGenPageClient";
import { getNextGenView } from "./view-utils";

function isFeaturedCollection(value: unknown): value is ApiNextgenCollection {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number"
  );
}

async function fetchFeaturedNextGenCollection(
  headers: Record<string, string>
): Promise<ApiNextgenCollection | null> {
  const featured = await commonApiFetch<ApiNextgenFeaturedCollectionResponse>({
    endpoint: `nextgen/featured`,
    headers: headers,
  });
  return isFeaturedCollection(featured) ? featured : null;
}

export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ view?: string[] | undefined }>;
}): Promise<Metadata> {
  const { view } = await params;
  const nextgenView = getNextGenView(view?.[0] ?? "");
  const title = getNextgenTitle(nextgenView, "NextGen");
  const options =
    view === undefined || view.length === 0
      ? { canonicalPath: "/nextgen" as const }
      : undefined;

  return getAppMetadata(
    getLargeSocialCardMetadata({
      title,
      description: "Generative art collections from 6529",
      ogImage: getCollectionSocialCardImagePath("nextgen", {
        view: nextgenView,
      }),
      ogImageAlt: `${title} social card`,
    }),
    options
  );
}

export default async function NextGenPage({
  params,
}: {
  readonly params: Promise<{ view?: string[] | undefined }>;
}) {
  const headers = await getAppCommonHeaders();
  const featuredCollection = await fetchFeaturedNextGenCollection(headers);

  const { view } = await params;
  const nextgenView = getNextGenView(view?.[0] ?? "");

  return (
    <>
      <JsonLdScript
        data={buildNextgenLandingPageJsonLd({ featuredCollection })}
      />
      <NextGenPageClient
        featuredCollection={featuredCollection}
        initialView={nextgenView}
      />
    </>
  );
}
