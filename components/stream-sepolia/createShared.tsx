"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import type { PromptCount } from "@/lib/stream/batch";
import { getStreamClient } from "@/lib/stream/client";
import { estimateCreateGas, makePreview, recordBytes, toStoredFile, type StoredFile } from "@/lib/stream/content";
import type { WorkExtras } from "@/lib/stream/create";
import { collaboratorsOf, parseSpdxId, type Draft } from "@/lib/stream/createDraft";
import type { ArtPins, PinnedArt } from "@/lib/stream/ipfsArt";
import { getStreamInstance } from "@/lib/stream/instances";

import { formatEth, shortAddress } from "./format";

export const FIELD_LABEL = "tw-mb-1.5 tw-block tw-text-sm tw-font-semibold tw-text-iron-200";
export const HINT = "tw-m-0 tw-mt-1.5 tw-text-xs tw-text-iron-500";
export const LINK = "tw-text-primary-300 tw-underline tw-underline-offset-4 hover:tw-text-primary-400";

export type StoredFiles = {
  readonly media: StoredFile;
  readonly record: StoredFile;
  readonly extras: WorkExtras;
  /** The art's address on IPFS when it is stored there; `media` is then the pinned file, registered without its bytes. */
  readonly artUri: string | null;
};

/** One work of a draft: the main one, or one of the more works in its package. */
type DraftWork = { readonly media: NonNullable<Draft["media"]>; readonly title: string; readonly description: string };

/** The license text (a license other than CC0) and the small preview, as files, when the draft asks for them. */
async function extraFiles(draft: Draft, media: DraftWork["media"]): Promise<WorkExtras> {
  const spdxId = draft.license === "other" ? parseSpdxId(draft.spdxId) : null;
  const license = spdxId
    ? { spdxId, text: await toStoredFile(new TextEncoder().encode(draft.licenseText.trim()), "text/plain") }
    : null;
  const small = draft.preview ? await makePreview(media) : null;
  const preview = small ? await toStoredFile(small.bytes, small.mimeType) : null;
  return { license, preview, previewSkipped: draft.preview && !small };
}

/**
 * A work's art, JSON record and extra files; the license and preview choice are the draft's.
 * Art pinned on IPFS is the pinned bytes, so the work records the hash of what its address serves.
 */
async function workFiles(draft: Draft, work: DraftWork, viewer: Address, pin: PinnedArt | null): Promise<StoredFiles> {
  const art = pin ?? work.media;
  const [media, record, extras] = await Promise.all([
    toStoredFile(art.bytes, art.mimeType),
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
  return { media, record, extras, artUri: pin?.uri ?? null };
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
 * and offers a retry instead of waiting forever.
 */
export function useStoredFiles(
  draft: Draft,
  viewer: Address,
  pins?: ArtPins | null
): { files: StoredFiles | null; failed: boolean; retry: () => void } {
  const { works, failed, retry } = useWorkFiles(draft, viewer, pins);
  return { files: works?.[0] ?? null, failed, retry };
}

/** Every work's files (the main work first), prepared once per run. `pins` holds the art already pinned on IPFS, by work. */
export function useWorkFiles(
  draft: Draft,
  viewer: Address,
  pins?: ArtPins | null
): { works: StoredFiles[] | null; failed: boolean; retry: () => void } {
  const [files, setFiles] = useState<StoredFiles[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const works = draftWorks(draft);
    if (!works) return undefined;
    let active = true;
    Promise.all(works.map((work, index) => workFiles(draft, work, viewer, pins?.[index] ?? null)))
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
  }, [draft, viewer, pins, attempt]);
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
 * How many times the wallet will ask during a run, counted from what the
 * chain holds now (pieces of files already stored, a package already
 * accepted). `key` names the run; `read` counts. Null while it is read, or if
 * the read fails: the run then shows every step and no count.
 */
export function usePromptCount(key: readonly unknown[], read: () => Promise<PromptCount>): { count: PromptCount | null; ready: boolean } {
  const query = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, getStreamInstance().name, "createPrompts", ...key],
    queryFn: read,
    // Read once per run and never again while it is on screen: the run's list of steps is built
    // from this count, and a new count halfway (after the art is stored, say) would change the
    // list under the artist. The steps read the chain again themselves.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });
  return { count: query.data ?? null, ready: !query.isLoading };
}

/**
 * Said before the first prompt: how many times the wallet will ask (to sign,
 * which costs nothing, and to send) and roughly what the run costs in test ETH.
 */
export function RunHeader({
  files,
  curated,
  newCollection,
  editions,
  prompts,
}: {
  /** One work's files, or every work's in a package of several. */
  readonly files: StoredFiles | readonly StoredFiles[];
  readonly curated: boolean;
  readonly newCollection: boolean;
  readonly editions: boolean;
  /** The wallet prompts the run asks for; null when they could not be counted. */
  readonly prompts: PromptCount | null;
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
              // The license text and preview are stored like the record.
              recordBytes:
                work.record.bytes.length +
                (work.extras.license?.text.bytes.length ?? 0) +
                (work.extras.preview?.bytes.length ?? 0),
              curated,
              newCollection: newCollection && index === 0,
              editions,
              artOnIpfs: work.artUri !== null,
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
  let asks: string | null = null;
  if (prompts) {
    asks =
      prompts.signatures > 0
        ? t(locale, "streamSepolia.create.prompts", { signatures: prompts.signatures, transactions: prompts.transactions })
        : t(locale, "streamSepolia.create.promptsSendOnly", { transactions: prompts.transactions });
  }
  return (
    <>
      {asks || fee ? (
        <p className="tw-m-0 tw-mb-3 tw-text-sm tw-text-iron-300">
          {asks}
          {asks && fee ? " " : null}
          {fee}
        </p>
      ) : null}
      {works.some((work) => work.extras.previewSkipped) ? (
        <p role="status" className="tw-m-0 tw-mb-3 tw-text-sm tw-text-amber-300">
          {t(locale, "streamSepolia.create.previewSkipped")}
        </p>
      ) : null}
    </>
  );
}
