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
import { collaboratorsOf, parseSpdxId, type Draft } from "@/lib/stream/createDraft";

import { formatEth, shortAddress } from "./format";
import type { Step } from "./StepRunner";

export const FIELD_LABEL = "tw-mb-1.5 tw-block tw-text-sm tw-font-semibold tw-text-iron-200";
export const HINT = "tw-m-0 tw-mt-1.5 tw-text-xs tw-text-iron-500";
export const LINK = "tw-text-primary-300 tw-underline tw-underline-offset-4 hover:tw-text-primary-400";

export type StoredFiles = { readonly media: StoredFile; readonly record: StoredFile; readonly extras: WorkExtras };

/** One work of a draft: the main one, or one of the more works in its package. */
type DraftWork = { readonly media: NonNullable<Draft["media"]>; readonly title: string; readonly description: string };

/** The licence text (another licence than CC0) and the small preview, as files, when the draft asks for them. */
async function extraFiles(draft: Draft, media: DraftWork["media"]): Promise<WorkExtras> {
  const spdxId = draft.license === "other" ? parseSpdxId(draft.spdxId) : null;
  const license = spdxId
    ? { spdxId, text: await toStoredFile(new TextEncoder().encode(draft.licenseText.trim()), "text/plain") }
    : null;
  const small = draft.preview ? await makePreview(media) : null;
  const preview = small ? await toStoredFile(small.bytes, small.mimeType) : null;
  return { license, preview, previewSkipped: draft.preview && !small };
}

/** A work's art, JSON record and extra files; the licence and preview choice are the draft's. */
async function workFiles(draft: Draft, work: DraftWork, viewer: Address): Promise<StoredFiles> {
  const [media, record, extras] = await Promise.all([
    toStoredFile(work.media.bytes, work.media.mimeType),
    toStoredFile(
      recordBytes({
        name: work.title.trim(),
        description: work.description.trim(),
        artist: draft.artistName.trim() || shortAddress(viewer),
        collaborators: collaboratorsOf(draft).map((entry) => entry.account),
        year: new Date().getUTCFullYear(),
      }),
      "application/json"
    ),
    extraFiles(draft, work.media),
  ]);
  return { media, record, extras };
}

/** Every work of a draft in package order: the main work first, then the more works. */
function draftWorks(draft: Draft): DraftWork[] | null {
  if (!draft.media) return null;
  const more = draft.moreWorks.map((work) => (work.media ? { ...work, media: work.media } : null));
  if (more.some((work) => work === null)) return null;
  return [{ media: draft.media, title: draft.title, description: draft.description }, ...(more as DraftWork[])];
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
  const { works, failed, retry } = useWorkFiles(draft, viewer);
  return { files: works?.[0] ?? null, failed, retry };
}

/** Every work's files (the main work first), prepared once per run. */
export function useWorkFiles(
  draft: Draft,
  viewer: Address
): { works: StoredFiles[] | null; failed: boolean; retry: () => void } {
  const [files, setFiles] = useState<StoredFiles[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const works = draftWorks(draft);
    if (!works) return undefined;
    let active = true;
    Promise.all(works.map((work) => workFiles(draft, work, viewer)))
      .then((prepared) => {
        // A run keeps its first files, so a re-render never swaps them mid-run.
        if (active) setFiles((current) => current ?? prepared);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [draft, viewer, attempt]);
  return {
    works: files,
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
  /** One work's files, or every work's in a package of several. */
  readonly files: StoredFiles | readonly StoredFiles[];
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
  const works: readonly StoredFiles[] = Array.isArray(files) ? files : [files as StoredFiles];
  const estimatedFee =
    gasPrice.data === undefined
      ? null
      : works.reduce(
          (total: bigint, work: StoredFiles, index: number) =>
            total +
            estimateCreateGas({
              mediaBytes: work.media.bytes.length,
              // The licence text and preview are stored like the record.
              recordBytes:
                work.record.bytes.length +
                (work.extras.license?.text.bytes.length ?? 0) +
                (work.extras.preview?.bytes.length ?? 0),
              curated,
              newCollection: newCollection && index === 0,
              editions,
            }),
          0n
        ) * gasPrice.data;
  let fee: string | null = null;
  if (estimatedFee !== null) {
    fee =
      estimatedFee < TINY_FEE
        ? t(locale, "streamSepolia.create.feeTiny", { amount: formatEth(TINY_FEE, locale) })
        : t(locale, "streamSepolia.create.feeEstimate", { amount: formatEth(estimatedFee, locale) });
  }
  return (
    <>
      <p className="tw-m-0 tw-mb-3 tw-text-sm tw-text-iron-300">
        {t(locale, "streamSepolia.create.confirmations", { count: confirmations })}
        {fee ? ` ${fee}` : null}
      </p>
      {works.some((work) => work.extras.previewSkipped) ? (
        <p role="status" className="tw-m-0 tw-mb-3 tw-text-sm tw-text-amber-300">
          {t(locale, "streamSepolia.create.previewSkipped")}
        </p>
      ) : null}
    </>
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
