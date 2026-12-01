"use client";

import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import Button from "@/components/utils/button/Button";
import { MEMES_CONTRACT } from "@/constants/constants";
import {
  extractAllNumbers,
  formatAddress,
  isValidPositiveInteger,
} from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import {
  ChevronDownIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import { type ChangeEvent, useId, useRef, useState } from "react";
import { formatAirdropCounts } from "./ReviewDistributionPlanTableSubscription.utils";
import {
  ReviewDistributionPlanTableSubscriptionFooterModal,
  ReviewDistributionPlanTableSubscriptionFooterTokenIdRow,
} from "./ReviewDistributionPlanTableSubscriptionFooterModal";

export type DistributionAirdropsPhase = "artist" | "team";

type CsvRow = { address: string; count: number };
type CsvFileState = { content: string; error: string | null; reading: boolean };
const emptyFile: CsvFileState = { content: "", error: null, reading: false };
const MAX_CSV_BYTES = 10 * 1024 * 1024;
const CSV_HEADER = "address,count";

function isHeaderRow(line: string): boolean {
  const columns = line.split(",").map((part) => part.trim().toLowerCase());
  return (
    columns.length === 2 && columns[0] === "address" && columns[1] === "count"
  );
}

function parseCsv(csvContent: string, locale: SupportedLocale): CsvRow[] {
  const lines = csvContent.split(/\r?\n/).filter((line) => line.trim());
  if (!lines[0]) throw new Error(t(locale, "emma.review.csvEmpty"));
  if (isHeaderRow(lines[0]))
    throw new Error(t(locale, "emma.review.csvNoHeader"));

  return lines.map((row, index) => {
    const line = formatInteger(locale, index + 1);
    const parts = row.split(",").map((part) => part.trim());
    if (parts.length !== 2)
      throw new Error(t(locale, "emma.review.csvInvalidColumns", { line }));
    const [address = "", countValue = ""] = parts;
    if (!/^0x[a-f0-9]{40}$/i.test(address)) {
      throw new Error(
        t(locale, "emma.review.csvInvalidAddress", { line, address })
      );
    }
    const count = Number(countValue);
    if (!/^[1-9]\d*$/.test(countValue) || !Number.isSafeInteger(count)) {
      throw new Error(t(locale, "emma.review.csvInvalidCount", { line }));
    }
    return { address: address.toLowerCase(), count };
  });
}

function validateCsv(
  content: string,
  fileError: string | null,
  locale: SupportedLocale
): { parsedRows: CsvRow[]; errorMessage: string | null } {
  if (fileError || !content.trim()) {
    return { parsedRows: [], errorMessage: fileError };
  }
  try {
    return { parsedRows: parseCsv(content, locale), errorMessage: null };
  } catch (error) {
    return {
      parsedRows: [],
      errorMessage:
        error instanceof Error
          ? error.message
          : t(locale, "emma.review.csvReadError"),
    };
  }
}

export function DistributionPhaseAirdropsModal(
  props: Readonly<{
    plan: AllowlistDescription;
    phase: DistributionAirdropsPhase;
    isUploading: boolean;
    handleClose(): void;
    confirmedTokenId?: string | null | undefined;
    onUpload(
      contract: string,
      tokenId: string,
      phase: DistributionAirdropsPhase,
      csvContent: string
    ): Promise<boolean>;
  }>
) {
  const locale = useBrowserLocale();
  const contract = formatAddress(MEMES_CONTRACT);
  const [tokenId, setTokenId] = useState(() => {
    const initial = extractAllNumbers(props.plan.name)[0]?.toString() ?? "";
    return isValidPositiveInteger(initial) ? initial : "";
  });
  const displayTokenId = props.confirmedTokenId ?? tokenId;
  const [method, setMethod] = useState<"file" | "paste">("file");
  const [csvFile, setCsvFile] = useState(emptyFile);
  const [pasteCsv, setPasteCsv] = useState("");
  const [showFormat, setShowFormat] = useState(false);
  const csvErrorId = useId();
  const csvHelpId = useId();
  const formatId = useId();
  const fileVersion = useRef(0);

  const isArtist = props.phase === "artist";
  const title = t(
    locale,
    isArtist ? "emma.review.uploadArtist" : "emma.review.uploadTeam"
  );
  const isFileMethod = method === "file";
  const { parsedRows, errorMessage } = validateCsv(
    isFileMethod ? csvFile.content : pasteCsv,
    isFileMethod ? csvFile.error : null,
    locale
  );
  const reading = isFileMethod && csvFile.reading;
  const valid = isValidPositiveInteger(displayTokenId) && parsedRows.length > 0;
  const describedBy = errorMessage ? csvHelpId + " " + csvErrorId : csvHelpId;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const version = ++fileVersion.current;
    const file = event.currentTarget.files?.[0];
    if (!file) {
      setCsvFile(emptyFile);
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      setCsvFile({ ...emptyFile, error: t(locale, "emma.review.csvTooLarge") });
      return;
    }

    setCsvFile({ ...emptyFile, reading: true });
    try {
      const content = (await file.text()).replace(
        /^\s*address,count[ \t]*(?:\r?\n|$)/,
        ""
      );
      if (version !== fileVersion.current) return;
      setCsvFile({
        ...emptyFile,
        content,
        error: content.trim() ? null : t(locale, "emma.review.csvEmpty"),
      });
    } catch {
      if (version === fileVersion.current)
        setCsvFile({
          ...emptyFile,
          error: t(locale, "emma.review.csvReadError"),
        });
    }
  };

  const handleUpload = async () => {
    if (!valid || reading || props.isUploading) return;
    const normalized = parsedRows
      .map(({ address, count }) => address + "," + count)
      .join("\n");
    if (
      await props.onUpload(
        MEMES_CONTRACT,
        displayTokenId,
        props.phase,
        normalized
      )
    ) {
      props.handleClose();
    }
  };

  return (
    <ReviewDistributionPlanTableSubscriptionFooterModal
      title={title}
      description={
        props.confirmedTokenId
          ? t(locale, "emma.review.modalContext", {
              contract,
              tokenId: displayTokenId,
            })
          : t(locale, "emma.review.modalContract", { contract })
      }
      onClose={props.handleClose}
      isDismissable={!props.isUploading}
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={props.handleClose}
            disabled={props.isUploading}
          >
            {t(locale, "emma.review.cancel")}
          </Button>
          <Button
            size="sm"
            onClick={handleUpload}
            loading={props.isUploading}
            disabled={reading || !valid}
            aria-label={title}
          >
            {t(
              locale,
              props.isUploading ? "emma.review.uploading" : "emma.review.upload"
            )}
          </Button>
        </>
      }
    >
      <div className="tw-flex tw-flex-col tw-gap-3">
        {!props.confirmedTokenId && (
          <ReviewDistributionPlanTableSubscriptionFooterTokenIdRow
            confirmedTokenId={props.confirmedTokenId}
            displayTokenId={displayTokenId}
            tokenId={tokenId}
            onTokenIdChange={setTokenId}
          />
        )}
        <p className="tw-m-0 tw-flex tw-items-start tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/25 tw-bg-amber-400/10 tw-px-3 tw-py-2 tw-text-sm tw-text-amber-200">
          <ExclamationTriangleIcon
            className="tw-mt-0.5 tw-size-4 tw-shrink-0"
            aria-hidden="true"
          />
          <span>
            {t(
              locale,
              isArtist ? "emma.review.replaceArtist" : "emma.review.replaceTeam"
            )}
          </span>
        </p>
        <fieldset className="tw-m-0 tw-flex tw-w-fit tw-min-w-0 tw-flex-wrap tw-gap-1 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-p-1">
          <legend className="tw-sr-only">
            {t(locale, "emma.review.csvInputMethod")}
          </legend>
          {(["file", "paste"] as const).map((value) => (
            <Button
              key={value}
              variant={method === value ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={method === value}
              disabled={props.isUploading}
              onClick={() => setMethod(value)}
            >
              {t(
                locale,
                value === "file"
                  ? "emma.review.uploadCsv"
                  : "emma.review.pasteCsv"
              )}
            </Button>
          ))}
        </fieldset>
        <input
          hidden={method !== "file"}
          type="file"
          accept=".csv,text/csv,text/plain"
          onChange={handleFileChange}
          disabled={props.isUploading}
          aria-label={t(locale, "emma.review.chooseCsv")}
          aria-describedby={describedBy}
          className="tw-w-full tw-min-w-0 tw-text-sm tw-text-iron-400 file:tw-me-2 file:tw-cursor-pointer file:tw-rounded-lg file:tw-border file:tw-border-solid file:tw-border-iron-700 file:tw-bg-iron-800 file:tw-px-3 file:tw-py-2 file:tw-text-sm file:tw-font-medium file:tw-text-iron-100 hover:file:tw-bg-iron-700"
        />
        {method === "paste" && (
          <textarea
            value={pasteCsv}
            onChange={(event) => setPasteCsv(event.target.value)}
            rows={4}
            disabled={props.isUploading}
            placeholder="0x…,20"
            aria-label={t(locale, "emma.review.pasteCsv")}
            aria-describedby={describedBy}
            aria-invalid={Boolean(errorMessage)}
            className="tw-w-full tw-resize-y tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-2 tw-font-mono tw-text-base tw-text-iron-50 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 sm:tw-text-sm"
          />
        )}
        <p id={csvHelpId} className="tw-m-0 tw-text-sm tw-text-iron-400">
          {method === "file"
            ? t(locale, "emma.review.csvFileHint", { header: CSV_HEADER })
            : t(locale, "emma.review.csvPasteHint")}
        </p>
        <div>
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={showFormat}
            aria-controls={formatId}
            className="tw-px-0 tw-text-primary-300"
            onClick={() => setShowFormat((visible) => !visible)}
          >
            <ChevronDownIcon
              aria-hidden="true"
              className={clsx(
                "tw-size-4 tw-transition-transform tw-duration-200 motion-reduce:tw-transition-none",
                showFormat && "tw-rotate-180"
              )}
            />
            {t(locale, "emma.review.csvFormat")}
          </Button>
          <div
            id={formatId}
            aria-hidden={!showFormat}
            className={clsx(
              "tw-grid tw-transition-[grid-template-rows,opacity] tw-duration-200 tw-ease-out motion-reduce:tw-transition-none",
              showFormat
                ? "tw-grid-rows-[1fr] tw-opacity-100"
                : "tw-grid-rows-[0fr] tw-opacity-0"
            )}
          >
            <div className="tw-min-h-0 tw-overflow-hidden">
              <code className="tw-mt-1 tw-block tw-break-all tw-rounded-lg tw-bg-iron-900 tw-p-2 tw-text-xs tw-text-iron-200">
                0x000000000000000000000000000000000000001a,20
              </code>
            </div>
          </div>
        </div>
        {errorMessage && (
          <p
            id={csvErrorId}
            role="alert"
            className="tw-m-0 tw-text-sm tw-text-error"
          >
            {errorMessage}
          </p>
        )}
        {parsedRows.length > 0 && (
          <output className="tw-text-sm tw-text-success">
            {formatAirdropCounts(
              locale,
              new Set(parsedRows.map(({ address }) => address)).size,
              parsedRows.reduce((total, { count }) => total + count, 0)
            )}
          </output>
        )}
      </div>
    </ReviewDistributionPlanTableSubscriptionFooterModal>
  );
}
