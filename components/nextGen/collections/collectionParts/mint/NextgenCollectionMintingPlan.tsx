"use client";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/nextgen-gallery";
import "@/i18n/namespaces/nextgen-actions";
import {
  LocalizedNextgenGalleryNextGenStartDate,
  LocalizedNextgenGalleryNextGenEndDate,
} from "@/components/localized-static/sitewide-ui/nextgen-gallery";

import NativeSelect from "@/components/utils/select/NativeSelect";
import DropdownToolbar from "@/components/utils/select/dropdown/DropdownToolbar";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { NextGenCollection } from "@/entities/INextgen";
import type { ApiNextgenAllowlistEntry } from "@/generated/models/ApiNextgenAllowlistEntry";
import type { ApiNextgenAllowlistPage } from "@/generated/models/ApiNextgenAllowlistPage";
import type { ApiNextgenAllowlistPhase } from "@/generated/models/ApiNextgenAllowlistPhase";
import { areEqualAddresses } from "@/helpers/Helpers";
import { Time } from "@/helpers/time";
import { commonApiFetch } from "@/services/api/common-api";
import Pagination from "@/components/pagination/Pagination";
import {
  SearchModalDisplay,
  SearchWalletsDisplay,
} from "@/components/searchModal/SearchModal";
import NextGenCollectionHeader, {
  NextGenBackToCollectionPageLink,
} from "../NextGenCollectionHeader";
import { getJsonData } from "./NextGenMintWidget";

const PdfViewer = dynamic(() => import("../../../../pdfViewer/PdfViewer"), {
  ssr: false,
});

interface Props {
  collection: NextGenCollection;
}

const PAGE_SIZE = 100;

export default function NextgenCollectionMintingPlan(props: Readonly<Props>) {
  const locale = useBrowserLocale();

  const [phasesSet, setPhasesSet] = useState(false);
  const [phases, setPhases] = useState<ApiNextgenAllowlistPhase[]>([]);

  const [selectedPhase, setSelectedPhase] =
    useState<ApiNextgenAllowlistPhase>();

  const allowlistScrollTarget = useRef<HTMLElement>(null);
  const [allowlist, setAllowlist] = useState<ApiNextgenAllowlistEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [allowlistLoaded, setAllowlistLoaded] = useState(false);

  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchWallets, setSearchWallets] = useState<string[]>([]);

  function adjustSpots(address: string | null, keccak: string | null) {
    const addressEntries = allowlist.filter((al) =>
      areEqualAddresses(al.address, address)
    );
    const index = addressEntries.findIndex((al) => al.keccak === keccak);
    const spots = addressEntries[index]?.spots;
    return index > 0 && typeof spots === "number"
      ? spots - (addressEntries[index - 1]?.spots ?? 0)
      : spots;
  }

  useEffect(() => {
    void commonApiFetch<ApiNextgenAllowlistPhase[]>({
      endpoint: `nextgen/allowlist_phases/${props.collection.id}?page_size=250`,
    })
      .then((collections) => {
        setPhases(collections.toSorted((a, b) => a.start_time - b.start_time));
        setPhasesSet(true);
      })
      .catch((cause: unknown) => {
        console.error("Unable to load NextGen allowlist phases", cause);
      });
  }, []);

  function fetchAllowlist(mypage: number) {
    setAllowlistLoaded(false);
    const filters = [];
    if (searchWallets.length > 0) {
      filters.push(`&address=${searchWallets.join(",")}`);
    }
    void commonApiFetch<ApiNextgenAllowlistPage>({
      endpoint: `nextgen/${props.collection.id}/allowlist_merkle/${
        selectedPhase?.merkle_root ?? ""
      }?page_size=${PAGE_SIZE}&page=${mypage}${filters}`,
    })
      .then((response) => {
        setTotalResults(response.count);
        setAllowlist(response.data);
        setAllowlistLoaded(true);
      })
      .catch((cause: unknown) => {
        console.error("Unable to load NextGen allowlist entries", cause);
      });
  }

  useEffect(() => {
    fetchAllowlist(page);
  }, [page]);

  useEffect(() => {
    if (page > 1) {
      setPage(1);
    } else {
      fetchAllowlist(1);
    }
  }, [selectedPhase, searchWallets]);

  function printPhaseDateTime(date: Time) {
    if (date.toMillis() === 0) {
      return (
        <span className="tw-font-semibold tw-text-white">
          {t(locale, "nextgenGallery.phaseDateUnavailable")}
        </span>
      );
    }
    return (
      <span className="tw-font-semibold tw-text-white">
        {date.toIsoDateString()} {date.toIsoTimeString()} UTC
      </span>
    );
  }

  function printPhase(phaseName: string, start: number, end: number) {
    const startTime = Time.seconds(start);
    const endTime = Time.seconds(end);
    return (
      <article
        key={`${phaseName}-${start}-${end}`}
        className="tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900/80 tw-p-5"
      >
        <h3 className="tw-mb-4 tw-mt-0 tw-text-lg tw-font-semibold tw-text-white">
          {phaseName}
        </h3>
        <dl className="tw-m-0 tw-grid tw-gap-3">
          <div className="tw-grid tw-gap-1">
            <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400">
              <LocalizedNextgenGalleryNextGenStartDate />
            </dt>
            <dd className="tw-m-0 tw-text-sm">
              {printPhaseDateTime(startTime)}
            </dd>
          </div>
          <div className="tw-grid tw-gap-1">
            <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400">
              <LocalizedNextgenGalleryNextGenEndDate />
            </dt>
            <dd className="tw-m-0 tw-text-sm">{printPhaseDateTime(endTime)}</dd>
          </div>
        </dl>
      </article>
    );
  }

  return (
    <div className="tw-mx-auto tw-w-full tw-max-w-[1400px] tw-px-4 tw-pb-12 md:tw-px-6 lg:tw-px-8">
      <section className="tw-py-6 sm:tw-py-8">
        <NextGenBackToCollectionPageLink collection={props.collection} />
        <div className="tw-mt-2">
          <NextGenCollectionHeader
            collection={props.collection}
            contained={false}
            compact={true}
            show_links={true}
          />
        </div>
      </section>

      <section>
        <h2 className="tw-mb-5 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-3xl">
          {t(locale, "nextgenGallery.labelDistributionPlan")}
        </h2>
        <div className="tw-grid tw-grid-cols-1 tw-gap-4 sm:tw-grid-cols-2 lg:tw-grid-cols-3">
          <h3 className="tw-col-span-full tw-mb-0 tw-text-lg tw-font-semibold tw-text-white">
            {t(locale, "nextgenGallery.labelPhases")}
          </h3>
          {phases.map((phase) =>
            printPhase(phase.phase, phase.start_time, phase.end_time)
          )}
          {phasesSet &&
            printPhase(
              t(locale, "nextgenActions.publicPhase"),
              props.collection.public_start,
              props.collection.public_end
            )}
        </div>
      </section>

      {props.collection.distribution_plan && (
        <section className="tw-pt-8">
          <PdfViewer
            file={props.collection.distribution_plan}
            name={t(locale, "nextgenActions.planName", {
              collection: props.collection.name,
            })}
          />
        </section>
      )}

      <section className="tw-pt-8" ref={allowlistScrollTarget}>
        <div className="tw-mb-4 tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between">
          <h3 className="tw-mb-0 tw-text-lg tw-font-semibold tw-text-white">
            {t(locale, "nextgenGallery.labelAllowlist")}
          </h3>
          <DropdownToolbar className="tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row sm:tw-items-center">
            <label className="tw-grid tw-gap-1">
              <span className="tw-sr-only">
                {t(locale, "nextgenGallery.labelFilterByPhase")}
              </span>
              <NativeSelect
                variant="regular"
                value={selectedPhase?.phase ?? ""}
                onChange={(event) => {
                  const nextPhase = phases.find(
                    (phase) => phase.phase === event.target.value
                  );
                  setSelectedPhase(nextPhase);
                }}
                metrics={{ text: "base" }}
                className="tw-[color-scheme:dark]"
              >
                <option value="" className="tw-bg-black tw-text-white">
                  {t(locale, "nextgenGallery.labelAllPhases")}
                </option>
                {phases.map((p) => (
                  <option
                    key={`filter-${p.phase}`}
                    value={p.phase}
                    className="tw-bg-black tw-text-white"
                  >
                    {p.phase}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <SearchWalletsDisplay
              searchWallets={searchWallets}
              setSearchWallets={setSearchWallets}
              setShowSearchModal={setShowSearchModal}
            />
          </DropdownToolbar>
        </div>

        <div className="tw-no-scrollbar tw-overflow-x-auto tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900/80">
          <table className="tw-w-full tw-min-w-[760px] tw-border-collapse">
            <thead>
              <tr className="tw-border-0 tw-border-b tw-border-solid tw-border-white/10 tw-text-left tw-text-xs tw-uppercase tw-tracking-wide tw-text-iron-400">
                <th className="tw-px-4 tw-py-3 tw-font-semibold">
                  {t(locale, "nextgenActions.addressCount", {
                    count: formatInteger(locale, totalResults),
                  })}
                </th>
                <th className="tw-px-4 tw-py-3 tw-text-center tw-font-semibold">
                  {t(locale, "nextgenGallery.labelPhase")}
                </th>
                <th className="tw-px-4 tw-py-3 tw-text-center tw-font-semibold">
                  {t(locale, "nextgenGallery.labelSpots")}
                </th>
                <th className="tw-px-4 tw-py-3 tw-text-center tw-font-semibold">
                  {t(locale, "nextgenGallery.labelData")}
                </th>
              </tr>
            </thead>
            <tbody>
              {!allowlistLoaded && (
                <tr>
                  <td
                    colSpan={4}
                    className="tw-px-4 tw-py-8 tw-text-center tw-text-iron-400"
                  >
                    {t(locale, "nextgenGallery.statusLoadingAllowlist")}
                  </td>
                </tr>
              )}
              {allowlistLoaded && allowlist.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="tw-px-4 tw-py-8 tw-text-center tw-text-iron-400"
                  >
                    {t(locale, "nextgenGallery.emptyAllowlistFilterResults")}
                  </td>
                </tr>
              )}
              {allowlistLoaded &&
                allowlist.map((al) => (
                  <tr
                    key={`${al.address}-${al.spots}-${al.info}`}
                    className="tw-border-0 tw-border-b tw-border-solid tw-border-white/5 last:tw-border-b-0 hover:tw-bg-white/[0.03]"
                  >
                    <td className="tw-px-4 tw-py-3">
                      {al.address && (
                        <Link
                          href={`/${al.address}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="tw-no-underline hover:tw-underline"
                        >
                          {al.wallet_display && `${al.wallet_display} - `}
                          {al.address}
                        </Link>
                      )}
                    </td>
                    <td className="tw-px-4 tw-py-3 tw-text-center">
                      {al.phase}
                    </td>
                    <td className="tw-px-4 tw-py-3 tw-text-center">
                      {adjustSpots(al.address, al.keccak)}
                    </td>
                    <td className="tw-px-4 tw-py-3">
                      <div className="tw-flex tw-justify-center">
                        {al.keccak !== null &&
                          al.info !== null &&
                          getJsonData(al.keccak, al.info)}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {totalResults > PAGE_SIZE && allowlistLoaded && (
          <div className="tw-py-5 tw-text-center">
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              totalResults={totalResults}
              setPage={function (newPage: number) {
                setPage(newPage);
                if (allowlistScrollTarget.current) {
                  allowlistScrollTarget.current.scrollIntoView({
                    behavior: "smooth",
                  });
                }
              }}
            />
          </div>
        )}
      </section>
      <SearchModalDisplay
        show={showSearchModal}
        setShow={setShowSearchModal}
        searchWallets={searchWallets}
        setSearchWallets={setSearchWallets}
      />
    </div>
  );
}
