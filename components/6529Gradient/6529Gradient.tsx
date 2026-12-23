"use client";

import "@/i18n/namespaces/art-browse";
import Address from "@/components/address/Address";
import { useAuth } from "@/components/auth/Auth";
import CollectionSortControls from "@/components/collection-page/CollectionSortControls";
import CollectionGridSkeleton from "@/components/collection-page/CollectionGridSkeleton";
import CollectionsDropdown from "@/components/collections-dropdown/CollectionsDropdown";
import CollectEntryLink from "@/components/collect/CollectEntryLink";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import DotLoader from "@/components/dotLoader/DotLoader";
import { LFGButton } from "@/components/lfg-slideshow/LFGSlideshow";
import NFTImage from "@/components/nft-image/NFTImage";
import { apiUrl } from "@/services/api/api-endpoints";
import { GRADIENT_CONTRACT } from "@/constants/constants";
import { useSetTitle } from "@/contexts/TitleContext";
import { SortDirection } from "@/entities/ISort";
import { areEqualAddresses } from "@/helpers/Helpers";
import { formatInteger } from "@/i18n/format";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import { fetchAllPages } from "@/services/6529api";
import {
  type GradientJson,
  type GradientNft,
  toGradientNft,
} from "@/services/api/gradients";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import YouOwnNftBadge from "../you-own-nft-badge/YouOwnNftBadge";

enum Sort {
  ID = "id",
  TDH = "tdh",
}

const GRADIENT_SORT_OPTIONS = [Sort.ID, Sort.TDH] as const;
const GRADIENT_GRID_CLASS =
  "tw-grid tw-grid-cols-2 tw-gap-3 tw-pt-2 sm:tw-grid-cols-3 sm:tw-gap-4 lg:tw-grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] xl:tw-gap-5";
const GRADIENT_SORT_LABELS = {
  [Sort.ID]: "artBrowse.sorting.tokenId",
  [Sort.TDH]: "theMemes.sort.tdh",
} satisfies Record<Sort, MessageKey>;

export default function GradientsComponent() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "titleContext.routes.gradient"));

  const router = useRouter();
  const searchParams = useSearchParams();
  const { connectedProfile } = useAuth();
  const wallets = connectedProfile?.wallets?.map((w) => w.wallet) ?? [];

  const [nftsRaw, setNftsRaw] = useState<GradientNft[]>([]);
  const [nfts, setNfts] = useState<GradientNft[]>([]);
  const [nftsLoaded, setNftsLoaded] = useState(false);
  const [sortDir, setSortDir] = useState<SortDirection>(SortDirection.ASC);
  const [sort, setSort] = useState<Sort>(Sort.ID);

  useEffect(() => {
    const rawSort = searchParams.get("sort")?.toLowerCase() as Sort | undefined;
    const nextSort = rawSort === Sort.TDH ? Sort.TDH : Sort.ID;

    const rawSortDir = searchParams.get("sort_dir")?.toUpperCase() as
      | SortDirection
      | undefined;
    const nextSortDir =
      rawSortDir === SortDirection.DESC
        ? SortDirection.DESC
        : SortDirection.ASC;

    setSort((current) => (current === nextSort ? current : nextSort));
    setSortDir((current) => (current === nextSortDir ? current : nextSortDir));
  }, [searchParams]);

  useEffect(() => {
    let isMounted = true;

    const url = apiUrl("/api/nfts/gradients?page_size=101");
    fetchAllPages<GradientJson>(url)
      .then((raw) => {
        if (!isMounted) {
          return;
        }
        setNftsRaw(raw.map(toGradientNft));
      })
      .catch(() => {
        if (!isMounted) {
          return;
        }
        setNftsRaw([]);
      })
      .finally(() => {
        if (isMounted) {
          setNftsLoaded(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set("sort", sort.toLowerCase());
    params.set("sort_dir", sortDir.toLowerCase());

    router.replace(`/6529-gradient?${params.toString()}`, {
      scroll: false,
    });
  }, [router, sort, sortDir]);

  useEffect(() => {
    if (!nftsLoaded) return;

    const sorted = [...nftsRaw];

    if (sort === Sort.ID) {
      sorted.sort((a, b) =>
        sortDir === SortDirection.ASC ? a.id - b.id : b.id - a.id
      );
    } else if (sort === Sort.TDH) {
      sorted.sort((a, b) =>
        sortDir === SortDirection.ASC
          ? b.boosted_tdh - a.boosted_tdh
          : a.boosted_tdh - b.boosted_tdh
      );
    }

    setNfts(sorted);
  }, [nftsLoaded, nftsRaw, sort, sortDir]);

  function printNft(nft: GradientNft) {
    const owner = nft.owner;
    const ownsNft =
      owner !== undefined &&
      owner !== null &&
      wallets.some((wallet) => areEqualAddresses(wallet, owner));

    return (
      <Link
        key={`${nft.contract}-${nft.id}`}
        href={`/6529-gradient/${nft.id}`}
        className="tw-group tw-block tw-min-w-0 tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-text-iron-100 tw-no-underline tw-transition tw-duration-200 hover:tw-border-white/20 hover:tw-bg-iron-900/50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      >
        <div className="tw-bg-iron-900">
          <NFTImage
            nft={nft}
            animation={false}
            height={300}
            showBalance={false}
            showThumbnail={true}
          />
        </div>
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-items-center tw-px-2 tw-pb-4 tw-pt-4 tw-text-center md:tw-px-4">
          <div className="tw-w-full tw-max-w-full tw-text-center tw-text-md tw-font-semibold tw-leading-snug tw-text-iron-50">
            {nft.name}
          </div>
          <div className="tw-mt-2 tw-flex tw-w-full tw-min-w-0 tw-items-center tw-justify-center tw-gap-2 tw-text-center tw-text-xs tw-leading-5 tw-text-iron-400">
            {owner !== undefined && owner !== null && owner.length > 0 && (
              <Address
                wallets={[owner as `0x${string}`]}
                display={nft.owner_display ?? undefined}
                hideCopy={true}
                disableLink={true}
              />
            )}
            {ownsNft && <YouOwnNftBadge />}
          </div>
          <div className="tw-mt-2 tw-min-h-5 tw-w-full tw-text-center tw-text-xs tw-leading-5">
            <span className="tw-text-iron-400">
              {tRich<ReactNode>(locale, "theMemes.card.metric.tdh", {
                value: (
                  <span key="tdh" className="tw-font-semibold tw-text-iron-200">
                    {formatInteger(locale, Math.round(nft.boosted_tdh))}
                  </span>
                ),
              })}
            </span>
            <span aria-hidden="true" className="tw-text-iron-600">
              {" "}
              |{" "}
            </span>
            <span className="tw-text-iron-400">
              {tRich<ReactNode>(locale, "artBrowse.gradient.rank", {
                rank: (
                  <span
                    key="rank"
                    className="tw-font-semibold tw-text-iron-200"
                  >
                    {formatInteger(locale, nft.tdh_rank)}/
                    {formatInteger(locale, nfts.length)}
                  </span>
                ),
              })}
            </span>
          </div>
        </div>
      </Link>
    );
  }

  function printNfts() {
    return (
      <div className={GRADIENT_GRID_CLASS}>
        {nfts.map((nft) => printNft(nft))}
      </div>
    );
  }

  return (
    <div className="tailwind-scope tw-min-h-[calc(100vh-100px)] tw-border tw-border-y-0 tw-border-l-0 tw-border-solid tw-border-iron-800 tw-bg-[#0D0D0F] tw-pb-5 tw-text-white">
      <div className="tw-mx-auto tw-w-full tw-max-w-[1400px] tw-px-4 tw-py-6 md:tw-px-6 md:tw-py-10 lg:tw-px-8">
        <header className="tw-pb-5">
          <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
            <div className="tw-flex tw-w-full tw-min-w-0 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-4 tw-gap-y-2 max-sm:tw-grid max-sm:tw-grid-cols-[minmax(0,1fr)_auto] max-sm:tw-gap-x-2 max-sm:tw-gap-y-0 max-[390px]:tw-grid-cols-1 sm:tw-w-auto sm:tw-justify-start">
              <div className="tw-min-w-0 min-[1200px]:tw-hidden">
                <CollectionsDropdown activePage="gradient" variant="title" />
              </div>
              <h1 className="tw-m-0 tw-hidden tw-text-xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-200 sm:tw-text-2xl md:tw-text-3xl min-[1200px]:tw-block">
                6529 Gradient
              </h1>
              <LFGButton
                contract={GRADIENT_CONTRACT}
                className="max-sm:tw-col-start-2 max-sm:tw-row-span-2 max-sm:tw-row-start-1 max-sm:tw-h-9 max-sm:tw-text-[13px] max-[390px]:tw-col-start-1 max-[390px]:tw-row-span-1 max-[390px]:tw-row-start-3 max-[390px]:tw-mt-2 max-[390px]:tw-justify-self-start"
              />
              <CollectEntryLink
                collection="gradients"
                intent="full_set"
                definitionId="gradients"
                locale={locale}
                complete
                className="max-sm:tw-col-start-1 max-sm:tw-row-start-2 max-sm:tw-min-h-10 max-sm:tw-px-0 max-sm:tw-text-[13px] max-sm:tw-text-iron-400 max-sm:[&>svg]:tw-size-3"
              />
            </div>
          </div>
        </header>
        <CollectionSortControls
          ariaLabel={t(locale, "artBrowse.sorting.gradientLabel")}
          sortDirection={sortDir}
          setSortDirection={setSortDir}
          currentSort={sort}
          sortOptions={GRADIENT_SORT_OPTIONS}
          setSort={setSort}
          getSortLabel={(sortOption) =>
            t(locale, GRADIENT_SORT_LABELS[sortOption])
          }
        />
        {nftsLoaded ? (
          printNfts()
        ) : (
          <>
            <div role="status" className="tw-sr-only">
              {t(locale, "navigation.primary.loading.collections")}{" "}
              <DotLoader />
            </div>
            <CollectionGridSkeleton className={GRADIENT_GRID_CLASS} />
          </>
        )}
      </div>
    </div>
  );
}
