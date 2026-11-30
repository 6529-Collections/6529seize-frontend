import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { publicEnv } from "@/config/env";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { museumSitemapEntries } from "@/lib/museum/catalogue/sitemap";

/**
 * `/museum/network/sitemap.xml`, computed at request time from the registry,
 * so a new release appears without a deploy. The site-wide sitemap leaves the
 * Museum out and points crawlers here.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const state = await getCatalogue();
  return museumSitemapEntries(
    publicEnv.BASE_ENDPOINT,
    state.status === "ready" ? state.catalogue : null
  );
}
