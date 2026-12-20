"use client";
import "@/i18n/namespaces/nextgen-gallery";
import "@/i18n/namespaces/nextgen-actions";
import type { ReactNode as UiTextNode } from "react";

import DateCountdown from "@/components/date-countdown/DateCountdown";
import DotLoader from "@/components/dotLoader/DotLoader";
import ButtonLink from "@/components/utils/button/ButtonLink";
import { NEXTGEN_CHAIN_ID } from "@/components/nextGen/nextgen_contracts";
import type { CollectionWithMerkle } from "@/components/nextGen/nextgen_entities";
import { Status } from "@/components/nextGen/nextgen_entities";
import { ApiNextgenMerkleRootAlTypeEnum } from "@/generated/models/ApiNextgenMerkleRoot";
import {
  formatNameForUrl,
  getBlurCollectionLink,
  getMagicEdenCollectionLink,
  getOpenseaLink,
  getStatusFromDates,
  useCollectionMintCount,
} from "@/components/nextGen/nextgen_helpers";
import { apiUrl } from "@/services/api/api-endpoints";
import type { NextGenCollection } from "@/entities/INextgen";
import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { tRich, t } from "@/i18n/messages";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { fetchUrl } from "@/services/6529api";
import { faArrowCircleLeft } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { DistributionLink } from "../NextGen";

const PHASE_TAG_BASE_CLASSES =
  "tw-inline-flex tw-min-h-7 tw-items-center tw-rounded-full tw-border tw-border-solid tw-bg-black/40 tw-px-3 tw-py-1 tw-text-xs tw-font-semibold tw-tracking-wide";

const COLLECTION_ART_ROUTE_SUFFIXES = [
  "/art",
  "/trait-sets",
  "/distribution-plan",
  "/mint",
] as const;

interface Props {
  collection: NextGenCollection;
  collection_link?: boolean | undefined;
  compact?: boolean | undefined;
  contained?: boolean | undefined;
  show_links?: boolean | undefined;
}

interface CountdownProps {
  collection: NextGenCollection;
}

interface PhaseProps {
  collection: NextGenCollection;
  available: number;
}

export function NextGenBackToCollectionPageLink(
  props: Readonly<{ collection: NextGenCollection }>
) {
  const locale = useBrowserLocale();
  const pathname = usePathname() || "";
  const isArtPage = COLLECTION_ART_ROUTE_SUFFIXES.some((suffix) =>
    pathname.endsWith(suffix)
  );
  const content = isArtPage
    ? t(locale, "nextgenGallery.collection.backPage")
    : t(locale, "nextgenGallery.collection.backArt");

  const link = `/nextgen/collection/${formatNameForUrl(props.collection.name)}${
    isArtPage ? "" : "/art"
  }`;

  return (
    <Link
      href={link}
      className="tw-flex tw-min-h-11 tw-items-center tw-gap-2 tw-rounded-md tw-pb-2 tw-pt-2 tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
    >
      <FontAwesomeIcon
        icon={faArrowCircleLeft}
        className="tw-h-[18px] tw-w-[18px]"
        aria-hidden="true"
      />
      {content}
    </Link>
  );
}

export function NextGenCountdown(props: Readonly<CountdownProps>) {
  const locale = useBrowserLocale();
  const { hideNftPurchasing, reservesNftPurchasingSpace } =
    useNftPurchasingVisibility();
  const pathname = usePathname() || "";
  const alStatus = getStatusFromDates(
    props.collection.allowlist_start,
    props.collection.allowlist_end
  );
  const publicStatus = getStatusFromDates(
    props.collection.public_start,
    props.collection.public_end
  );

  const [collection, setCollection] = useState<CollectionWithMerkle>();
  const [collectionLoaded, setCollectionLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const url = apiUrl(
      `/api/nextgen/merkle_roots/${props.collection.merkle_root}`
    );
    fetchUrl<CollectionWithMerkle | null>(url, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) {
          return;
        }
        setCollection(response ?? undefined);
        setCollectionLoaded(true);
      })
      .catch(() => {
        // The allowlist type only picks the button label. If it cannot be
        // loaded, fall back to the default "MINT" label (the link still works)
        // instead of leaving the loading placeholder up forever.
        if (!controller.signal.aborted) {
          setCollection(undefined);
          setCollectionLoaded(true);
        }
      });
    return () => controller.abort();
  }, [props.collection.merkle_root]);

  function getButtonLabel() {
    if (collectionLoaded) {
      if (collection?.al_type === ApiNextgenMerkleRootAlTypeEnum.ExternalBurn) {
        return t(locale, "nextgenActions.burn.action").toLocaleUpperCase(
          locale
        );
      }
      return t(locale, "nextgenGallery.actionMint").toLocaleUpperCase(locale);
    }
    return <DotLoader />;
  }

  function printCountdown(title: string, date: number) {
    const pathParts = pathname.split("/");
    const hideMintBtn = pathParts[pathParts.length - 1] === "mint";

    return (
      <div className="tw-flex tw-w-full tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950/90 tw-px-5 tw-py-4 tw-text-white tw-shadow-lg">
        <DateCountdown title={title} date={new Date(date * 1000)} />
        {!hideMintBtn && !hideNftPurchasing && (
          <ButtonLink
            href={`/nextgen/collection/${formatNameForUrl(
              props.collection.name
            )}/mint`}
            variant="primary"
            size="lg"
            fullWidth
            aria-label={
              collectionLoaded
                ? undefined
                : t(locale, "nextgenGallery.collection.loadingMint")
            }
          >
            {getButtonLabel()}
          </ButtonLink>
        )}
        {/* Blank space with the large button's height (size="lg" is
            tw-min-h-11 in buttonStyles.ts) while it may still mount, so the
            countdown card does not grow after hydration. */}
        {!hideMintBtn && hideNftPurchasing && reservesNftPurchasingSpace && (
          <div aria-hidden="true" className="tw-h-11" />
        )}
        <DistributionLink collection={props.collection} />
      </div>
    );
  }

  return (
    <>
      {alStatus == Status.UPCOMING &&
        printCountdown(
          t(locale, "nextgenGallery.collection.allowlistStart"),
          props.collection.allowlist_start
        )}
      {alStatus == Status.LIVE &&
        printCountdown(
          t(locale, "nextgenGallery.collection.allowlistEnd"),
          props.collection.allowlist_end
        )}
      {alStatus != Status.LIVE &&
        alStatus != Status.UPCOMING &&
        publicStatus == Status.UPCOMING &&
        printCountdown(
          t(locale, "nextgenGallery.collection.publicStart"),
          props.collection.public_start
        )}
      {publicStatus == Status.LIVE &&
        printCountdown(
          t(locale, "nextgenGallery.collection.publicEnd"),
          props.collection.public_end
        )}
    </>
  );
}

const ALLOWLIST_PHASE = {
  [Status.UPCOMING]: "nextgenGallery.phase.allowlistUpcoming",
  [Status.LIVE]: "nextgenGallery.phase.allowlistLive",
  [Status.COMPLETE]: "nextgenGallery.phase.allowlistComplete",
} as const;
const PUBLIC_PHASE = {
  [Status.UPCOMING]: "nextgenGallery.phase.publicUpcoming",
  [Status.LIVE]: "nextgenGallery.phase.publicLive",
  [Status.COMPLETE]: "nextgenGallery.phase.publicComplete",
} as const;

export function NextGenPhases(props: Readonly<PhaseProps>) {
  const uiLocale = useBrowserLocale();

  const alStatus = getStatusFromDates(
    props.collection.allowlist_start,
    props.collection.allowlist_end
  );
  const publicStatus = getStatusFromDates(
    props.collection.public_start,
    props.collection.public_end
  );

  function getAllowlistClassName() {
    if (alStatus === Status.LIVE && props.available > 0) {
      return "tw-border-success/70 tw-text-success";
    } else if (alStatus === Status.UPCOMING && props.available > 0) {
      return "tw-border-amber-400/70 tw-text-amber-300";
    } else {
      return "tw-border-iron-500 tw-text-iron-300";
    }
  }

  function getPublicStatusClassName() {
    if (publicStatus === Status.LIVE && props.available > 0) {
      return "tw-border-success/70 tw-text-success";
    } else if (publicStatus === Status.UPCOMING && props.available > 0) {
      return "tw-border-amber-400/70 tw-text-amber-300";
    } else {
      return "tw-border-iron-500 tw-text-iron-300";
    }
  }

  return (
    <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-pb-2 tw-pt-2">
      {alStatus !== Status.UNAVAILABLE && (
        <span
          className={`${PHASE_TAG_BASE_CLASSES} ${getAllowlistClassName()}`}
        >
          {t(uiLocale, ALLOWLIST_PHASE[alStatus])}
        </span>
      )}
      {publicStatus !== Status.UNAVAILABLE && (
        <span
          className={`${PHASE_TAG_BASE_CLASSES} ${getPublicStatusClassName()}`}
        >
          {t(uiLocale, PUBLIC_PHASE[publicStatus])}
        </span>
      )}
    </span>
  );
}

export default function NextGenCollectionHeader(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const collectionMintCount = useCollectionMintCount(
    props.collection.id,
    true,
    props.collection.total_supply
  );
  const mintCount = Number(collectionMintCount.data);
  const available =
    Number.isSafeInteger(mintCount) && mintCount >= 0
      ? Math.max(0, props.collection.total_supply - mintCount)
      : 0;

  function showMint() {
    if (props.collection.mint_count == props.collection.total_supply) {
      return false;
    }

    const now = new Date().getTime() / 1000;
    const allowlistStartsIn = props.collection.allowlist_start - now;
    if (allowlistStartsIn > 0 && allowlistStartsIn < 1000 * 60 * 60 * 24) {
      return true;
    }
    const publicStartsIn = props.collection.public_start - now;
    if (publicStartsIn > 0 && publicStartsIn < 1000 * 60 * 60 * 24) {
      return true;
    }
    return (
      (now >= props.collection.allowlist_start &&
        props.collection.allowlist_end > now) ||
      (now >= props.collection.public_start &&
        props.collection.public_end > now)
    );
  }

  return (
    <div
      className={
        props.contained === false
          ? "tw-w-full"
          : "tw-mx-auto tw-w-full tw-max-w-[1400px] tw-px-4 md:tw-px-6 lg:tw-px-8"
      }
    >
      <div
        className={
          props.compact
            ? "tw-flex tw-flex-col tw-items-start tw-gap-2 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between"
            : "tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3"
        }
      >
        <div className="tw-flex tw-min-w-0 tw-max-w-full tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1">
          <NextGenPhases collection={props.collection} available={available} />
          {props.compact && (
            <span className="tw-break-words tw-text-sm tw-text-iron-300">
              <NextGenMintCountDisplay
                collection={props.collection}
                collectionMintCount={collectionMintCount}
              />
            </span>
          )}
        </div>
        {props.show_links && !hideNftPurchasing && (
          <div className="tw-flex tw-items-center tw-justify-end tw-gap-2 tw-py-2">
            <Link
              href={
                props.collection.opensea_link ||
                getOpenseaLink(NEXTGEN_CHAIN_ID)
              }
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t(locale, "drop.media.linkFallback.openAria", {
                title: "OpenSea",
              })}
              className="tw-rounded-md focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
            >
              <Image
                unoptimized
                className="tw-rounded-md tw-transition-opacity hover:tw-opacity-75 motion-reduce:tw-transition-none"
                src="/opensea.png"
                alt="OpenSea"
                width={32}
                height={32}
              />
            </Link>
            <Link
              href={getBlurCollectionLink()}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t(locale, "drop.media.linkFallback.openAria", {
                title: "Blur",
              })}
              className="tw-rounded-md focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
            >
              <Image
                unoptimized
                className="tw-rounded-md tw-transition-opacity hover:tw-opacity-75 motion-reduce:tw-transition-none"
                src="/blur.png"
                alt="Blur"
                width={32}
                height={32}
              />
            </Link>
            <Link
              href={getMagicEdenCollectionLink()}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t(locale, "drop.media.linkFallback.openAria", {
                title: "Magic Eden",
              })}
              className="tw-rounded-md focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
            >
              <Image
                unoptimized
                className="tw-rounded-md tw-transition-opacity hover:tw-opacity-75 motion-reduce:tw-transition-none"
                src="/magiceden.png"
                alt="Magic Eden"
                width={32}
                height={32}
              />
            </Link>
          </div>
        )}
      </div>

      <div
        className={`tw-grid ${props.compact ? "tw-gap-4" : "tw-gap-6 tw-pt-4"} ${
          showMint() ? "md:tw-grid-cols-2" : ""
        }`}
      >
        {props.compact ? (
          <div className="tw-min-w-0">
            <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-3xl">
              {props.collection.name}{" "}
              <span className="tw-text-base tw-font-normal tw-text-iron-200 sm:tw-text-lg">
                {tRich<UiTextNode>(
                  locale,
                  "nextgenGallery.collection.byArtist",
                  {
                    artist: (
                      <Link
                        key="artist"
                        href={`/${props.collection.artist_address}`}
                        className="tw-font-semibold tw-text-white"
                      >
                        {props.collection.artist}
                      </Link>
                    ),
                  }
                )}
              </span>
            </h1>
          </div>
        ) : (
          <div className="tw-flex tw-min-w-0 tw-flex-col tw-items-start tw-gap-4">
            <span className="tw-flex tw-flex-col tw-items-start">
              <h1 className="tw-mb-0 tw-text-white">{props.collection.name}</h1>
              {props.collection_link && (
                <NextGenBackToCollectionPageLink
                  collection={props.collection}
                />
              )}
            </span>
            <span className="tw-text-lg">
              {tRich<UiTextNode>(locale, "nextgenGallery.collection.byArtist", {
                artist: (
                  <b key="artist">
                    <Link href={`/${props.collection.artist_address}`}>
                      {props.collection.artist}
                    </Link>
                  </b>
                ),
              })}
            </span>
            <span className="tw-inline-flex tw-items-center tw-pt-2 tw-text-lg">
              <NextGenMintCountDisplay
                collection={props.collection}
                collectionMintCount={collectionMintCount}
              />
            </span>
          </div>
        )}
        {showMint() && (
          <div className="tw-flex tw-w-full tw-max-w-full tw-flex-col tw-items-center">
            <NextGenCountdown collection={props.collection} />
          </div>
        )}
      </div>
    </div>
  );
}

export function NextGenMintCounts(
  props: Readonly<{ collection: NextGenCollection }>
) {
  const collectionMintCount = useCollectionMintCount(
    props.collection.id,
    true,
    props.collection.total_supply
  );
  return (
    <NextGenMintCountDisplay
      collection={props.collection}
      collectionMintCount={collectionMintCount}
    />
  );
}

function NextGenMintCountDisplay({
  collection,
  collectionMintCount,
}: Readonly<{
  collection: NextGenCollection;
  collectionMintCount: ReturnType<typeof useCollectionMintCount>;
}>) {
  const locale = useBrowserLocale();
  const mintCount = Number(collectionMintCount.data);
  const hasMintCount = Number.isSafeInteger(mintCount) && mintCount >= 0;
  const available = hasMintCount
    ? Math.max(0, collection.total_supply - mintCount)
    : null;
  const isLoading = collectionMintCount.isFetching;

  if (!hasMintCount) {
    return (
      <span aria-live="polite">
        {t(locale, "collect.sets.mintUnavailable")}
        {isLoading && (
          <>
            <span className="tw-sr-only">{t(locale, "common.loading")}</span>
            <DotLoader />
          </>
        )}
      </span>
    );
  }

  return (
    <span>
      {t(locale, "nextgenGallery.collection.mintedCount", {
        minted: formatInteger(locale, mintCount),
        total: formatInteger(locale, collection.total_supply),
      })}
      {available !== null && available > 0 && (
        <>
          {" | "}
          {t(locale, "nextgenGallery.collection.remainingCount", {
            count: formatInteger(locale, available),
          })}
        </>
      )}

      {isLoading && (
        <>
          &nbsp;
          <>
            <span className="tw-sr-only">{t(locale, "common.loading")}</span>
            <DotLoader />
          </>
        </>
      )}
    </span>
  );
}
