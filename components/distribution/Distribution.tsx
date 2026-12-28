"use client";

import { usePageLanguage } from "@/components/i18n/LocalizedRoute";
import Image from "next/image";
import type { TouchEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { mainnet } from "viem/chains";
import Address from "@/components/address/Address";
import DotLoader from "@/components/dotLoader/DotLoader";
import { MAX_MODELED_MINT_NUMBER } from "@/components/meme-calendar/meme-calendar.helpers";
import NowMintingCountdown from "@/components/home/now-minting/NowMintingCountdown";
import Pagination from "@/components/pagination/Pagination";
import ScrollToButton from "@/components/scrollTo/ScrollToButton";
import {
  SearchModalDisplay,
  SearchWalletsDisplay,
} from "@/components/searchModal/SearchModal";
import UpcomingMemePage from "@/components/the-memes/UpcomingMemePage";
import { apiUrl } from "@/services/api/api-endpoints";
import { MEMES_CONTRACT } from "@/constants/constants";
import { useTitle } from "@/contexts/TitleContext";
import type { DBResponse } from "@/entities/IDBResponse";
import type { Distribution, DistributionPhoto } from "@/entities/IDistribution";
import { areEqualAddresses, capitalizeEveryWord } from "@/helpers/Helpers";
import { compareLocalized, formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/art-browse";
import { fetchAllPages, fetchUrl } from "@/services/6529api";
import styles from "./Distribution.module.css";

interface Props {
  readonly nftId: number;
  readonly header: string;
  readonly contract: string;
  readonly locale?: SupportedLocale;
  readonly isUpcoming?: boolean;
}

const PAGE_SIZE = 150;
const EMPTY_DISTRIBUTIONS: Distribution[] = [];

interface DistributionResult {
  readonly request: { readonly url: string };
  readonly count: number;
  readonly data: Distribution[];
}

export default function DistributionPage(props: Readonly<Props>) {
  const { nftId, contract, isUpcoming } = props;
  const { setTitle } = useTitle();
  const locale = usePageLanguage(props.locale ?? DEFAULT_LOCALE);
  const [page, setPage] = useState(1);

  const [distributionResult, setDistributionResult] =
    useState<DistributionResult>();
  const [distributionPhotos, setDistributionPhotos] = useState<
    DistributionPhoto[]
  >([]);
  const [activeDistributionPhotoIndex, setActiveDistributionPhotoIndex] =
    useState(0);
  const distributionPhotoTouchStartX = useRef<number | null>(null);

  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchWallets, setSearchWallets] = useState<string[]>([]);

  const walletFilter =
    searchWallets.length > 0 ? `&search=${searchWallets.join(",")}` : "";
  // Returning to the same URL starts a new request.
  const distributionRequest = useMemo(
    () => ({
      url: apiUrl(
        `/api/distributions?card_id=${nftId}&contract=${contract}&page=${page}${walletFilter}`
      ),
    }),
    [contract, nftId, page, walletFilter]
  );
  const fetching = distributionResult?.request !== distributionRequest;
  const distributions = distributionResult?.data ?? EMPTY_DISTRIBUTIONS;
  const totalResults = distributionResult?.count ?? 0;

  const distributionsPhases = useMemo(() => {
    const phasesSet = new Set<string>();
    distributions.forEach((d) => {
      d.phases.forEach((p) => {
        phasesSet.add(p);
      });
    });
    const phases = Array.from(phasesSet);
    phases.sort((a, b) => compareLocalized(locale, a, b));
    return phases;
  }, [distributions, locale]);

  useEffect(() => {
    setTitle(
      t(locale, "distribution.documentTitle", {
        collection: props.header,
        tokenId: formatInteger(locale, nftId),
      })
    );
  }, [locale, nftId, props.header, setTitle]);

  useEffect(() => {
    const request = new AbortController();
    const url = apiUrl(`/api/distribution_photos/${contract}/${nftId}`);
    async function loadPhotos() {
      try {
        const photos = await fetchAllPages<DistributionPhoto>(url, {
          signal: request.signal,
        });
        if (request.signal.aborted) return;
        setDistributionPhotos(photos);
        setActiveDistributionPhotoIndex(0);
      } catch (error) {
        if (request.signal.aborted) return;
        console.error(
          `Failed to fetch distribution photos for NFT ${nftId}`,
          error
        );
        setDistributionPhotos([]);
        setActiveDistributionPhotoIndex(0);
      }
    }
    void loadPhotos();
    return () => request.abort();
  }, [contract, nftId]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadDistribution() {
      try {
        const { count, data } = await fetchUrl<DBResponse<Distribution>>(
          distributionRequest.url,
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        setDistributionResult({ request: distributionRequest, count, data });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(
          `Failed to fetch distribution data for NFT ${nftId} on contract ${contract}`,
          error
        );
        setDistributionResult({
          request: distributionRequest,
          count: 0,
          data: EMPTY_DISTRIBUTIONS,
        });
      }
    }
    void loadDistribution();
    return () => controller.abort();
  }, [contract, distributionRequest, nftId]);

  function updateSearchWallets(wallets: string[]) {
    setSearchWallets(wallets);
    setPage(1);
  }

  function goToPreviousDistributionPhoto() {
    setActiveDistributionPhotoIndex((activeIndex) =>
      Math.max(activeIndex - 1, 0)
    );
  }

  function goToNextDistributionPhoto() {
    setActiveDistributionPhotoIndex((activeIndex) =>
      Math.min(activeIndex + 1, distributionPhotos.length - 1)
    );
  }

  function handleDistributionPhotoTouchStart(
    event: TouchEvent<HTMLDivElement>
  ) {
    distributionPhotoTouchStartX.current = event.touches[0]?.clientX ?? null;
  }

  function handleDistributionPhotoTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const startX = distributionPhotoTouchStartX.current;
    distributionPhotoTouchStartX.current = null;

    if (startX === null) {
      return;
    }

    const endX = event.changedTouches[0]?.clientX;
    if (endX === undefined) {
      return;
    }

    const swipeDelta = endX - startX;
    const minSwipeDistance = 40;

    if (Math.abs(swipeDelta) < minSwipeDistance) {
      return;
    }

    if (swipeDelta > 0) {
      goToPreviousDistributionPhoto();
    } else {
      goToNextDistributionPhoto();
    }
  }

  function printDistributionPhotos() {
    if (distributionPhotos.length > 0) {
      const formattedTokenId = formatInteger(locale, nftId);
      const formattedPhotoCount = formatInteger(
        locale,
        distributionPhotos.length
      );

      return (
        <div className="tw-pb-5 tw-pt-4">
          <div>
            <section
              className={styles["distributionCarousel"]}
              aria-roledescription={t(locale, "artBrowse.carousel")}
              aria-label={t(locale, "distribution.photos.carousel", {
                collection: props.header,
                tokenId: formattedTokenId,
              })}
              onTouchStart={handleDistributionPhotoTouchStart}
              onTouchEnd={handleDistributionPhotoTouchEnd}
            >
              {distributionPhotos.map((dp, index) => (
                <div
                  key={dp.id}
                  className={`tw-transition-opacity tw-duration-300 motion-reduce:tw-transition-none ${
                    index === activeDistributionPhotoIndex
                      ? "tw-block tw-opacity-100"
                      : "tw-hidden tw-opacity-0"
                  }`}
                >
                  <Image
                    unoptimized
                    priority={index === 0}
                    width={0}
                    height={0}
                    src={dp.link}
                    alt={t(locale, "distribution.photos.alt", {
                      collection: props.header,
                      tokenId: formattedTokenId,
                      photoNumber: formatInteger(locale, index + 1),
                    })}
                  />
                </div>
              ))}
              {distributionPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    className="tw-absolute tw-left-0 tw-top-1/2 tw-flex tw-h-10 tw-w-10 -tw-translate-y-1/2 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-black/70 tw-text-4xl tw-leading-none tw-text-white tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-white disabled:tw-opacity-30 desktop-hover:hover:tw-bg-black/90 motion-reduce:tw-transition-none"
                    onClick={goToPreviousDistributionPhoto}
                    disabled={activeDistributionPhotoIndex === 0}
                    aria-label={t(locale, "distribution.photos.previous")}
                  >
                    <span aria-hidden="true">&#8249;</span>
                  </button>
                  <button
                    type="button"
                    className="tw-absolute tw-right-0 tw-top-1/2 tw-flex tw-h-10 tw-w-10 -tw-translate-y-1/2 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-black/70 tw-text-4xl tw-leading-none tw-text-white tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-white disabled:tw-opacity-30 desktop-hover:hover:tw-bg-black/90 motion-reduce:tw-transition-none"
                    onClick={goToNextDistributionPhoto}
                    disabled={
                      activeDistributionPhotoIndex ===
                      distributionPhotos.length - 1
                    }
                    aria-label={t(locale, "distribution.photos.next")}
                  >
                    <span aria-hidden="true">&#8250;</span>
                  </button>
                  <div className="tw-absolute tw-bottom-2 tw-left-0 tw-right-0 tw-flex tw-justify-center tw-gap-1">
                    {distributionPhotos.map((dp, index) => (
                      <button
                        key={`distribution-photo-indicator-${dp.id}`}
                        type="button"
                        className="tw-flex tw-h-7 tw-w-11 tw-items-center tw-justify-center tw-rounded-sm tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
                        onClick={() => setActiveDistributionPhotoIndex(index)}
                        aria-label={t(locale, "distribution.photos.slide", {
                          photoNumber: formatInteger(locale, index + 1),
                          photoCount: formattedPhotoCount,
                        })}
                        aria-current={
                          index === activeDistributionPhotoIndex
                            ? "true"
                            : undefined
                        }
                      >
                        <span
                          aria-hidden="true"
                          className={`tw-block tw-h-1 tw-w-8 tw-transition-opacity motion-reduce:tw-transition-none ${
                            index === activeDistributionPhotoIndex
                              ? "tw-bg-white tw-opacity-100"
                              : "tw-bg-white tw-opacity-50"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      );
    }
    return <></>;
  }

  function getCountForPhase(d: Distribution, phase: string) {
    let count = 0;

    if (phase.toUpperCase() === "AIRDROP") {
      count = d.airdrops;
    } else {
      const p = d.allowlist.find((a) => a.phase === phase);
      count = p?.spots ?? 0;
    }

    return count ? formatInteger(locale, count) : "-";
  }

  function getSpotsForPhase(d: Distribution, phase: string) {
    if (phase.toUpperCase() === "AIRDROP") {
      return null;
    }
    const p = d.allowlist.find((a) => a.phase === phase);
    const count = p?.spots ?? 0;
    if (count > 0) {
      const spotsAirdrop = p?.spots_airdrop ?? 0;
      const spotsAllowlist = p?.spots_allowlist ?? 0;

      if (!spotsAirdrop && !spotsAllowlist) {
        return null;
      }

      return (
        <span className="tw-text-sm tw-text-iron-400">
          {spotsAirdrop > 0 ? formatInteger(locale, spotsAirdrop) : "0"}
          {" | "}
          {spotsAllowlist > 0 ? formatInteger(locale, spotsAllowlist) : "0"}
        </span>
      );
    }
    return null;
  }

  function printDistribution() {
    return (
      <>
        <ScrollToButton threshold={500} to="distribution-table" offset={0} />
        <div
          className="tw-container tw-mx-auto tw-pb-3 tw-pt-5"
          id={`distribution-table`}
        >
          <div>
            <div className="tw-flex tw-items-center tw-justify-end">
              <SearchWalletsDisplay
                searchWallets={searchWallets}
                setSearchWallets={updateSearchWallets}
                setShowSearchModal={setShowSearchModal}
              />
            </div>
          </div>
        </div>
        <div className="tw-container tw-mx-auto">
          <div className={styles["distributionsScrollContainer"]}>
            <div>
              <table className={styles["distributionsTable"]}>
                <caption className="tw-sr-only">
                  {t(locale, "distribution.table.caption", {
                    collection: props.header,
                    tokenId: formatInteger(locale, nftId),
                  })}
                </caption>
                <thead>
                  <tr>
                    <th colSpan={2} scope="colgroup">
                      <span className="tw-sr-only">
                        {t(locale, "distribution.table.walletDetails")}
                      </span>
                    </th>
                    <th
                      colSpan={distributionsPhases.length}
                      className="tw-text-center"
                      scope="colgroup"
                    >
                      {t(locale, "distribution.table.allowlistSpots")}
                    </th>
                    <th colSpan={2} className="tw-text-center" scope="colgroup">
                      {t(locale, "distribution.table.actual")}
                    </th>
                  </tr>
                  <tr>
                    <th colSpan={2} scope="colgroup">
                      {t(locale, "distribution.table.wallet")}{" "}
                      {fetching ? (
                        <DotLoader />
                      ) : (
                        <span className="tw-text-lg">
                          {t(locale, "distribution.table.walletCount", {
                            count: formatInteger(locale, totalResults),
                          })}
                        </span>
                      )}
                    </th>
                    {distributionsPhases.map((p) => (
                      <th
                        key={`${p}-header`}
                        className="tw-text-center"
                        scope="col"
                      >
                        {capitalizeEveryWord(p.replaceAll("_", " "))}
                      </th>
                    ))}
                    <th className="tw-text-center" scope="col">
                      {t(locale, "distribution.table.minted")}
                    </th>
                    <th className="tw-text-center" scope="col">
                      {t(locale, "distribution.table.total")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {distributions.map((d) => (
                    <tr key={`${d.wallet}`}>
                      <th className="tw-text-sm" scope="row">
                        {d.wallet}
                      </th>
                      <td>
                        <Address
                          wallets={[d.wallet as `0x${string}`]}
                          display={d.wallet_display}
                          hideCopy={true}
                        />
                      </td>
                      {distributionsPhases.map((p) => (
                        <td key={`${p}-${d.wallet}`} className="tw-text-center">
                          {getCountForPhase(d, p)}&nbsp;&nbsp;
                          {getSpotsForPhase(d, p)}
                        </td>
                      ))}
                      <td className="tw-text-center">
                        {d.minted === 0 ? "-" : formatInteger(locale, d.minted)}
                      </td>
                      <td className="tw-text-center">
                        {d.total_count
                          ? formatInteger(locale, d.total_count)
                          : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </>
    );
  }

  function printMintingLink() {
    if (
      areEqualAddresses(contract, MEMES_CONTRACT) &&
      (!isUpcoming || nftId <= MAX_MODELED_MINT_NUMBER)
    ) {
      return (
        <NowMintingCountdown
          nftId={nftId}
          contract={MEMES_CONTRACT}
          chainId={mainnet.id}
          hideNextDrop
          fullWidth
        />
      );
    }

    return <></>;
  }

  function printEmpty() {
    return (
      <div>
        {!isUpcoming && (
          <div className="tw-w-full">
            <UpcomingMemePage
              id={String(nftId)}
              locale={locale}
              showRevealedDrop={false}
            />
          </div>
        )}
        <div className="tw-flex tw-w-full tw-justify-center tw-pt-8">
          <div className="tw-flex tw-max-w-full tw-items-center tw-gap-3 sm:tw-gap-4">
            <Image
              unoptimized
              loading="eager"
              width={96}
              height={96}
              className="tw-h-20 tw-w-auto tw-flex-shrink-0"
              src="/SummerGlasses.svg"
              alt=""
              aria-hidden="true"
            />
            <div className="tw-min-w-0 tw-text-left tw-text-sm tw-font-medium tw-leading-6 tw-text-white sm:tw-text-base sm:tw-leading-7">
              <p className="tw-m-0">{t(locale, "distribution.empty.soon")}</p>
              <p className="tw-m-0">
                {t(locale, "distribution.empty.checkBack")}
              </p>
              <p className="tw-m-0">
                <span>{t(locale, "distribution.empty.dropUpdates")}</span>{" "}
                <a
                  href="https://x.com/6529Collections"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t(locale, "distribution.empty.xLink.ariaLabel")}
                  className="tw-text-white tw-underline tw-underline-offset-2 tw-transition-colors hover:tw-text-iron-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
                >
                  &#64;6529Collections
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function printNotFound() {
    return (
      <div>
        <div className="tw-w-full">
          {t(locale, "distribution.empty.noResults")}
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={`tailwind-scope ${styles["mainContainer"]} tw-pb-10 tw-pt-6`}
      >
        <div>
          <div>
            <div className="tw-container tw-mx-auto tw-px-3">
              <div>
                <div className={`${styles["distributionHeader"]} tw-pb-1`}>
                  <h1 className="tw-mb-0 tw-text-center">
                    {t(locale, "distribution.heading", {
                      collection: props.header,
                      tokenId: formatInteger(locale, nftId),
                    })}
                  </h1>
                  {printMintingLink()}
                </div>
              </div>
              {isUpcoming && (
                <UpcomingMemePage
                  id={String(nftId)}
                  locale={locale}
                  showRevealedDrop={false}
                />
              )}
              {printDistributionPhotos()}
              <div>
                <div>
                  {(distributions.length > 0 || searchWallets.length > 0) &&
                    printDistribution()}
                </div>
              </div>
              {!fetching && distributions.length === 0 && (
                <>{searchWallets.length > 0 ? printNotFound() : printEmpty()}</>
              )}
              {distributions.length > 0 && (
                <div>
                  <div>
                    <span className="tw-text-sm tw-text-iron-400">
                      {t(locale, "distribution.table.note")}
                    </span>
                  </div>
                </div>
              )}
              {totalResults > PAGE_SIZE && (
                <div className="tw-pt-4 tw-text-center">
                  <div>
                    <Pagination
                      page={page}
                      pageSize={PAGE_SIZE}
                      totalResults={totalResults}
                      setPage={setPage}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <SearchModalDisplay
        show={showSearchModal}
        setShow={setShowSearchModal}
        searchWallets={searchWallets}
        setSearchWallets={updateSearchWallets}
      />
    </>
  );
}
