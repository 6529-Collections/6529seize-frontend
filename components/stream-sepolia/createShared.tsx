"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import { getStreamClient } from "@/lib/stream/client";
import { estimateCreateGas, makePreview, recordBytes, toStoredFile, type StoredFile } from "@/lib/stream/content";
import { storeFile, type WorkExtras } from "@/lib/stream/create";
import { parseSpdxId, type Draft } from "@/lib/stream/createDraft";

import { formatEth, shortAddress } from "./format";
import type { Step } from "./StepRunner";

export const FIELD_LABEL = "tw-mb-1.5 tw-block tw-text-sm tw-font-semibold tw-text-iron-200";
export const HINT = "tw-m-0 tw-mt-1.5 tw-text-xs tw-text-iron-500";
export const LINK = "tw-text-primary-300 tw-underline tw-underline-offset-4 hover:tw-text-primary-400";

type StoredFiles = { readonly media: StoredFile; readonly record: StoredFile; readonly extras: WorkExtras };

/** The licence text (another licence than CC0) and the small preview, as files, when the draft asks for them. */
async function extraFiles(draft: Draft): Promise<WorkExtras> {
  const spdxId = draft.license === "other" ? parseSpdxId(draft.spdxId) : null;
  const license = spdxId
    ? { spdxId, text: await toStoredFile(new TextEncoder().encode(draft.licenseText.trim()), "text/plain") }
    : null;
  const small = draft.preview && draft.media ? await makePreview(draft.media) : null;
  const preview = small ? await toStoredFile(small.bytes, small.mimeType) : null;
  return { license, preview };
}

/**
 * The art and its JSON record as content-store files, prepared once per run.
 * Preparing hashes the bytes in the browser; if that fails the page says so
 * and offers a retry instead of waiting for ever.
 */
export function useStoredFiles(
  draft: Draft,
  viewer: Address
): { files: StoredFiles | null; failed: boolean; retry: () => void } {
  const [files, setFiles] = useState<StoredFiles | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!draft.media) return undefined;
    let active = true;
    const media = draft.media;
    Promise.all([
      toStoredFile(media.bytes, media.mimeType),
      toStoredFile(
        recordBytes({
          name: draft.title.trim(),
          description: draft.description.trim(),
          artist: draft.artistName.trim() || shortAddress(viewer),
          year: new Date().getUTCFullYear(),
        }),
        "application/json"
      ),
      extraFiles(draft),
    ])
      .then(([mediaFile, recordFile, extras]) => {
        // A run keeps its first files, so a re-render never swaps them mid-run.
        if (active) setFiles((current) => current ?? { media: mediaFile, record: recordFile, extras });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [draft, viewer, attempt]);
  return {
    files,
    failed: failed && !files,
    retry: () => {
      setFailed(false);
      setAttempt((value) => value + 1);
    },
  };
}

/** Shown when the files could not be prepared. */
export function FilesFailed({ onRetry }: { readonly onRetry: () => void }) {
  const locale = useBrowserLocale();
  return (
    <div role="alert" className="tw-flex tw-flex-wrap tw-items-center tw-gap-3 tw-text-sm tw-text-red">
      <span>{t(locale, "streamSepolia.create.filesFailed")}</span>
      <button
        type="button"
        onClick={onRetry}
        className="tw-h-9 tw-rounded-lg tw-border-0 tw-bg-white/[0.08] tw-px-4 tw-text-sm tw-font-semibold tw-text-iron-100 hover:tw-bg-white/[0.12] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      >
        {t(locale, "streamSepolia.retry")}
      </button>
    </div>
  );
}

/** Below this the estimate rounds to nothing useful: say "less than" instead. */
const TINY_FEE = 10_000_000_000_000n;

/**
 * Said before the first confirmation: how many wallet confirmations follow at
 * most (steps already done are skipped) and roughly what they cost in test ETH.
 */
export function RunHeader({
  files,
  curated,
  newCollection,
  editions,
  confirmations,
}: {
  readonly files: StoredFiles;
  readonly curated: boolean;
  readonly newCollection: boolean;
  readonly editions: boolean;
  readonly confirmations: number;
}) {
  const locale = useBrowserLocale();
  const gasPrice = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, "gasPrice"],
    queryFn: () => getStreamClient().getGasPrice(),
    staleTime: 60_000,
  });
  const estimatedFee =
    gasPrice.data === undefined
      ? null
      : estimateCreateGas({
          mediaBytes: files.media.bytes.length,
          // The licence text and preview are stored like the record.
          recordBytes:
            files.record.bytes.length +
            (files.extras.license?.text.bytes.length ?? 0) +
            (files.extras.preview?.bytes.length ?? 0),
          curated,
          newCollection,
          editions,
        }) * gasPrice.data;
  let fee: string | null = null;
  if (estimatedFee !== null) {
    fee =
      estimatedFee < TINY_FEE
        ? t(locale, "streamSepolia.create.feeTiny", { amount: formatEth(TINY_FEE, locale) })
        : t(locale, "streamSepolia.create.feeEstimate", { amount: formatEth(estimatedFee, locale) });
  }
  return (
    <p className="tw-m-0 tw-mb-3 tw-text-sm tw-text-iron-300">
      {t(locale, "streamSepolia.create.confirmations", { count: confirmations })}
      {fee ? ` ${fee}` : null}
    </p>
  );
}

/**
 * The steps that store a run's extra files (another licence's text, the
 * preview), placed after the record. None when the work has neither.
 */
export function extraFileSteps<Context extends { readonly extras?: WorkExtras | undefined }>(
  extras: WorkExtras,
  locale: SupportedLocale
): Step<Context>[] {
  const steps: Step<Context>[] = [];
  if (extras.license) {
    steps.push({
      id: "licenseText",
      label: t(locale, "streamSepolia.create.step.licenseText"),
      help: t(locale, "streamSepolia.create.step.licenseTextHelp", { spdx: extras.license.spdxId }),
      run: async (ctx, io) => (ctx.extras?.license ? (await storeFile(ctx.extras.license.text, io)).sent : false),
    });
  }
  if (extras.preview) {
    steps.push({
      id: "preview",
      label: t(locale, "streamSepolia.create.step.preview"),
      help: t(locale, "streamSepolia.create.step.previewHelp"),
      run: async (ctx, io) => (ctx.extras?.preview ? (await storeFile(ctx.extras.preview, io)).sent : false),
    });
  }
  return steps;
}

/** Wallet confirmations the extra files add at most: each file's chunks and its registration. */
export function extraConfirmations(extras: WorkExtras): number {
  const files = [extras.license?.text, extras.preview].filter((file): file is StoredFile => !!file);
  return files.reduce((total, file) => total + file.chunks.length + 1, 0);
}
