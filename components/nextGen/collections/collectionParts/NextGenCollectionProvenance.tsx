"use client";

import "@/i18n/namespaces/controls-feedback";
import type { MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/nextgen-gallery";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/collection-delegation";
import { getMessageLocale, t } from "@/i18n/messages";
import { formatActivityTime } from "@/components/latest-activity/formatActivityTime";
import LatestActivityRow, {
  printGas,
  printRoyalties,
} from "@/components/latest-activity/LatestActivityRow";
import {
  NEXTGEN_CHAIN_ID,
  NEXTGEN_CORE,
} from "@/components/nextGen/nextgen_contracts";
import Pagination from "@/components/pagination/Pagination";
import { NULL_ADDRESS } from "@/constants/constants";
import type { NextGenCollection, NextGenLog } from "@/entities/INextgen";
import type { ApiNextgenCollectionOnlyLog } from "@/generated/models/ApiNextgenCollectionOnlyLog";
import type { ApiNextgenCollectionLogsPage } from "@/generated/models/ApiNextgenCollectionLogsPage";
import type { Transaction } from "@/entities/ITransaction";
import {
  areEqualAddresses,
  formatAddress,
  getTransactionLink,
} from "@/helpers/Helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { DATA_TABLE_INTERACTIVE_ROW_CLASS_NAME } from "@/components/utils/table/tableStyles";
import {
  faChevronRight,
  faExternalLinkSquare,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  getNextGenIconUrl,
  getNextGenImageUrl,
} from "../nextgenToken/NextGenTokenImage";

interface Props {
  collection: NextGenCollection;
}

const PAGE_SIZE = 20;
const MAX_FALLBACK_SUMMARY_LENGTH = 160;
const SCRIPT_UPDATE_PATTERN = /^Script at index\s+(\d+)\s+updated/i;
const CELL_CLASSES =
  "tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3 tw-align-middle tw-text-sm tw-font-medium tw-leading-5";

type CollectionProvenanceLog = NextGenLog | ApiNextgenCollectionOnlyLog;

function normalizeLogText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function getCollectionLogSummary(
  log: CollectionProvenanceLog,
  locale: MessageLocale
): string {
  const heading = normalizeLogText(log.heading);
  if (heading) {
    return heading;
  }

  const logText = normalizeLogText(log.log);
  const scriptUpdateMatch = SCRIPT_UPDATE_PATTERN.exec(logText);
  if (scriptUpdateMatch?.[1]) {
    return t(locale, "controlsFeedback.collection.script", {
      index: scriptUpdateMatch[1],
    });
  }

  if (logText.length <= MAX_FALLBACK_SUMMARY_LENGTH) {
    return logText || t(locale, "controlsFeedback.collection.updated");
  }

  return `${logText.slice(0, MAX_FALLBACK_SUMMARY_LENGTH - 1).trimEnd()}…`;
}

function getCollectionLogDetails(
  log: CollectionProvenanceLog,
  summary: string
): string | undefined {
  const logText = normalizeLogText(log.log);
  if (!logText || logText === summary) {
    return undefined;
  }
  return logText;
}

function getActivityTransaction(log: NextGenLog): Transaction | undefined {
  if (
    typeof log.token_id !== "number" ||
    !log.from_address ||
    !log.to_address
  ) {
    return undefined;
  }

  return {
    created_at: new Date(log.created_at),
    transaction: log.transaction,
    block: log.block,
    transaction_date: new Date(log.block_timestamp * 1000),
    from_address: log.from_address as `0x${string}`,
    from_display: log.from_display || undefined,
    to_address: log.to_address as `0x${string}`,
    to_display: log.to_display || undefined,
    contract: NEXTGEN_CORE[NEXTGEN_CHAIN_ID],
    token_id: log.token_id,
    token_count: 1,
    value: log.value ?? 0,
    royalties: log.royalties ?? 0,
    gas_gwei: log.gas_gwei ?? 0,
    gas_price: log.gas_price ?? 0,
    gas_price_gwei: log.gas_price_gwei ?? 0,
    gas: log.gas ?? 0,
  };
}

export default function NextGenCollectionProvenance(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const scrollTarget = useRef<HTMLDivElement>(null);
  const [logs, setLogs] = useState<NextGenLog[]>([]);
  const [logsLoaded, setLogsLoaded] = useState(false);
  const [logsError, setLogsError] = useState(false);
  const [totalResults, setTotalResults] = useState(0);
  const [page, setPage] = useState(1);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    let isCurrentRequest = true;
    setLogsLoaded(false);
    setLogsError(false);
    setLogs([]);

    void commonApiFetch<ApiNextgenCollectionLogsPage>({
      endpoint: `nextgen/collections/${props.collection.id}/logs?page_size=${PAGE_SIZE}&page=${page}`,
    })
      .then((response) => {
        if (!isCurrentRequest) return;
        setTotalResults(response.count);
        setLogs(response.data);
        setLogsLoaded(true);
      })
      .catch((error) => {
        if (!isCurrentRequest) return;
        console.error("Failed to fetch NextGen collection provenance", error);
        setTotalResults(0);
        setLogsError(true);
        setLogsLoaded(true);
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [page, props.collection.id, requestVersion]);

  return (
    <div className="tw-w-full" ref={scrollTarget}>
      <div className="tw-overflow-x-auto">
        <table className="tw-w-full tw-min-w-[760px] tw-border-collapse">
          <tbody>
            {!logsLoaded && (
              <tr>
                <td
                  colSpan={4}
                  className="tw-border-0 tw-p-6 tw-text-center tw-text-base tw-text-iron-300"
                >
                  {t(
                    locale,
                    "nextgenGallery.provenance.loadingProvenanceStatus"
                  )}
                </td>
              </tr>
            )}
            {logsError && (
              <tr>
                <td colSpan={4} className="tw-border-0 tw-p-6">
                  <div
                    role="alert"
                    className="tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-3 tw-text-base tw-text-error"
                  >
                    <span>
                      {t(
                        locale,
                        "nextgenGallery.provenance.provenanceLoadError"
                      )}
                    </span>
                    <button
                      type="button"
                      className="tw-rounded-lg tw-border tw-border-solid tw-border-iron-500 tw-bg-iron-800 tw-px-3 tw-py-2 tw-text-sm tw-font-semibold tw-text-white tw-transition-colors hover:tw-bg-iron-700 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                      onClick={() =>
                        setRequestVersion((version) => version + 1)
                      }
                    >
                      {t(locale, "common.retry")}
                    </button>
                  </div>
                </td>
              </tr>
            )}
            {logsLoaded && !logsError && logs.length === 0 && (
              <tr>
                <td
                  colSpan={4}
                  className="tw-border-0 tw-p-6 tw-text-center tw-text-base tw-text-iron-300"
                >
                  {t(
                    locale,
                    "nextgenGallery.provenance.noProvenanceEntriesFound"
                  )}
                </td>
              </tr>
            )}
            {logs.map((log) => {
              const transaction = getActivityTransaction(log);
              return transaction ? (
                <LatestActivityRow
                  key={`${log.id}`}
                  tr={transaction}
                  nextgen_collection={props.collection}
                  showNftIdentity
                />
              ) : (
                <NextGenCollectionProvenanceRow
                  key={`${log.id}`}
                  collection={props.collection}
                  log={log}
                />
              );
            })}
          </tbody>
        </table>
      </div>
      {totalResults > PAGE_SIZE && logsLoaded && !logsError && (
        <div className="tw-pb-3 tw-pt-2 tw-text-center">
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalResults={totalResults}
            setPage={(newPage: number) => {
              setPage(newPage);
              scrollTarget.current?.scrollIntoView({ behavior: "smooth" });
            }}
          />
        </div>
      )}
    </div>
  );
}

export function NextGenCollectionProvenanceRow(
  props: Readonly<{
    collection: NextGenCollection;
    log: CollectionProvenanceLog;
    disable_link?: boolean | undefined;
    odd?: boolean | undefined;
  }>
) {
  const uiLocale = useBrowserLocale();

  const log = props.log;
  const transactionFields = "from_address" in log ? log : undefined;
  const escapedCollectionName = props.collection.name.replace(
    /[-\/\\^$*+?.()|[\]{}]/g,
    "\\$&"
  );
  const transactionMatch = new RegExp(
    String.raw`(${escapedCollectionName} #(\d+))`
  ).exec(log.log);
  const isTransaction = Boolean(
    transactionMatch?.[1] &&
    transactionMatch[2] &&
    typeof transactionMatch.index === "number"
  );

  const printAddress = (
    label:
      | "delegation.collection.walletChecker.columns.from"
      | "delegation.collection.walletChecker.columns.to",
    address: string,
    display: string | null
  ) => (
    <dl className="tw-m-0 tw-flex tw-items-center tw-gap-1">
      <dt className="tw-font-medium" lang={getMessageLocale(uiLocale, label)}>
        {t(uiLocale, label)}
      </dt>
      <dd className="tw-m-0">
        <Link
          href={`/${address}`}
          className="tw-font-semibold tw-text-white tw-underline tw-underline-offset-2 hover:tw-text-white hover:tw-opacity-80"
        >
          {display?.trim() ? display.trim() : formatAddress(address)}
        </Link>
      </dd>
    </dl>
  );

  const printParsedLog = () => {
    const match = transactionMatch;
    if (!match?.[1] || !match[2] || typeof match.index !== "number") {
      return log.heading;
    }

    const beforeMatch = log.log.substring(0, match.index);
    const afterMatch = log.log
      .substring(match.index + match[1].length)
      .trimStart();
    const tokenId = props.collection.id * 10000000000 + Number(match[2]);
    const tokenContent = (
      <span className="tw-inline-flex tw-items-center tw-gap-2">
        <span>{match[1]}</span>
        <Image
          unoptimized
          width={40}
          height={40}
          src={getNextGenIconUrl(tokenId)}
          alt={`${props.collection.name} #${match[2]}`}
          className="tw-h-10 tw-w-12 tw-rounded-sm tw-object-contain"
          onError={({ currentTarget }) => {
            if (currentTarget.src === getNextGenIconUrl(tokenId)) {
              currentTarget.src = getNextGenImageUrl(tokenId);
            }
          }}
        />
      </span>
    );

    return (
      <div className="tw-flex tw-items-center tw-gap-1 tw-whitespace-nowrap">
        {beforeMatch && <span>{beforeMatch}</span>}
        {props.disable_link ? (
          tokenContent
        ) : (
          <Link
            href={`/nextgen/token/${tokenId}`}
            className="tw-rounded-sm tw-text-white tw-no-underline hover:tw-text-white hover:tw-opacity-80 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
            onClick={(event) => event.stopPropagation()}
          >
            {tokenContent}
          </Link>
        )}
        {afterMatch && <span>{afterMatch}</span>}
        {transactionFields?.from_address &&
          (areEqualAddresses(transactionFields.from_address, NULL_ADDRESS) ? (
            <span>{t(uiLocale, "nextgenGallery.minted")}</span>
          ) : (
            printAddress(
              "delegation.collection.walletChecker.columns.from",
              transactionFields.from_address,
              transactionFields.from_display
            )
          ))}
        {transactionFields?.to_address &&
          printAddress(
            "delegation.collection.walletChecker.columns.to",
            transactionFields.to_address,
            transactionFields.to_display
          )}
      </div>
    );
  };

  const transactionTools = (
    <span className="tw-flex tw-flex-shrink-0 tw-items-center tw-gap-3 tw-pl-4">
      {isTransaction &&
        transactionFields?.from_address &&
        printRoyalties(
          transactionFields.value ?? 0,
          transactionFields.royalties ?? 0,
          transactionFields.from_address,
          "22px"
        )}
      {isTransaction &&
        transactionFields &&
        printGas(
          transactionFields.gas ?? 0,
          transactionFields.gas_gwei ?? 0,
          transactionFields.gas_price_gwei ?? 0,
          "tw-h-4 tw-w-4 tw-cursor-pointer tw-text-iron-400 tw-transition-colors hover:tw-text-white"
        )}
      <Link
        href={getTransactionLink(NEXTGEN_CHAIN_ID, log.transaction)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t(
          uiLocale,
          "nextgenGallery.actionViewTransactionOnEtherscan"
        )}
        className="tw-inline-flex tw-h-9 tw-w-9 tw-items-center tw-justify-center tw-rounded-md tw-text-iron-400 hover:tw-bg-white/5 hover:tw-text-white focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        onClick={(event) => event.stopPropagation()}
      >
        <FontAwesomeIcon
          className="tw-h-4 tw-w-4"
          icon={faExternalLinkSquare}
        />
      </Link>
    </span>
  );

  // Disclosure and script recognition depend on the original event, regardless
  // of where this language puts the script number.
  const original = getCollectionLogSummary(log, "en-US");
  const details = getCollectionLogDetails(log, original);
  const isScriptUpdate = SCRIPT_UPDATE_PATTERN.test(original);
  const summary = getCollectionLogSummary(log, uiLocale);

  const printCollectionEvent = () => {
    if (isTransaction) {
      return printParsedLog();
    }

    if (!details) {
      return (
        <span className="tw-min-w-0 tw-flex-1 tw-break-words">{summary}</span>
      );
    }

    return (
      <details className="tw-group tw-min-w-0 tw-flex-1">
        <summary className="tw-flex tw-min-h-8 tw-cursor-pointer tw-list-none tw-items-center tw-gap-2 tw-rounded-md tw-py-1 tw-text-white focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 [&::-webkit-details-marker]:tw-hidden">
          <FontAwesomeIcon
            aria-hidden="true"
            className="tw-h-3 tw-w-3 tw-flex-none tw-text-iron-400 tw-transition-transform tw-duration-200 group-open:tw-rotate-90 motion-reduce:tw-transition-none"
            icon={faChevronRight}
          />
          <span className="tw-min-w-0 tw-break-words">{summary}</span>
        </summary>
        <div className="tw-ml-5 tw-mt-2 tw-rounded-lg tw-bg-black/20 tw-p-3 tw-text-sm tw-font-normal tw-leading-6 tw-text-iron-300">
          {isScriptUpdate && (
            <p className="tw-mb-2 tw-mt-0 tw-text-xs tw-leading-5 tw-text-iron-400">
              {t(uiLocale, "nextgenGallery.nextGenScriptChunkingNote")}
            </p>
          )}
          <p className="tw-m-0 tw-max-h-48 tw-overflow-auto tw-whitespace-pre-wrap tw-break-all tw-pr-2 tw-scrollbar-thin tw-scrollbar-track-transparent tw-scrollbar-thumb-iron-700">
            {details}
          </p>
        </div>
      </details>
    );
  };

  return (
    <tr className={`tw-h-16 ${DATA_TABLE_INTERACTIVE_ROW_CLASS_NAME}`}>
      <td
        className={`${CELL_CLASSES} tw-w-px tw-whitespace-nowrap tw-text-iron-300`}
      >
        {formatActivityTime(
          uiLocale,
          log.block_timestamp * 1000,
          "transaction"
        )}
      </td>
      <td colSpan={3} className={`${CELL_CLASSES} tw-text-white`}>
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
          {printCollectionEvent()}
          {transactionTools}
        </div>
      </td>
    </tr>
  );
}
