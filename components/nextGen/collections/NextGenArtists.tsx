"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-gallery";
import { apiUrl } from "@/services/api/api-endpoints";
import { useEffect, useState } from "react";
import type { ApiNextgenCollectionsPage } from "@/generated/models/ApiNextgenCollectionsPage";
import type { NextGenCollection } from "@/entities/INextgen";
import { areEqualAddresses } from "@/helpers/Helpers";
import { fetchUrl } from "@/services/6529api";
import NextGenCollectionArtist from "./collectionParts/NextGenCollectionArtist";

interface ArtistCollections {
  collection: NextGenCollection;
  collections: NextGenCollection[];
}

export default function NextGenArtists() {
  const locale = useBrowserLocale();
  const [artistCollections, setArtistCollections] = useState<
    ArtistCollections[]
  >([]);
  const [artistsLoaded, setArtistsLoaded] = useState(false);
  const [artistsError, setArtistsError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setArtistsLoaded(false);
    setArtistsError(false);
    const url = apiUrl("/api/nextgen/collections");
    void fetchUrl<ApiNextgenCollectionsPage>(url)
      .then((response) => {
        if (cancelled) {
          return;
        }

        setArtistCollections(
          response.data.reduce<ArtistCollections[]>((groups, collection) => {
            const address = collection.artist_address;
            if (
              !groups.some((group) =>
                areEqualAddresses(group.collection.artist_address, address)
              )
            ) {
              const collections = response.data
                .filter(
                  (entry) =>
                    entry.id === collection.id ||
                    areEqualAddresses(entry.artist_address, address)
                )
                .sort((a, b) => a.id - b.id);
              groups.push({
                collection: collections[0] ?? collection,
                collections,
              });
            }
            return groups;
          }, [])
        );
        setArtistsLoaded(true);
      })
      .catch(() => {
        if (!cancelled) {
          setArtistCollections([]);
          setArtistsError(true);
          setArtistsLoaded(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="tw-py-6 sm:tw-py-8">
      <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-3xl">
        {t(locale, "nextgen.navigation.artists")}
      </h1>

      <div className="tw-mt-6 tw-space-y-4" aria-busy={!artistsLoaded}>
        {!artistsLoaded &&
          [0, 1, 2].map((skeleton) => (
            <div
              key={`artist-skeleton-${skeleton}`}
              className="tw-flex tw-gap-5 tw-rounded-xl tw-border tw-border-solid tw-border-white/5 tw-bg-iron-900 tw-p-5"
              aria-hidden="true"
            >
              <div className="tw-h-24 tw-w-24 tw-shrink-0 tw-animate-pulse tw-rounded-lg tw-bg-iron-800 motion-reduce:tw-animate-none" />
              <div className="tw-flex-1 tw-space-y-3 tw-py-2">
                <div className="tw-h-5 tw-w-1/3 tw-animate-pulse tw-rounded-md tw-bg-iron-700 motion-reduce:tw-animate-none" />
                <div className="tw-h-4 tw-w-1/2 tw-animate-pulse tw-rounded-md tw-bg-iron-800 motion-reduce:tw-animate-none" />
                <div className="tw-h-4 tw-w-4/5 tw-animate-pulse tw-rounded-md tw-bg-iron-800 motion-reduce:tw-animate-none" />
              </div>
            </div>
          ))}

        {artistsLoaded &&
          !artistsError &&
          artistCollections.map((artist) => (
            <NextGenCollectionArtist
              key={artist.collection.id}
              collection={artist.collection}
              link_collections={artist.collections}
            />
          ))}

        {artistsError && (
          <div
            role="alert"
            className="tw-rounded-xl tw-border tw-border-solid tw-border-error/40 tw-bg-error/10 tw-px-6 tw-py-12 tw-text-center tw-text-error"
          >
            {t(locale, "nextgenGallery.artistsList.loadError")}
          </div>
        )}

        {artistsLoaded && !artistsError && artistCollections.length === 0 && (
          <div className="tw-rounded-xl tw-border tw-border-dashed tw-border-iron-700 tw-bg-iron-900/50 tw-px-6 tw-py-12 tw-text-center">
            <h2 className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-200">
              {t(locale, "nextgenGallery.artistsList.emptyState")}
            </h2>
          </div>
        )}
      </div>
    </section>
  );
}
