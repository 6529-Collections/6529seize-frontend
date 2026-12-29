import { AlexandriaIntroduction } from "./alexandria/Introduction";
import { museumText } from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import { connection } from "next/server";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { TEXT_LINK } from "./_home/homeFormat";
import { heroWorks, visitOrder } from "./_home/homeModel";
import {
  HomeArtists,
  HomeDecisions,
  HomeFigures,
  HomeHero,
} from "./_home/HomeSections";
import { HomeProvenance } from "./_home/HomeProvenance";
import { HomeLoop } from "./_home/HomeLoop";
import { loopStories, loopWays, openingStory } from "./_home/loopModel";
import { MUSEUM_WAVE_URL } from "./about/AboutPractical";

const locale = DEFAULT_LOCALE;
const MUSEUM_NAME = t(locale, "museum.catalogue.home.title");
const DESCRIPTION = t(locale, "museum.catalogue.home.metaDescription");

export const metadata: Metadata = {
  ...museumMetadata({
    title: MUSEUM_NAME,
    description: DESCRIPTION,
    path: museumRoutes.home,
  }),
  // The home page's title is the Museum's name alone.
  title: { absolute: MUSEUM_NAME },
};

function museumJsonLd(): Record<string, unknown> {
  const url = new URL(museumRoutes.home, publicEnv.BASE_ENDPOINT).toString();
  return {
    "@context": "https://schema.org",
    "@type": "Museum",
    "@id": `${url}#museum`,
    name: MUSEUM_NAME,
    description: DESCRIPTION,
    url,
  };
}

function HomeUnavailable() {
  return (
    <section aria-labelledby="museum-home-title" className="tw-max-w-2xl">
      <h1
        id="museum-home-title"
        className="tw-m-0 tw-text-4xl tw-font-semibold tw-leading-[1.02] tw-tracking-[-0.02em] tw-text-iron-50 sm:tw-text-5xl"
      >
        {museumText("museum.catalogue.home.title")}
      </h1>
      <p className="tw-m-0 tw-mt-5 tw-text-lg tw-leading-8 tw-text-iron-300">
        {museumText("museum.catalogue.home.unavailable")}{" "}
        {/* A full reload asks the registry again. */}
        <a href={museumRoutes.home} className={TEXT_LINK}>
          {museumText("museum.catalogue.home.retry")}
        </a>
      </p>
    </section>
  );
}

export default async function MuseumNetworkHomePage() {
  await connection();
  const state = await getCatalogue();
  if (state.status !== "ready") return <HomeUnavailable />;
  const { catalogue } = state;
  // Drawn for each request: the page renders at request time and is not
  // cached, so each visit opens on a different work.
  const heroOrder = visitOrder(heroWorks(catalogue.works), Math.random);
  const stories = loopStories(catalogue, Math.random);
  // The tour opens on another work than the slideshow above it.
  const opening = openingStory(stories, Math.random, heroOrder[0]?.id ?? null);
  return (
    <div className="tw-min-w-0 tw-space-y-20 sm:tw-space-y-28">
      <HomeHero works={heroOrder} />
      {opening === null ? null : (
        <HomeLoop
          stories={stories}
          ways={loopWays(stories)}
          openingId={opening.id}
          safe={catalogue.source.custodyAccount}
          registry={catalogue.source.registryAddress}
          aboutHref={museumRoutes.about}
          waveHref={MUSEUM_WAVE_URL}
          signersHref={museumRoutes.aboutSigners}
        />
      )}
      <HomeArtists artists={catalogue.artists} />
      <AlexandriaIntroduction />
      <HomeProvenance
        source={catalogue.source}
        statements={catalogue.statements}
        acquisitions={catalogue.acquisitions}
      />
      <HomeDecisions decisions={catalogue.decisions} />
      <HomeFigures catalogue={catalogue} />
      {/* Last, so the spacing between sections leaves no gap above the hero. */}
      <JsonLd data={museumJsonLd()} />
    </div>
  );
}
