"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { tRich, t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-gallery";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useAuth } from "@/components/auth/Auth";
import { NEXTGEN_CHAIN_ID } from "@/components/nextGen/nextgen_contracts";
import {
  formatNameForUrl,
  getBlurLink,
  getMagicEdenLink,
  getOpenseaLink,
} from "@/components/nextGen/nextgen_helpers";
import EthereumIcon from "@/components/user/utils/icons/EthereumIcon";
import UserCICAndLevel from "@/components/user/utils/UserCICAndLevel";
import YouOwnNftBadge from "@/components/you-own-nft-badge/YouOwnNftBadge";
import { ETHEREUM_ICON_TEXT } from "@/constants/constants";
import type { ApiNextgenTdhPage } from "@/generated/models/ApiNextgenTdhPage";
import type { NextGenCollection, NextGenToken } from "@/entities/INextgen";
import {
  areEqualAddresses,
  formatAddress,
  getRoyaltyImage,
  isNullAddress,
} from "@/helpers/Helpers";
import { formatMintDate } from "@/helpers/mint-date.helpers";
import { useIdentity } from "@/hooks/useIdentity";
import {
  formatDecimalString,
  formatInteger,
  formatNumber,
} from "@/i18n/format";
import { commonApiFetch } from "@/services/api/common-api";
import { faFire } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { Tooltip } from "react-tooltip";
import { displayScore } from "./NextGenTokenProperties";

interface Props {
  collection: NextGenCollection;
  token: NextGenToken;
}

function DetailRow(
  props: Readonly<{
    label: string;
    children: ReactNode;
    stacked?: boolean | undefined;
  }>
) {
  return (
    <div
      className={`tw-grid tw-gap-1 tw-py-3 ${
        props.stacked
          ? ""
          : "sm:tw-grid-cols-[minmax(9rem,0.38fr)_minmax(0,0.62fr)] sm:tw-gap-4"
      }`}
    >
      <dt className="tw-text-sm tw-font-medium tw-text-iron-400">
        {props.label}:
      </dt>
      <dd className="tw-m-0 tw-min-w-0 tw-text-base tw-text-white">
        {props.children}
      </dd>
    </div>
  );
}

export default function NextgenTokenAbout(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const notListed = t(locale, "nextgenGallery.collection.notListed");
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const { connectedProfile } = useAuth();
  const [tdh, setTdh] = useState<number>(0);
  const { profile } = useIdentity({
    handleOrWallet: props.token.owner,
    initialProfile: null,
  });

  useEffect(() => {
    void commonApiFetch<ApiNextgenTdhPage>({
      endpoint: `nextgen/tdh?token_id=${props.token.id}`,
    })
      .then((result) => {
        const record = result.data.length === 1 ? result.data[0] : undefined;
        if (record) {
          setTdh(record.boosted_tdh);
        }
      })
      .catch((cause: unknown) => {
        console.error("Unable to load NextGen token TDH", cause);
      });
  }, [props.token.owner, props.token.id]);

  const isOwner = useMemo(() => {
    return connectedProfile?.wallets?.some((w) =>
      areEqualAddresses(w.wallet, props.token.owner)
    );
  }, [props.token.owner, connectedProfile?.wallets]);

  const {
    opensea_price: openSeaPrice,
    opensea_royalty: openSeaRoyalty,
    blur_price: blurPrice,
    me_price: magicEdenPrice,
    me_royalty: magicEdenRoyalty,
  } = props.token;
  const listedOnOpenSea = openSeaPrice !== null && openSeaPrice > 0;
  const listedOnBlur = blurPrice !== null && blurPrice > 0;
  const listedOnMagicEden = magicEdenPrice !== null && magicEdenPrice > 0;

  const marketplaceLinkClassName =
    "tw-flex tw-min-w-0 tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/5 tw-bg-black/20 tw-px-3 tw-py-2.5 tw-text-white tw-no-underline tw-transition hover:tw-bg-white/5 hover:tw-text-white focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

  return (
    <section>
      <h3 className="tw-mb-3 tw-mt-0 tw-text-xl tw-font-semibold tw-tracking-tight tw-text-white">
        {t(locale, "nextgenGallery.token.detailsHeading")}
      </h3>
      <dl className="tw-m-0 tw-divide-y tw-divide-white/10">
        <DetailRow
          label={t(locale, "nextgenGallery.token.collectionTokenIdLabel")}
        >
          {props.token.normalised_id}
        </DetailRow>
        <DetailRow label={t(locale, "nextgenGallery.token.contractId")}>
          {props.token.id}
        </DetailRow>
        <DetailRow label={t(locale, "nextgenGallery.token.minted")}>
          {formatMintDate(locale, props.token.mint_date)}
        </DetailRow>
        <DetailRow label={t(locale, "nextgenGallery.token.mintPrice")}>
          {props.token.mint_price ? (
            <span className="tw-flex tw-items-center">
              {props.token.mint_price}
              <span className="tw-flex tw-h-5 tw-w-5 tw-flex-none tw-items-center tw-justify-center tw-text-iron-50">
                <EthereumIcon />
              </span>
            </span>
          ) : (
            t(locale, "nextgenGallery.token.freePrice")
          )}
        </DetailRow>
        <DetailRow label={t(locale, "nextgenGallery.token.collectorLabel")}>
          <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
            {(props.token.burnt || isNullAddress(props.token.owner)) && (
              <>
                <span className="tw-sr-only">
                  {t(locale, "nextgenGallery.labelBurnt")}
                </span>
                <FontAwesomeIcon
                  icon={faFire}
                  aria-hidden="true"
                  className="tw-h-[22px] tw-w-[22px] tw-text-error"
                  data-tooltip-id={`burnt-${props.token.id}`}
                />
                <Tooltip
                  id={`burnt-${props.token.id}`}
                  className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
                >
                  {t(locale, "nextgenGallery.labelBurnt")}
                </Tooltip>
              </>
            )}
            {profile?.level ? (
              <Link
                href={`/${profile.handle ?? props.token.owner}`}
                className="tw-flex tw-min-w-0 tw-items-center tw-gap-2 tw-no-underline hover:tw-underline"
              >
                <UserCICAndLevel level={profile.level} />
                <span className="tw-break-all">
                  {profile.handle ??
                    profile.display ??
                    formatAddress(props.token.owner)}
                </span>
              </Link>
            ) : (
              <Link
                href={`/${profile?.handle ?? props.token.owner}`}
                className="tw-break-all"
              >
                {profile?.handle ??
                  profile?.display ??
                  formatAddress(props.token.owner)}
              </Link>
            )}
            {isOwner && <YouOwnNftBadge />}
          </span>
        </DetailRow>
        <DetailRow label={t(locale, "nextgenGallery.token.collectorTdhLabel")}>
          {formatNumber(locale, Math.round((profile?.tdh ?? 0) * 100) / 100)}
        </DetailRow>
        {!hideNftPurchasing && (
          <DetailRow
            label={t(locale, "nextgenGallery.token.listedLabel")}
            stacked
          >
            <div className="tw-mt-2 tw-grid tw-grid-cols-1 tw-gap-2 sm:tw-grid-cols-3">
              <Link
                href={getOpenseaLink(NEXTGEN_CHAIN_ID, props.token.id)}
                target="_blank"
                rel="noopener noreferrer"
                className={marketplaceLinkClassName}
                data-tooltip-id={`opensea-${props.token.id}`}
              >
                <Image
                  unoptimized
                  className="tw-rounded-md"
                  src="/opensea.png"
                  alt="OpenSea"
                  width={24}
                  height={24}
                />
                {listedOnOpenSea ? (
                  <span className="tw-flex tw-items-center tw-gap-2">
                    <span className="tw-flex tw-items-center">
                      {openSeaPrice}
                      <span className="tw-flex tw-h-5 tw-w-5 tw-flex-none tw-items-center tw-justify-center tw-text-iron-50">
                        <EthereumIcon />
                      </span>
                    </span>
                    {openSeaRoyalty !== null && openSeaRoyalty > 0 && (
                      <Image
                        unoptimized
                        width={30}
                        height={25}
                        src={`/${getRoyaltyImage(openSeaRoyalty / 100)}`}
                        alt={t(locale, "nextgenGallery.percentRoyalty", {
                          value: formatDecimalString(
                            locale,
                            String(openSeaRoyalty)
                          ),
                        })}
                        className="tw-h-6 tw-w-auto"
                      />
                    )}
                  </span>
                ) : (
                  notListed
                )}
              </Link>
              <Tooltip
                id={`opensea-${props.token.id}`}
                place="right"
                className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
              >
                OpenSea:{" "}
                {listedOnOpenSea
                  ? `${openSeaPrice} ${ETHEREUM_ICON_TEXT}`
                  : notListed}
                {listedOnOpenSea && openSeaRoyalty !== null && (
                  <div>
                    {tRich<ReactNode>(
                      locale,
                      "nextgenGallery.royaltiesPercent",
                      {
                        value: formatDecimalString(
                          locale,
                          String(openSeaRoyalty)
                        ),
                      }
                    )}
                  </div>
                )}
              </Tooltip>

              <Link
                href={getBlurLink(props.token.id)}
                target="_blank"
                rel="noopener noreferrer"
                className={marketplaceLinkClassName}
                data-tooltip-id={`blur-${props.token.id}`}
              >
                <Image
                  unoptimized
                  className="tw-rounded-md"
                  src="/blur.png"
                  alt="Blur"
                  width={24}
                  height={24}
                />
                {listedOnBlur ? (
                  <span className="tw-flex tw-items-center">
                    {blurPrice}
                    <span className="tw-flex tw-h-5 tw-w-5 tw-flex-none tw-items-center tw-justify-center tw-text-iron-50">
                      <EthereumIcon />
                    </span>
                  </span>
                ) : (
                  notListed
                )}
              </Link>
              <Tooltip
                id={`blur-${props.token.id}`}
                place="right"
                className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
              >
                Blur:{" "}
                {listedOnBlur
                  ? `${blurPrice} ${ETHEREUM_ICON_TEXT}`
                  : notListed}
              </Tooltip>

              <Link
                href={getMagicEdenLink(props.token.id)}
                target="_blank"
                rel="noopener noreferrer"
                className={marketplaceLinkClassName}
                data-tooltip-id={`magic-eden-${props.token.id}`}
              >
                <Image
                  unoptimized
                  className="tw-rounded-md"
                  src="/magiceden.png"
                  alt="Magic Eden"
                  width={24}
                  height={24}
                />
                {listedOnMagicEden ? (
                  <span className="tw-flex tw-items-center tw-gap-2">
                    <span className="tw-flex tw-items-center">
                      {magicEdenPrice}
                      <span className="tw-flex tw-h-5 tw-w-5 tw-flex-none tw-items-center tw-justify-center tw-text-iron-50">
                        <EthereumIcon />
                      </span>
                    </span>
                    {magicEdenRoyalty !== null && magicEdenRoyalty > 0 && (
                      <Image
                        unoptimized
                        width={30}
                        height={25}
                        src={`/${getRoyaltyImage(magicEdenRoyalty / 100)}`}
                        alt={t(locale, "nextgenGallery.percentRoyalty", {
                          value: formatDecimalString(
                            locale,
                            String(magicEdenRoyalty)
                          ),
                        })}
                        className="tw-h-6 tw-w-auto"
                      />
                    )}
                  </span>
                ) : (
                  notListed
                )}
              </Link>
              <Tooltip
                id={`magic-eden-${props.token.id}`}
                place="right"
                className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
              >
                Magic Eden:{" "}
                {listedOnMagicEden
                  ? `${magicEdenPrice} ${ETHEREUM_ICON_TEXT}`
                  : notListed}
                {listedOnMagicEden && magicEdenRoyalty !== null && (
                  <div>
                    {tRich<ReactNode>(
                      locale,
                      "nextgenGallery.royaltiesPercent",
                      {
                        value: formatDecimalString(
                          locale,
                          String(magicEdenRoyalty)
                        ),
                      }
                    )}
                  </div>
                )}
              </Tooltip>
            </div>
          </DetailRow>
        )}

        <DetailRow label={t(locale, "nextgenGallery.token.collectionLabel")}>
          <Link
            href={`/nextgen/collection/${formatNameForUrl(
              props.collection.name
            )}`}
          >
            {props.collection.name}
          </Link>
        </DetailRow>
        <DetailRow label={t(locale, "nextgenGallery.token.artistLabel")}>
          {props.collection.artist_address ? (
            <Link href={`/${props.collection.artist_address}`}>
              {props.collection.artist}
            </Link>
          ) : (
            props.collection.artist
          )}
        </DetailRow>
        <DetailRow label="TDH">
          <span className="tw-flex tw-flex-wrap tw-gap-x-5 tw-gap-y-1">
            <span>
              <span className="tw-text-iron-400">
                {t(locale, "nextgenGallery.token.rateLabel")}
              </span>{" "}
              {formatNumber(
                locale,
                Math.round(props.token.hodl_rate * 100) / 100
              )}
            </span>
            <span>
              <span className="tw-text-iron-400">
                {t(locale, "nextgenGallery.token.totalLabel")}
              </span>{" "}
              {formatNumber(locale, Math.round(tdh * 100) / 100)}
            </span>
          </span>
        </DetailRow>
        <DetailRow label={t(locale, "nextgenGallery.labelImageLicence")}>
          {props.collection.licence}
        </DetailRow>
      </dl>
    </section>
  );
}

export function TraitScore(
  props: Readonly<{
    score: number;
    rank: number;
    places?: number | undefined;
  }>
) {
  const locale = useBrowserLocale();
  return (
    <span className="tw-flex tw-flex-col">
      <span className="tw-flex tw-gap-2">
        <span className="tw-flex tw-min-w-fit tw-items-center tw-whitespace-nowrap">
          <span className="tw-text-sm tw-text-iron-400">
            {t(locale, "nextgenGallery.token.scoreLabel")}
          </span>
          &nbsp;
          {displayScore(props.score, locale)}
        </span>
        <span className="tw-text-iron-400">|</span>
        <span className="tw-flex tw-min-w-fit tw-items-center tw-whitespace-nowrap">
          <span className="tw-text-sm tw-text-iron-400">
            {t(locale, "nextgenGallery.rarityTable.rankColumn")}
          </span>
          &nbsp;#
          {formatInteger(locale, props.rank)}
        </span>
      </span>
    </span>
  );
}
