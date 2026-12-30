"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-gallery";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useEnsName, useReadContract } from "wagmi";
import type { NextGenCollection } from "@/entities/INextgen";
import DotLoader from "@/components/dotLoader/DotLoader";
import { NEXTGEN_CHAIN_ID, NEXTGEN_CORE } from "../nextgen_contracts";

import { faExternalLinkSquare } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Link from "next/link";
import { Tooltip } from "react-tooltip";
import { mainnet } from "viem/chains";
import { areEqualAddresses } from "@/helpers/Helpers";
import { useIdentity } from "@/hooks/useIdentity";
import Address from "@/components/address/Address";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { formatNameForUrl, getOpenseaLink } from "../nextgen_helpers";
import { NextGenBackToCollectionPageLink } from "./collectionParts/NextGenCollectionHeader";

interface Props {
  collection: NextGenCollection;
  token_id: number;
}

const TOKEN_METADATA_FETCH_TIMEOUT_MS = 10_000;
// Read once and refresh when the tab is shown again, instead of polling. The
// stale time skips focus refetches within a minute of the last read.
const ON_CHAIN_READ_QUERY = {
  refetchOnWindowFocus: true,
  staleTime: 60_000,
} as const;
// This view shows tokens the API has not indexed yet, often one just minted
// and opened in a new tab while the read RPC is a block behind. Until the
// token URI arrives, retry every 10 s for up to two minutes.
const MISSING_TOKEN_RETRY_INTERVAL_MS = 10_000;
const MISSING_TOKEN_RETRY_LIMIT = 12;

export default function NextGenTokenOnChain(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const account = useSeizeConnectContext();

  const [owner, setOwner] = useState<`0x${string}`>();
  const [ownerENS, setOwnerENS] = useState<string>();

  const [fetchingMetadata, setFetchingMetadata] = useState<boolean>(true);
  const [tokenNotFound, setTokenNotFound] = useState<boolean>(false);
  const [tokenMetadataUrl, setTokenMetadataUrl] = useState<string>("");
  const [tokenImage, setTokenImage] = useState<string>("");

  const normalisedTokenId = props.token_id - props.collection.id * 10000000000;
  const tokenName = `${props.collection.name} #${normalisedTokenId}`;

  const tokenUriRead = useReadContract({
    address: NEXTGEN_CORE[NEXTGEN_CHAIN_ID] as `0x${string}`,
    abi: NEXTGEN_CORE.abi,
    chainId: NEXTGEN_CHAIN_ID,
    functionName: "tokenURI",
    query: {
      ...ON_CHAIN_READ_QUERY,
      refetchInterval: (query) =>
        query.state.data === undefined &&
        query.state.dataUpdateCount + query.state.errorUpdateCount <
          MISSING_TOKEN_RETRY_LIMIT
          ? MISSING_TOKEN_RETRY_INTERVAL_MS
          : false,
    },
    args: [props.token_id],
  });

  useEffect(() => {
    if (tokenUriRead.isLoading) {
      return undefined;
    }

    const data = tokenUriRead.data;
    if (data) {
      const tokenUri = data as string;
      setTokenMetadataUrl(tokenUri);
      setTokenNotFound(false);
      setFetchingMetadata(true);

      const controller = new AbortController();
      let active = true;
      const abortMetadataFetch = () => {
        if (active) {
          controller.abort();
        }
      };
      const timeoutId = globalThis.setTimeout(
        abortMetadataFetch,
        TOKEN_METADATA_FETCH_TIMEOUT_MS
      );
      const fetchMetadata = async () => {
        try {
          const response = await fetch(tokenUri, { signal: controller.signal });
          if (!response.ok) {
            throw new Error(`Metadata request failed: ${response.status}`);
          }
          const metadata = (await response.json()) as { image?: unknown };
          if (!active) {
            return;
          }
          const image =
            typeof metadata.image === "string" ? metadata.image.trim() : "";
          if (!image) {
            setTokenNotFound(true);
            return;
          }
          setTokenImage(image);
        } catch {
          if (active) {
            setTokenNotFound(true);
          }
        } finally {
          globalThis.clearTimeout(timeoutId);
          if (active) {
            setFetchingMetadata(false);
          }
        }
      };

      void fetchMetadata();
      return () => {
        active = false;
        globalThis.clearTimeout(timeoutId);
        controller.abort();
      };
    }

    setTokenNotFound(true);
    setFetchingMetadata(false);
    return undefined;
  }, [tokenUriRead.data, tokenUriRead.isLoading]);

  const ownerRead = useReadContract({
    address: NEXTGEN_CORE[NEXTGEN_CHAIN_ID] as `0x${string}`,
    abi: NEXTGEN_CORE.abi,
    chainId: NEXTGEN_CHAIN_ID,
    functionName: "ownerOf",
    query: ON_CHAIN_READ_QUERY,
    args: [props.token_id],
  });

  useEffect(() => {
    const data = ownerRead.data as `0x${string}` | undefined;
    if (data) {
      setOwner(data);
    }
  }, [ownerRead.data]);

  const ownerENSRead = useEnsName({
    address: owner,
    chainId: mainnet.id,
  });

  useEffect(() => {
    const data = ownerENSRead.data;
    if (data) {
      setOwnerENS(data);
    }
  }, [ownerENSRead.data]);

  const { profile } = useIdentity({
    handleOrWallet: owner,
    initialProfile: null,
  });

  if (fetchingMetadata || tokenNotFound || !tokenImage) {
    return (
      <div className="tw-mx-auto tw-w-full tw-max-w-[1400px] tw-px-4 tw-pb-12 md:tw-px-6 lg:tw-px-8">
        <section className="tw-py-6 sm:tw-py-8">
          <NextGenBackToCollectionPageLink collection={props.collection} />
          <h1 className="tw-mb-0 tw-mt-2 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-3xl">
            {tokenName}
          </h1>
        </section>
        <div
          aria-live="polite"
          className="tw-flex tw-min-h-48 tw-items-center tw-justify-center tw-text-center"
        >
          <div className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-300">
            {tokenNotFound ? (
              t(locale, "nextgenGallery.tokenNotFoundMessage")
            ) : (
              <>
                {t(locale, "nextgenGallery.collection.fetchingToken")}{" "}
                <DotLoader />
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tw-mx-auto tw-w-full tw-max-w-[1400px] tw-px-4 tw-pb-12 md:tw-px-6 lg:tw-px-8">
      <section className="tw-py-6 sm:tw-py-8">
        <NextGenBackToCollectionPageLink collection={props.collection} />
        <h1 className="tw-mb-0 tw-mt-2 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-3xl">
          {tokenName}
        </h1>
      </section>

      <section
        aria-label={t(locale, "nextgenGallery.nextGenNameArtwork", {
          name: `${tokenName}`,
        })}
        className="tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900/80"
      >
        <div className="tw-flex tw-min-h-72 tw-items-center tw-justify-center tw-bg-black tw-p-4 sm:tw-p-6">
          <Image
            unoptimized
            priority
            width={1600}
            height={1600}
            className="tw-h-auto tw-max-h-[80vh] tw-w-auto tw-max-w-full tw-object-contain"
            src={tokenImage}
            alt={tokenName}
          />
        </div>
      </section>

      <section className="tw-pt-6">
        <h2 className="tw-mb-5 tw-mt-0 tw-text-xl tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-2xl">
          {t(locale, "nextgenGallery.token.aboutHeading")}
        </h2>
        <div className="tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900/80 tw-p-4 sm:tw-p-5">
          <dl className="tw-m-0 tw-grid tw-gap-5 sm:tw-grid-cols-2 lg:tw-grid-cols-3">
            <div className="tw-min-w-0">
              <dt className="tw-text-sm tw-font-semibold tw-text-iron-400">
                {t(locale, "nextgenGallery.token.tokenIdLabel")}
              </dt>
              <dd className="tw-m-0 tw-mt-1 tw-text-base tw-text-white">
                #{props.token_id}
              </dd>
            </div>
            <div className="tw-min-w-0">
              <dt className="tw-text-sm tw-font-semibold tw-text-iron-400">
                {t(locale, "nextgenGallery.token.collectionLabel")}
              </dt>
              <dd className="tw-m-0 tw-mt-1 tw-text-base">
                <Link
                  href={`/nextgen/collection/${formatNameForUrl(
                    props.collection.name
                  )}`}
                  className="tw-text-white"
                >
                  {props.collection.name}
                </Link>
              </dd>
            </div>
            <div className="tw-min-w-0">
              <dt className="tw-text-sm tw-font-semibold tw-text-iron-400">
                {t(locale, "nextgenGallery.token.artistLabel")}
              </dt>
              <dd className="tw-m-0 tw-mt-1 tw-text-base">
                <Link
                  href={`/${props.collection.artist_address}`}
                  className="tw-text-white"
                >
                  {props.collection.artist}
                </Link>
              </dd>
            </div>
            <div className="tw-min-w-0">
              <dt className="tw-text-sm tw-font-semibold tw-text-iron-400">
                {t(locale, "nextgenGallery.token.ownerLabel")}
              </dt>
              <dd className="tw-m-0 tw-mt-1 tw-flex tw-min-w-0 tw-items-center tw-gap-1 tw-text-base tw-text-white">
                {owner ? (
                  <Address
                    wallets={[owner]}
                    display={profile?.handle ?? ownerENS}
                  />
                ) : (
                  <span>
                    {t(locale, "nextgenGallery.token.fetchingOwnerStatus")}
                  </span>
                )}
                {owner && areEqualAddresses(owner, account.address) && (
                  <span>{t(locale, "nextgenGallery.token.youIndicator")}</span>
                )}
              </dd>
            </div>
            <div className="tw-min-w-0">
              <dt className="tw-text-sm tw-font-semibold tw-text-iron-400">
                {t(locale, "nextgenGallery.token.metadataHeading")}
              </dt>
              <dd className="tw-m-0 tw-mt-1 tw-flex tw-items-center tw-gap-2 tw-text-base tw-text-white">
                <span>
                  {props.collection.on_chain
                    ? t(locale, "nextgenGallery.onChainLabel")
                    : t(locale, "nextgenGallery.offChainLabel")}
                </span>
                <Link
                  href={tokenMetadataUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t(
                    locale,
                    "nextgenGallery.openNameMetadataNewTab",
                    { name: `${tokenName}` }
                  )}
                  className="tw-inline-flex tw-rounded-md tw-text-iron-300 hover:tw-text-white focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                >
                  <FontAwesomeIcon
                    className="tw-h-4 tw-w-4"
                    icon={faExternalLinkSquare}
                    aria-hidden="true"
                  />
                </Link>
              </dd>
            </div>
            {!hideNftPurchasing && (
              <div className="tw-min-w-0">
                <dt className="tw-text-sm tw-font-semibold tw-text-iron-400">
                  {t(locale, "nextgenGallery.token.marketplacesHeading")}
                </dt>
                <dd className="tw-m-0 tw-mt-1">
                  <Link
                    href={getOpenseaLink(NEXTGEN_CHAIN_ID, props.token_id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t(
                      locale,
                      "nextgenGallery.collection.viewOpenSea",
                      { token: tokenName }
                    )}
                    data-tooltip-id={`opensea-${props.token_id}`}
                    className="tw-inline-flex tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-1.5 tw-transition hover:tw-bg-iron-800 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                  >
                    <Image
                      unoptimized
                      src="/opensea.png"
                      alt="OpenSea"
                      width={28}
                      height={28}
                      className="tw-rounded-md"
                    />
                  </Link>
                  <Tooltip
                    id={`opensea-${props.token_id}`}
                    content="OpenSea"
                    delayShow={250}
                    variant="light"
                  />
                </dd>
              </div>
            )}
          </dl>
          <div className="tw-mt-5 tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-5">
            <div className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-300">
              {t(locale, "nextgenGallery.tokenIndexingInProgress")}{" "}
              <DotLoader />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
