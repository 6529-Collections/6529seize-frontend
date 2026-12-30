"use client";

import {
  useKeepDefaultLocale,
  usePageLanguage,
} from "@/components/i18n/LocalizedRoute";
import { AuthContext } from "@/components/auth/Auth";
import CollectionGridSkeleton from "@/components/collection-page/CollectionGridSkeleton";
import { NftBalancesProvider } from "@/components/nft-image/NftBalancesContext";
import NothingHereYetSummer from "@/components/nothingHereYet/NothingHereYetSummer";
import Button from "@/components/utils/button/Button";
import {
  toMemeLabExtendedData,
  toMemeLabNft,
} from "@/services/api/meme-lab-card";
import { fetchAllMemeLabs } from "@/services/api/meme-labs";
import { MEMELAB_CONTRACT } from "@/constants/constants";
import type { LabExtendedData, LabNFT } from "@/entities/INFT";
import { VolumeType } from "@/entities/INFT";
import type { SortDirection } from "@/entities/ISort";
import { addProtocol } from "@/helpers/Helpers";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/collect";
import { t } from "@/i18n/messages";
import { MemeLabSort } from "@/types/enums";
import { useRouter } from "next/navigation";
import {
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  getInitialRouterValues,
  getMemeLabSortQuery,
  getSortedMemeLabNfts,
} from "./MemeLab";
import MemeLabNftCard from "./MemeLabNftCard";
import MemeLabSortControls from "./MemeLabSortControls";

const MEME_LAB_COLLECTION_SORT_OPTIONS = Object.values(MemeLabSort).filter(
  (sort) =>
    sort !== MemeLabSort.VOLUME &&
    sort !== MemeLabSort.ARTISTS &&
    sort !== MemeLabSort.COLLECTIONS
);

const COLLECTION_GRID_CLASS =
  "tw-grid tw-grid-cols-2 tw-gap-3 tw-pt-2 sm:tw-grid-cols-3 sm:tw-gap-4 lg:tw-grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] xl:tw-gap-5";
const COLLECTION_GRID_LIST_CLASS = `${COLLECTION_GRID_CLASS} tw-m-0 tw-list-none tw-px-0 tw-pb-0`;

// A card's website field may hold several space-separated sites. The header
// renders one link per site, so keep each distinct site once, space-separated.
function getCollectionWebsites(nftMetas: LabExtendedData[]): string {
  const websites = new Set<string>();
  for (const nftMeta of nftMetas) {
    if (!nftMeta.website) {
      continue;
    }
    for (const website of nftMeta.website.split(/\s+/)) {
      if (website) {
        websites.add(website);
      }
    }
  }
  return Array.from(websites).join(" ");
}

export default function LabCollection({
  collectionName,
  initialSort = null,
  initialSortDirection = null,
  locale: linkLocale = DEFAULT_LOCALE,
}: {
  readonly collectionName: string;
  readonly initialSort?: string | null | undefined;
  readonly initialSortDirection?: string | null | undefined;
  readonly locale?: SupportedLocale | undefined;
}) {
  const locale = usePageLanguage(linkLocale);
  const keepDefaultLocale = useKeepDefaultLocale();
  const router = useRouter();
  const { connectedProfile } = useContext(AuthContext);

  const [website, setWebsite] = useState<string>();

  const [loadedCards, setCards] = useState<LabNFT[]>([]);
  const [nftMetas, setNftMetas] = useState<LabExtendedData[]>([]);
  const [nftsLoaded, setNftsLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);

  const initialRouterValues = getInitialRouterValues(
    initialSortDirection,
    initialSort
  );
  const [sortDir, setSortDir] = useState<SortDirection>(
    initialRouterValues.initialSortDir
  );
  const [sort, setSort] = useState<MemeLabSort>(
    initialRouterValues.initialSort
  );
  const [volumeType, setVolumeType] = useState<VolumeType>(VolumeType.HOURS_24);

  useEffect(() => {
    const { initialSortDir, initialSort: parsedInitialSort } =
      getInitialRouterValues(initialSortDirection, initialSort);
    setSortDir(initialSortDir);
    setSort(parsedInitialSort);
    setVolumeType(VolumeType.HOURS_24);
  }, [initialSort, initialSortDirection]);

  function replaceSort(nextSort: MemeLabSort, direction: SortDirection) {
    router.replace(
      getMemeLabSortQuery(nextSort, direction, linkLocale, keepDefaultLocale)
    );
  }

  function selectSort(nextSort: MemeLabSort) {
    setSort(nextSort);
    if (nftsLoaded) {
      replaceSort(nextSort, sortDir);
    }
  }

  function selectSortDirection(direction: SortDirection) {
    setSortDir(direction);
    if (nftsLoaded) {
      replaceSort(sort, direction);
    }
  }

  // A sort chosen while cards are loading must not restart the request.
  const onCollectionLoaded = useEffectEvent(() => {
    replaceSort(sort, sortDir);
  });

  useEffect(() => {
    if (!collectionName) {
      return;
    }
    let cancelled = false;
    async function loadCollection() {
      setLoadFailed(false);
      try {
        const cards = await fetchAllMemeLabs({
          collection: collectionName,
          include_stats: true,
          include_metadata: true,
          include_market_data: true,
        });
        if (cancelled) {
          return;
        }
        const responseNftMetas = cards
          .map(toMemeLabExtendedData)
          .filter((stats) => stats !== undefined);
        setNftMetas(responseNftMetas);
        setCards(cards.map(toMemeLabNft));
        setWebsite(getCollectionWebsites(responseNftMetas));
        setNftsLoaded(true);
      } catch (error) {
        if (cancelled) {
          return;
        }
        console.error("Failed to load Meme Lab collection", error);
        setLoadFailed(true);
        return;
      }
      onCollectionLoaded();
    }

    void loadCollection();

    return () => {
      cancelled = true;
    };
  }, [collectionName, loadAttempt]);

  const nfts = useMemo(() => {
    if (sort === MemeLabSort.ARTISTS || sort === MemeLabSort.COLLECTIONS) {
      return loadedCards;
    }
    return getSortedMemeLabNfts(
      sort,
      sortDir,
      volumeType,
      loadedCards,
      nftMetas
    );
  }, [loadedCards, nftMetas, sort, sortDir, volumeType]);
  const tokenIds = useMemo(() => nfts.map((nft) => nft.id), [nfts]);

  function printNft(nft: LabNFT) {
    return (
      <li key={`${nft.contract}-${nft.id}`} className="tw-min-w-0">
        <MemeLabNftCard
          nft={nft}
          sort={sort}
          nftMetas={nftMetas}
          volumeType={volumeType}
          hasConnectedProfile={connectedProfile !== null}
          locale={locale}
          showArtistMetric={true}
        />
      </li>
    );
  }

  function printNfts() {
    return (
      <ul
        aria-label={t(locale, "memeLab.results.collectionGridLabel", {
          collectionName,
        })}
        className={COLLECTION_GRID_LIST_CLASS}
      >
        {nfts.map(printNft)}
      </ul>
    );
  }

  function printNftsContent() {
    if (loadFailed) {
      return (
        <div
          role="alert"
          className="tw-mt-4 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-p-6"
        >
          <p className="tw-mt-0 tw-text-sm tw-text-iron-300">
            {t(locale, "collect.error.catalog")}
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              resultsRef.current?.focus({ preventScroll: true });
              setLoadAttempt((attempt) => attempt + 1);
            }}
          >
            {t(locale, "collect.retry")}
          </Button>
        </div>
      );
    }

    if (!nftsLoaded) {
      return (
        <>
          <div role="status" className="tw-sr-only">
            {t(locale, "memeLab.loading.fetching")}
          </div>
          <CollectionGridSkeleton className={COLLECTION_GRID_LIST_CLASS} />
        </>
      );
    }

    if (nfts.length === 0) {
      return (
        <div>
          <NothingHereYetSummer />
        </div>
      );
    }

    return printNfts();
  }

  return (
    <NftBalancesProvider
      consolidationKey={connectedProfile?.consolidation_key ?? null}
      contract={MEMELAB_CONTRACT}
      tokenIds={tokenIds}
      enabled={!!connectedProfile}
    >
      <div className="tailwind-scope tw-min-h-[calc(100vh-100px)] tw-bg-[#0D0D0F] tw-pb-5 tw-text-white">
        <div className="tw-mx-auto tw-w-full tw-max-w-[1400px] tw-px-4 tw-py-6 md:tw-px-6 md:tw-py-10 lg:tw-px-8">
          <header className="tw-pb-5">
            <div className="tw-flex tw-flex-col tw-gap-3">
              <h1 className="tw-mb-0 tw-text-xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-200 sm:tw-text-2xl md:tw-text-3xl">
                {t(locale, "memeLab.collections.title")}
              </h1>
              <h2 className="tw-mb-0 tw-text-lg tw-font-semibold tw-leading-6 tw-text-iron-100">
                {collectionName}
              </h2>
              {website !== undefined && website.length > 0 && (
                <div className="tw-flex tw-flex-wrap tw-gap-x-4 tw-gap-y-2">
                  {website
                    .split(" ")
                    .filter((w) => w.length > 0)
                    .map((w) => (
                      <a
                        key={w}
                        href={addProtocol(w)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:tw-text-primary-200 tw-text-sm tw-font-medium tw-text-primary-300 tw-no-underline tw-transition"
                      >
                        {w}
                      </a>
                    ))}
                </div>
              )}
            </div>
          </header>
          <MemeLabSortControls
            ariaLabel={t(locale, "memeLab.sorting.collectionRegionLabel")}
            sortDirection={sortDir}
            setSortDirection={selectSortDirection}
            currentSort={sort}
            sortOptions={MEME_LAB_COLLECTION_SORT_OPTIONS}
            setSort={selectSort}
            setVolumeType={setVolumeType}
            volumeType={volumeType}
            locale={locale}
          />
          <div ref={resultsRef} tabIndex={-1} className="focus:tw-outline-none">
            {printNftsContent()}
          </div>
        </div>
      </div>
    </NftBalancesProvider>
  );
}
