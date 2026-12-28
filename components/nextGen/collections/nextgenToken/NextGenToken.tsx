"use client";

import "@/i18n/namespaces/nextgen-gallery";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import TransferSingle from "@/components/nft-transfer/TransferSingle";
import { NEXTGEN_CONTRACT } from "@/constants/constants";
import type {
  NextGenCollection,
  NextGenToken,
  NextGenTrait,
} from "@/entities/INextgen";
import { CollectedCollectionType } from "@/entities/IProfile";
import { areEqualAddresses, isNullAddress } from "@/helpers/Helpers";
import { ContractType, NextgenCollectionView } from "@/types/enums";
import {
  faChevronLeft,
  faChevronRight,
  faFire,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { Tooltip } from "react-tooltip";
import { printViewButton } from "../collectionParts/NextGenCollection";
import NextGenTokenAbout from "./NextGenTokenAbout";
import MarketDepthPanel from "@/components/nft-market-depth/MarketDepthPanel";
import CollectDetailActions from "@/components/collect/CollectDetailActions";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import NextGenTokenArt from "./NextGenTokenArt";
import NextGenTokenCollectionLinks from "./NextGenTokenCollectionLinks";
import NextgenTokenRarity, {
  NextgenTokenTraits,
} from "./NextGenTokenProperties";
import NextGenTokenProvenance from "./NextGenTokenProvenance";
import NextGenTokenRenderCenter from "./NextGenTokenRenderCenter";
import { getNextgenTokenViewSegment } from "./nextgen-token-view.helpers";
import { t } from "@/i18n/messages";
import NftDetailTabSection from "@/components/nft-navigation/NftDetailTabSection";
import { nftNavigationQuery } from "@/components/nft-navigation/nft-navigation-query";

interface Props {
  collection: NextGenCollection;
  token: NextGenToken;
  traits: NextGenTrait[];
  tokenCount: number;
  view: NextgenCollectionView;
  setView: (view: NextgenCollectionView) => void;
  returnTo?: string | null | undefined;
}

export default function NextGenTokenPage(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [marketRefreshVersion, setMarketRefreshVersion] = useState(0);
  const refreshMarket = useCallback(() => {
    setMarketRefreshVersion((version) => version + 1);
  }, []);
  const revealMarket = () => {
    props.setView(NextgenCollectionView.LISTINGS_AND_OFFERS);
  };

  const { address: connectedAddress } = useSeizeConnectContext();

  const isConnectedAddressOwner = useMemo(() => {
    return areEqualAddresses(connectedAddress, props.token.owner);
  }, [props.token.owner, connectedAddress]);

  const transferSingle = useMemo(() => {
    if (!isConnectedAddressOwner) {
      return null;
    }

    return (
      <div className="tw-ml-auto tw-shrink-0">
        <TransferSingle
          collectionType={CollectedCollectionType.NEXTGEN}
          contractType={ContractType.ERC721}
          contract={NEXTGEN_CONTRACT}
          tokenId={props.token.id}
          max={1}
          title={props.token.name ?? `6529 NextGen #${props.token.id}`}
          thumbUrl={props.token.thumbnail_url ?? undefined}
          presentation="inline"
        />
      </div>
    );
  }, [
    props.token.id,
    props.token.name,
    props.token.thumbnail_url,
    isConnectedAddressOwner,
  ]);

  function printDetails() {
    return (
      <NftDetailTabSection
        activeFocus={props.view}
        locale={locale}
        persistentContent={
          <MarketDepthPanel
            focusedOrderHash={searchParams.get("order")}
            contract={NEXTGEN_CONTRACT}
            tokenId={props.token.id}
            locale={locale}
            refreshKey={marketRefreshVersion}
            embedded
            active={props.view === NextgenCollectionView.LISTINGS_AND_OFFERS}
            onReveal={revealMarket}
          />
        }
        navigation={
          <nav
            aria-label={t(locale, "nextgenGallery.nameSections", {
              name: props.token.name,
            })}
            className="tw-no-scrollbar tw-mb-6 tw-mt-6 tw-overflow-x-auto tw-overflow-y-hidden tw-border-0 tw-border-b tw-border-solid tw-border-white/15"
          >
            <div className="-tw-mb-px tw-inline-flex tw-min-w-max tw-gap-6 sm:tw-gap-8">
              {printViewButton(
                props.view,
                NextgenCollectionView.ABOUT,
                props.setView
              )}
              {printViewButton(
                props.view,
                NextgenCollectionView.LISTINGS_AND_OFFERS,
                props.setView
              )}
              {printViewButton(
                props.view,
                NextgenCollectionView.PROVENANCE,
                props.setView
              )}
              {printViewButton(
                props.view,
                NextgenCollectionView.DISPLAY_CENTER,
                props.setView
              )}
              {printViewButton(
                props.view,
                NextgenCollectionView.RARITY,
                props.setView
              )}
            </div>
          </nav>
        }
      >
        <section
          hidden={props.view === NextgenCollectionView.LISTINGS_AND_OFFERS}
          className="tw-pb-6"
        >
          {props.view === NextgenCollectionView.ABOUT && (
            <section>
              <div className="tw-mb-5 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
                <h2 className="tw-m-0 tw-text-xl tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-2xl">
                  {t(locale, "nextgenGallery.token.aboutHeading")}
                </h2>
                {transferSingle}
              </div>
              <div
                data-testid="nextgen-token-about-card"
                className="tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900/80 tw-p-4 sm:tw-p-5"
              >
                <div className="tw-grid tw-gap-5 lg:tw-grid-cols-2">
                  <NextGenTokenAbout
                    collection={props.collection}
                    token={props.token}
                  />
                  <div className="tw-grid tw-content-start tw-gap-5 tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-5 lg:tw-border-0 lg:tw-border-l lg:tw-border-solid lg:tw-border-white/10 lg:tw-pl-5 lg:tw-pt-0">
                    <NextgenTokenTraits
                      collection={props.collection}
                      token={props.token}
                      traits={props.traits.filter(
                        (trait) => trait.trait !== "Collection Name"
                      )}
                      tokenCount={props.tokenCount}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}
          {props.view === NextgenCollectionView.PROVENANCE && (
            <div>
              <NextGenTokenProvenance
                token_id={props.token.id}
                collection={props.collection}
              />
            </div>
          )}
          {props.view === NextgenCollectionView.DISPLAY_CENTER && (
            <div>
              <NextGenTokenRenderCenter token={props.token} />
            </div>
          )}
          {props.view === NextgenCollectionView.RARITY && (
            <div>
              <NextgenTokenRarity
                collection={props.collection}
                token={props.token}
                traits={props.traits}
                tokenCount={props.tokenCount}
              />
            </div>
          )}
        </section>
      </NftDetailTabSection>
    );
  }

  function printPreviousToken() {
    const hasPreviousToken = props.token.normalised_id > 0;
    return (
      <>
        <button
          type="button"
          aria-label={t(locale, "nextgenGallery.token.navigation.previous")}
          disabled={!hasPreviousToken}
          {...(hasPreviousToken && {
            "data-tooltip-id": `prev-token-${props.token.id}`,
          })}
          onClick={() => {
            if (!hasPreviousToken) {
              return;
            }
            navigateToToken(props.token.id - 1);
          }}
          className="tw-inline-flex tw-h-10 tw-w-10 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-text-iron-200 tw-transition hover:tw-bg-iron-800 hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 disabled:tw-cursor-not-allowed disabled:tw-opacity-40 motion-reduce:tw-transition-none"
        >
          <FontAwesomeIcon
            icon={faChevronLeft}
            className="tw-h-4 tw-w-4"
            aria-hidden="true"
          />
        </button>
        {hasPreviousToken && (
          <Tooltip
            id={`prev-token-${props.token.id}`}
            delayShow={250}
            variant="light"
            className="!tw-px-2 !tw-py-1"
          >
            {t(locale, "nextgenGallery.token.navigation.previousTooltip")}
          </Tooltip>
        )}
      </>
    );
  }

  function printNextToken() {
    const hasNextToken = props.tokenCount - 1 > props.token.normalised_id;
    return (
      <>
        <button
          type="button"
          aria-label={t(locale, "nextgenGallery.token.navigation.next")}
          disabled={!hasNextToken}
          {...(hasNextToken && {
            "data-tooltip-id": `next-token-${props.token.id}`,
          })}
          onClick={() => {
            if (!hasNextToken) {
              return;
            }
            navigateToToken(props.token.id + 1);
          }}
          className="tw-inline-flex tw-h-10 tw-w-10 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-text-iron-200 tw-transition hover:tw-bg-iron-800 hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 disabled:tw-cursor-not-allowed disabled:tw-opacity-40 motion-reduce:tw-transition-none"
        >
          <FontAwesomeIcon
            icon={faChevronRight}
            className="tw-h-4 tw-w-4"
            aria-hidden="true"
          />
        </button>
        {hasNextToken && (
          <Tooltip
            id={`next-token-${props.token.id}`}
            delayShow={250}
            variant="light"
            className="!tw-px-2 !tw-py-1"
          >
            {t(locale, "nextgenGallery.token.navigation.nextTooltip")}
          </Tooltip>
        )}
      </>
    );
  }

  function navigateToToken(tokenId: number) {
    const viewSegment = getNextgenTokenViewSegment(props.view);
    const viewPath = viewSegment ? `/${viewSegment}` : "";
    const query = nftNavigationQuery(searchParams);
    const pathname = `/nextgen/token/${tokenId}${viewPath}`;
    router.push(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  function printToken() {
    return (
      <div className="tw-mx-auto tw-w-full tw-max-w-[1400px] tw-px-4 tw-pb-12 md:tw-px-6 lg:tw-px-8">
        <section className="tw-py-4">
          <NextGenTokenCollectionLinks
            collection={props.collection}
            token={props.token}
            returnTo={props.returnTo}
          />
          <div className="tw-mt-2 tw-flex tw-items-center tw-justify-between tw-gap-4">
            <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-3">
              <h1 className="tw-m-0 tw-min-w-0 tw-break-words tw-text-lg tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-white sm:tw-text-2xl">
                {props.token.name}
              </h1>
              {(props.token.burnt || isNullAddress(props.token.owner)) && (
                <>
                  <span className="tw-sr-only">
                    {t(locale, "nextgenGallery.labelBurnt")}
                  </span>
                  <FontAwesomeIcon
                    icon={faFire}
                    aria-hidden="true"
                    data-tooltip-id={`burnt-token-${props.token.id}`}
                    className="tw-h-6 tw-w-6 tw-flex-none tw-text-error"
                  />
                  <Tooltip
                    id={`burnt-token-${props.token.id}`}
                    className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
                  >
                    {t(locale, "nextgenGallery.labelBurnt")}
                  </Tooltip>
                </>
              )}
            </div>
            <div
              className="tw-flex tw-flex-none tw-items-center tw-gap-2"
              role="group"
              aria-label={t(locale, "nextgenGallery.token.navigation.browse")}
            >
              {printPreviousToken()}
              {printNextToken()}
            </div>
          </div>
        </section>

        <section
          aria-label={t(locale, "nextgenGallery.nextGenNameArtwork", {
            name: props.token.name,
          })}
        >
          <NextGenTokenArt token={props.token} collection={props.collection} />
        </section>

        {props.collection.id === 1 && (
          <div className="tw-mt-4">
            <CollectDetailActions
              collection="pebbles"
              tokenId={String(props.token.id)}
              title={props.token.name}
              locale={locale}
              onMarketChange={refreshMarket}
            />
          </div>
        )}

        {printDetails()}
      </div>
    );
  }

  return <>{printToken()}</>;
}
