"use client";

import { contractReference } from "@/components/nft-image/utils/ethereum-source";
import { ContractMetadata } from "@/components/nft-image/ContractMetadata";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/art-browse";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import Address from "@/components/address/Address";
import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import ProfileAvatar, {
  ProfileBadgeSize,
} from "@/components/common/profile/ProfileAvatar";
import NftMarketActivity from "@/components/nft-market-activity/NftMarketActivity";
import MarketDepthPanel from "@/components/nft-market-depth/MarketDepthPanel";
import NFTMarketplaceLinks from "@/components/nft-marketplace-links/NFTMarketplaceLinks";
import CollectDetailActions from "@/components/collect/CollectDetailActions";
import NftNavigation from "@/components/nft-navigation/NftNavigation";
import NftDetailTabSection from "@/components/nft-navigation/NftDetailTabSection";
import { MemePageTabButton } from "@/components/the-memes/MemePageTabButton";
import { TransferSingleActions } from "@/components/nft-transfer/TransferSingle";
import ProfileCollectedReturnLink from "@/components/user/collected/ProfileCollectedReturnLink";
import ArtistProfileHandle from "@/components/the-memes/ArtistProfileHandle";
import { MemePageArtViewer } from "@/components/the-memes/MemePageArtViewer";
import NftArtworkShareButton from "@/components/artwork-share/NftArtworkShareButton";
import {
  MemePageNavigationSkeleton,
  MemePageSkeleton,
  MemePageTitleSkeleton,
} from "@/components/the-memes/MemePageSkeleton";
import YouOwnNftBadge from "@/components/you-own-nft-badge/YouOwnNftBadge";
import { apiUrl } from "@/services/api/api-endpoints";
import { GRADIENT_CONTRACT } from "@/constants/constants";
import { useSetTitle } from "@/contexts/TitleContext";
import { CollectedCollectionType } from "@/entities/IProfile";
import {
  areEqualAddresses,
  printMintDate,
  parseNftDescriptionToHtml,
} from "@/helpers/Helpers";
import {
  getProfileCollectedReturnContext,
  PROFILE_COLLECTED_RETURN_PARAM,
} from "@/helpers/profile-collected-navigation";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useIdentity } from "@/hooks/useIdentity";
import { t } from "@/i18n/messages";
import { fetchUrl } from "@/services/6529api";
import {
  type GradientNft,
  type GradientsPageJson,
  toGradientNft,
} from "@/services/api/gradients";
import { ContractType } from "@/types/enums";
import { ArrowLeftIcon } from "@heroicons/react/20/solid";
import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const GRADIENT_COLLECTION_START_INDEX = 0;
const GRADIENT_COLLECTION_END_INDEX = 100;
const MARKET_TAB_FOCUS = "listings-and-offers";

function formatGradientNumber(
  locale: SupportedLocale,
  value: number,
  decimals = 100
) {
  return formatDecimalString(
    locale,
    String(Math.round(value * decimals) / decimals)
  );
}

function GradientInfoMetric({
  label,
  children,
  valueClassName = "",
}: {
  readonly label: string;
  readonly children: ReactNode;
  readonly valueClassName?: string | undefined;
}) {
  return (
    <div className="tw-min-w-0">
      <div className="tw-mb-1 tw-text-sm tw-font-medium tw-leading-5 tw-text-iron-400 md:tw-mb-2">
        {label}
      </div>
      <div
        className={`tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1.5 tw-text-sm tw-font-semibold tw-leading-5 tw-text-white md:tw-text-iron-100 ${valueClassName}`}
      >
        {children}
      </div>
    </div>
  );
}

function GradientMarketMetric({
  locale,
  label,
  value,
  decimals,
  unit,
}: {
  readonly locale: SupportedLocale;
  readonly label: string;
  readonly value: number;
  readonly decimals?: number | undefined;
  readonly unit?: string | undefined;
}) {
  const formattedValue =
    value > 0 ? formatGradientNumber(locale, value, decimals ?? 1000) : null;

  return (
    <GradientInfoMetric label={label}>
      {formattedValue ?? t(locale, "theMemes.detail.live.market.unavailable")}
      {unit && formattedValue !== null && (
        <span className="tw-ml-1.5 tw-text-sm tw-font-medium tw-leading-none tw-text-iron-400">
          {unit}
        </span>
      )}
    </GradientInfoMetric>
  );
}

function GradientMarketplaceLinks({ nft }: { readonly nft: GradientNft }) {
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-end tw-gap-3">
      <NFTMarketplaceLinks contract={nft.contract} id={nft.id} />
    </div>
  );
}

function GradientMetadataLink({
  metadata,
  url,
  locale,
}: {
  readonly locale: SupportedLocale;
  readonly metadata: unknown;
  readonly url?: string | undefined;
}) {
  const uiLocale = useBrowserLocale();

  const metadataUrl = url?.trim() ?? "";

  if (!metadataUrl) {
    return null;
  }

  if (contractReference(metadataUrl)) {
    return (
      <GradientInfoMetric label={t(uiLocale, "artBrowse.metadata")}>
        <ContractMetadata
          uri={metadataUrl}
          metadata={metadata}
          groupLabel={t(uiLocale, "artBrowse.metadata")}
          label={t(locale, "common.view")}
        />
      </GradientInfoMetric>
    );
  }
  return (
    <GradientInfoMetric label={t(uiLocale, "artBrowse.metadata")}>
      <Link
        href={metadataUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="tw-inline-flex tw-items-center tw-gap-1.5 tw-text-white tw-no-underline hover:tw-text-iron-300"
      >
        <span>{t(locale, "common.view")}</span>
        <ArrowTopRightOnSquareIcon className="tw-h-4 tw-w-4 tw-text-iron-400" />
      </Link>
    </GradientInfoMetric>
  );
}

function GradientOwnerMetric({
  locale,
  owner,
  ownerDisplay,
  isOwner,
}: {
  readonly locale: SupportedLocale;
  readonly owner: string;
  readonly ownerDisplay: string | null;
  readonly isOwner: boolean;
}) {
  const uiLocale3 = useBrowserLocale();

  const identity = getIdentityLookup(ownerDisplay, owner);
  const { profile } = useIdentity({
    handleOrWallet: identity,
    initialProfile: null,
  });
  const avatarLabel = ownerDisplay ?? owner;

  return (
    <GradientInfoMetric
      label={t(locale, "artBrowse.details.ownerLabel")}
      valueClassName="tw-min-w-0 !tw-flex-nowrap"
    >
      <ProfileAvatar
        pfpUrl={profile?.pfp}
        size={ProfileBadgeSize.SMALL}
        alt={t(uiLocale3, "artBrowse.communityAvatarLabel", {
          label: `${avatarLabel}`,
        })}
        fallbackContent={<IdentityAvatarFallback value={avatarLabel} />}
      />
      <span className="tw-min-w-0 tw-whitespace-nowrap [&_*]:tw-whitespace-nowrap">
        <Address
          wallets={[owner as `0x${string}`]}
          display={ownerDisplay ?? undefined}
        />
      </span>
      {isOwner && <YouOwnNftBadge />}
    </GradientInfoMetric>
  );
}

function GradientArtistMetric({
  locale,
  nft,
}: {
  readonly locale: SupportedLocale;
  readonly nft: GradientNft;
}) {
  const uiLocale4 = useBrowserLocale();

  const artistIdentity = getFirstArtistIdentity(nft);
  const { profile } = useIdentity({
    handleOrWallet: artistIdentity,
    initialProfile: null,
  });
  const avatarLabel = artistIdentity ?? nft.artist;

  return (
    <GradientInfoMetric label={t(locale, "memeData.columns.artist")}>
      <ProfileAvatar
        pfpUrl={profile?.pfp}
        size={ProfileBadgeSize.SMALL}
        alt={t(uiLocale4, "artBrowse.communityAvatarLabel", {
          label: `${avatarLabel}`,
        })}
        fallbackContent={<IdentityAvatarFallback value={avatarLabel} />}
      />
      <span className="[&_a:hover]:tw-text-iron-300 [&_a]:tw-text-white">
        <ArtistProfileHandle nft={nft} />
      </span>
    </GradientInfoMetric>
  );
}

function IdentityAvatarFallback({ value }: { readonly value: string }) {
  return (
    <span className="tw-text-[10px] tw-font-semibold tw-uppercase tw-text-iron-400">
      {getInitials(value)}
    </span>
  );
}

function getIdentityLookup(display: string | null, wallet: string): string {
  if (display && !display.includes(" ")) {
    return display;
  }

  return wallet;
}

function getFirstArtistIdentity(nft: GradientNft): string | null {
  return (
    nft.artist_seize_handle
      .split(",")
      .map((handle) => handle.trim())
      .find((handle) => handle.length > 0) ?? null
  );
}

function getInitials(value: string | undefined) {
  if (!value) {
    return "?";
  }

  return value
    .split(/[,\s]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function GradientDetailsPanel({
  locale,
  nft,
  isOwner,
  collectionRank,
  collectionCount,
  showMarketplaceLinks,
}: {
  readonly locale: SupportedLocale;
  readonly nft: GradientNft;
  readonly isOwner: boolean;
  readonly collectionRank: number;
  readonly collectionCount: number;
  readonly showMarketplaceLinks: boolean;
}) {
  const hasCollectionRank = collectionRank > -1 && collectionCount > -1;

  return (
    <div className="tw-w-full">
      <section
        aria-label={t(locale, "artBrowse.details.cardSectionName")}
        className="tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-pb-6 md:tw-pb-8"
      >
        <div className="tw-flex tw-flex-wrap tw-items-start tw-justify-between tw-gap-x-4 tw-gap-y-6 sm:tw-gap-x-8">
          <GradientOwnerMetric
            locale={locale}
            owner={nft.owner}
            ownerDisplay={nft.owner_display}
            isOwner={isOwner}
          />
        </div>
        <div className="tw-mt-6 tw-grid tw-grid-cols-2 tw-gap-x-4 tw-gap-y-6 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6 sm:tw-gap-x-8 md:tw-grid-cols-3 md:tw-gap-x-10">
          <GradientArtistMetric locale={locale} nft={nft} />
          <GradientMetadataLink
            metadata={nft.metadata}
            url={nft.uri}
            locale={locale}
          />
          <GradientInfoMetric label={t(locale, "artBrowse.mintDate")}>
            {printMintDate(nft.mint_date, locale)}
          </GradientInfoMetric>
        </div>
      </section>
      <section className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-py-6 md:tw-py-8">
        <div className="tw-grid tw-grid-cols-2 tw-gap-x-4 tw-gap-y-6 sm:tw-gap-x-8 md:tw-grid-cols-3 md:tw-gap-x-10">
          <GradientInfoMetric label="TDH">
            {formatGradientNumber(locale, nft.boosted_tdh)}
          </GradientInfoMetric>
          <GradientInfoMetric
            label={t(locale, "theMemes.detail.art.fields.unweightedTdh")}
          >
            {formatGradientNumber(locale, nft.tdh__raw)}
          </GradientInfoMetric>
          <GradientInfoMetric
            label={t(locale, "artBrowse.details.gradientRankLabel")}
          >
            {hasCollectionRank
              ? `${formatInteger(locale, collectionRank)}/${formatInteger(locale, collectionCount)}`
              : "..."}
          </GradientInfoMetric>
        </div>
      </section>
      <section className="tw-pt-6 md:tw-pt-8">
        <div className="tw-grid tw-grid-cols-2 tw-gap-x-4 tw-gap-y-6 sm:tw-gap-x-8 md:tw-grid-cols-3 md:tw-gap-x-10">
          <GradientMarketMetric
            locale={locale}
            label={t(locale, "artBrowse.details.tdhRateLabel")}
            value={nft.hodl_rate}
            decimals={100}
          />
          {showMarketplaceLinks && <GradientMarketplaceLinks nft={nft} />}
        </div>
      </section>
    </div>
  );
}

function GradientTransferWidget({ nft }: { readonly nft: GradientNft }) {
  const { isMobileDevice } = useDeviceInfo();

  if (isMobileDevice) {
    return null;
  }

  return (
    <div className="tw-mt-3 tw-w-full sm:tw-w-fit lg:tw-mt-4 sm:[&>div]:tw-w-auto sm:[&_button]:tw-flex-none">
      <TransferSingleActions
        collectionType={CollectedCollectionType.GRADIENTS}
        contractType={ContractType.ERC721}
        contract={GRADIENT_CONTRACT}
        tokenId={nft.id}
        max={1}
        title={nft.name || `6529 Gradient #${nft.id}`}
        thumbUrl={nft.thumbnail}
      />
    </div>
  );
}

function GradientActivitySection({ nft }: { readonly nft: GradientNft }) {
  const locale = useBrowserLocale();
  return (
    <section
      aria-labelledby="gradient-card-activity-heading"
      className="tw-scroll-mt-24"
    >
      <div className="tw-mb-4 tw-flex tw-flex-col tw-items-stretch tw-justify-between tw-gap-3 md:tw-flex-row md:tw-items-center">
        <h3
          id="gradient-card-activity-heading"
          className="tw-mb-0 tw-text-lg tw-font-semibold tw-text-iron-200 md:tw-text-base md:tw-leading-6 md:tw-text-iron-100"
        >
          {t(locale, "nftActivity.cardTitle")}
        </h3>
      </div>
      <NftMarketActivity
        contract={GRADIENT_CONTRACT}
        tokenId={String(nft.id)}
        pageSize={25}
      />
    </section>
  );
}

export default function GradientPageComponent({
  id,
  searchParamsString = "",
}: {
  readonly id: string;
  readonly searchParamsString?: string | undefined;
}) {
  const capacitor = useCapacitor();
  const locale = useBrowserLocale();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const marketActive = searchParams.get("focus") === MARKET_TAB_FOCUS;
  const selectMarketTab = (market: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("focus", market ? MARKET_TAB_FOCUS : "live");
    globalThis.history.replaceState(
      null,
      "",
      `${pathname}?${params.toString()}`
    );
  };
  const returnContext = useMemo(
    () =>
      getProfileCollectedReturnContext(
        new URLSearchParams(searchParamsString).get(
          PROFILE_COLLECTED_RETURN_PARAM
        )
      ),
    [searchParamsString]
  );
  const navigationParams = useMemo(() => {
    const params = new URLSearchParams(
      returnContext
        ? { [PROFILE_COLLECTED_RETURN_PARAM]: returnContext.href }
        : undefined
    );
    if (marketActive) params.set("focus", MARKET_TAB_FOCUS);
    return params;
  }, [returnContext, marketActive]);
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const { address: connectedAddress } = useSeizeConnectContext();
  const { connectedProfile } = useContext(AuthContext);

  useSetTitle(`6529 Gradient #${id}`);

  const [allNfts, setAllNfts] = useState<GradientNft[]>([]);
  const activitySectionRef = useRef<HTMLDivElement | null>(null);
  const [activityNearViewport, setActivityNearViewport] = useState(false);
  const [marketRefreshVersion, setMarketRefreshVersion] = useState(0);
  const refreshMarket = useCallback(() => {
    setMarketRefreshVersion((version) => version + 1);
  }, []);

  const rankedNFTs = useMemo(
    () => [...allNfts].sort((a, b) => (a.tdh_rank > b.tdh_rank ? 1 : -1)),
    [allNfts]
  );
  const parsedId = useMemo(() => Number.parseInt(id, 10), [id]);
  const nft = useMemo(
    () => rankedNFTs.find((rankedNft) => rankedNft.id === parsedId),
    [parsedId, rankedNFTs]
  );
  const collectionCount = allNfts.length;
  const collectionRank = useMemo(() => {
    const rankIndex = rankedNFTs.findIndex(
      (rankedNft) => rankedNft.id === parsedId
    );
    return rankIndex > -1 ? rankIndex + 1 : -1;
  }, [parsedId, rankedNFTs]);
  const isOwner = useMemo(() => {
    if (!nft) {
      return false;
    }

    return (
      connectedProfile?.wallets?.some((wallet) =>
        areEqualAddresses(wallet.wallet, nft.owner)
      ) ?? false
    );
  }, [connectedProfile, nft]);
  const isConnectedAddressOwner = useMemo(() => {
    if (!nft) {
      return false;
    }

    return areEqualAddresses(connectedAddress, nft.owner);
  }, [connectedAddress, nft]);
  const fetchNfts = useCallback(
    async function fetchNftsInner(
      url: string,
      mynfts: GradientNft[],
      signal?: AbortSignal
    ): Promise<void> {
      if (signal?.aborted) {
        return;
      }
      try {
        const response = await fetchUrl<GradientsPageJson>(url, {
          ...(signal !== undefined ? { signal: signal } : {}),
        });
        const combined = [...mynfts, ...response.data.map(toGradientNft)];
        if (response.next) {
          await fetchNftsInner(response.next, combined, signal);
        } else {
          if (signal?.aborted) {
            return;
          }
          const uniqueById = new Map<number, GradientNft>();
          combined.forEach((nftItem) => uniqueById.set(nftItem.id, nftItem));
          setAllNfts(Array.from(uniqueById.values()));
        }
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }
        console.error("Failed to fetch gradient NFTs", error);
        setAllNfts([]);
      }
    },
    [setAllNfts]
  );

  useEffect(() => {
    const abortController = new AbortController();
    const initialUrlNfts = apiUrl("/api/nfts/gradients?&page_size=101");
    fetchNfts(initialUrlNfts, [], abortController.signal);
    return () => abortController.abort();
  }, [fetchNfts]);

  useEffect(() => {
    setActivityNearViewport(false);

    const element = activitySectionRef.current;
    if (!nft || !element) {
      return;
    }

    if (typeof globalThis.IntersectionObserver === "undefined") {
      setActivityNearViewport(true);
      return;
    }

    const observer = new globalThis.IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setActivityNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px 0px" }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [id, nft]);

  return (
    <div
      data-nft-card-page
      className="tailwind-scope tw-min-h-[calc(100vh-100px)] tw-border tw-border-y-0 tw-border-l-0 tw-border-solid tw-border-iron-800 tw-bg-[#0D0D0F] tw-pb-5 tw-text-white"
    >
      <div className="tw-px-4 tw-py-4 md:tw-px-6 md:tw-pb-10 lg:tw-px-8">
        <header className="tw-pb-4">
          <div className="tw-flex tw-flex-col tw-gap-4">
            <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-4 tw-gap-y-2 md:tw-justify-start">
              <ProfileCollectedReturnLink
                locale={locale}
                returnTo={returnContext?.href}
              />
              <div
                className={`tw-mb-0 tw-items-center ${
                  returnContext && !capacitor.isCapacitor
                    ? "tw-hidden md:tw-flex"
                    : "tw-flex"
                }`}
              >
                <Link
                  href="/6529-gradient"
                  className="tw-group -tw-ml-2 tw-inline-flex tw-items-center tw-gap-2 tw-rounded-md tw-px-2 tw-py-2 tw-text-xs tw-font-semibold tw-leading-5 tw-text-iron-300 tw-no-underline tw-transition-colors hover:tw-text-iron-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
                >
                  <ArrowLeftIcon
                    aria-hidden="true"
                    className="tw-h-4 tw-w-4 tw-flex-shrink-0 tw-transition-transform tw-duration-150 group-hover:-tw-translate-x-0.5 motion-reduce:tw-transform-none motion-reduce:tw-transition-none"
                  />
                  6529 Gradient
                </Link>
              </div>
            </div>
            {nft ? (
              <div className="tw-flex tw-min-w-0 tw-items-center tw-justify-between tw-gap-x-4 tw-gap-y-3 md:tw-flex-wrap md:tw-justify-start">
                <div className="tw-order-2 tw-flex tw-shrink-0 tw-justify-end md:tw-order-1">
                  <NftNavigation
                    nftId={nft.id}
                    path="/6529-gradient"
                    startIndex={GRADIENT_COLLECTION_START_INDEX}
                    endIndex={GRADIENT_COLLECTION_END_INDEX}
                    params={navigationParams}
                  />
                </div>
                <div className="tw-order-1 tw-min-w-0 tw-flex-1 md:tw-order-2">
                  <h1 className="tw-m-0 tw-min-w-0 tw-whitespace-normal tw-break-words tw-text-lg tw-font-semibold tw-leading-tight tw-text-iron-100 sm:tw-text-2xl md:tw-truncate">
                    {nft.name}
                  </h1>
                </div>
              </div>
            ) : (
              <div className="tw-flex tw-min-w-0 tw-items-center tw-justify-between tw-gap-x-4 tw-gap-y-3 md:tw-flex-wrap md:tw-justify-start">
                <div className="tw-order-2 tw-flex tw-shrink-0 tw-justify-end md:tw-order-1">
                  <MemePageNavigationSkeleton />
                </div>
                <div className="tw-order-1 tw-min-w-0 tw-flex-1 md:tw-order-2">
                  <MemePageTitleSkeleton />
                </div>
              </div>
            )}
          </div>
        </header>
        {nft ? (
          <>
            <div className="tw-mb-6 tw-grid tw-grid-cols-1 tw-gap-x-10 lg:tw-grid-cols-[minmax(0,11fr)_minmax(0,9fr)] xl:tw-gap-x-16">
              <div className="tw-relative lg:tw-flex lg:tw-flex-col lg:tw-self-stretch">
                <div className="tw-relative tw-flex tw-min-w-0 tw-items-center tw-pb-5 tw-pt-2 lg:tw-flex-1">
                  <MemePageArtViewer
                    key={`${nft.contract}-${nft.id}`}
                    nft={nft}
                    showBalance={false}
                    locale={locale}
                    actions={
                      <NftArtworkShareButton nft={nft} kind="gradient" />
                    }
                  />
                </div>
                <CollectDetailActions
                  desktopCard
                  collection="gradients"
                  tokenId={String(nft.id)}
                  title={nft.name}
                  locale={locale}
                  onMarketChange={refreshMarket}
                />
                {isConnectedAddressOwner && (
                  <GradientTransferWidget nft={nft} />
                )}
              </div>
              <div className="tw-pt-6 md:tw-pt-8 lg:tw-pt-2">
                <GradientDetailsPanel
                  locale={locale}
                  nft={nft}
                  isOwner={isOwner}
                  collectionRank={collectionRank}
                  collectionCount={collectionCount}
                  showMarketplaceLinks={!hideNftPurchasing}
                />
              </div>
            </div>
            <NftDetailTabSection
              activeFocus={marketActive ? MARKET_TAB_FOCUS : "live"}
              locale={locale}
              navigation={
                <nav
                  aria-label={t(locale, "theMemes.detail.tabs.overview")}
                  className="tw-mb-6 tw-flex tw-gap-x-6 tw-overflow-x-auto md:tw-w-full md:tw-border-x-0 md:tw-border-b md:tw-border-t-0 md:tw-border-solid md:tw-border-white/10 md:[&>button]:-tw-mb-px"
                >
                  <MemePageTabButton
                    title={t(locale, "theMemes.detail.tabs.overview")}
                    isActive={!marketActive}
                    onClick={() => selectMarketTab(false)}
                  />
                  <MemePageTabButton
                    title={t(locale, "marketDepth.disclosure")}
                    isActive={marketActive}
                    onClick={() => selectMarketTab(true)}
                  />
                </nav>
              }
            >
              <div hidden={marketActive}>
                {nft.description && (
                  <div
                    className="tw-max-w-4xl tw-pb-6 tw-text-base tw-text-iron-300"
                    dangerouslySetInnerHTML={{
                      __html: parseNftDescriptionToHtml(nft.description),
                    }}
                  />
                )}
                <div ref={activitySectionRef} className="tw-min-h-px">
                  {activityNearViewport && (
                    <GradientActivitySection nft={nft} />
                  )}
                </div>
              </div>
              <MarketDepthPanel
                focusedOrderHash={searchParams.get("order")}
                contract={GRADIENT_CONTRACT}
                tokenId={nft.id}
                refreshKey={marketRefreshVersion}
                locale={locale}
                embedded
                active={marketActive}
                onReveal={() => selectMarketTab(true)}
              />
            </NftDetailTabSection>
          </>
        ) : (
          <MemePageSkeleton />
        )}
      </div>
    </div>
  );
}
