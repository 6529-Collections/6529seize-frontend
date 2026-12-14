"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream-sepolia";
import type { StoredFile } from "@/lib/stream/content";
import { storeFile } from "@/lib/stream/create";
import { parseCap, type Draft } from "@/lib/stream/createDraft";
import { CreateRunError } from "@/lib/stream/createErrors";
import {
  acceptCuratedPackage,
  completeCuratedRecord,
  curatedPreflight,
  ensureCollection,
  openCuratedEdition,
  registerCuratedPackage,
  startCuratedSale,
  type CuratedWorkContext,
} from "@/lib/stream/curatedCreate";
import { prepareCuratedPackage } from "@/lib/stream/curatedPackage";
import { getStreamInstance } from "@/lib/stream/instances";

import { extraConfirmations, FilesFailed, LINK, RunHeader, useWorkFiles, type StoredFiles } from "./createShared";
import type { CreatedWork } from "./CuratedRun";
import { errorNameOf } from "./sendStreamTx";
import { StepRunner, type Step } from "./StepRunner";
import { StreamLoading } from "./StreamLoading";
import { workHref } from "./StreamNav";
import { KNOWN_ERRORS } from "./TxStatus";
import { useEditionCloseOffset } from "./useStreamData";

/** Every work of the package, in package order; the first is the work the form describes. */
interface PackageRunContext {
  readonly runs: CuratedWorkContext[];
}

const PREFLIGHT_MESSAGES: Record<string, MessageKey> = {
  gateClosed: "streamSepolia.tx.error.gateClosed",
  contentMinted: "streamSepolia.tx.error.contentMinted",
  contentReserved: "streamSepolia.tx.error.contentReserved",
  itemBarred: "streamSepolia.tx.error.itemBarred",
  invalidSplit: "streamSepolia.tx.error.invalidSplit",
  duplicateArt: "streamSepolia.tx.error.duplicateArt",
};

/**
 * Checks every work before anything is paid for: the gate, whether the art
 * was minted before, and, on the `r10` instance, the registry's preview of
 * each item. Two works with the same art are refused here, because only one
 * of them could be minted.
 */
async function packagePreflight(works: readonly StoredFiles[], editionCap: number | null, account: Address) {
  const hashes = works.map((work) => work.media.sha256.toLowerCase());
  if (new Set(hashes).size !== hashes.length) throw new CreateRunError("duplicateArt", "two works use the same art");
  let sharedCollectionId: bigint | null = null;
  // One work at a time keeps the public RPC within its rate limit.
  for (const work of works) {
    const result = await curatedPreflight({ media: work.media, record: work.record, editionCap, extras: work.extras, account });
    sharedCollectionId = result.sharedCollectionId;
  }
  return { sharedCollectionId };
}

/** "Create several NFTs on 6529 Stream" in one package: one approval and one acceptance, then a sale per work. */
export function CuratedPackageRun({
  draft,
  viewer,
  onDone,
}: {
  readonly draft: Draft;
  readonly viewer: Address;
  readonly onDone: (work: CreatedWork) => void;
}) {
  const locale = useBrowserLocale();
  const { works, failed, retry } = useWorkFiles(draft, viewer);
  const editionCap = draft.editions ? (parseCap(draft.cap) ?? 0) : null;
  const check = useQuery({
    queryKey: [
      QueryKey.STREAM_SEPOLIA,
      getStreamInstance().name,
      "curatedPackagePreflight",
      (works ?? []).map((work) => `${work.media.sha256}:${work.record.sha256}`).join(","),
      editionCap,
      viewer.toLowerCase(),
    ],
    queryFn: () => packagePreflight(works ?? [], editionCap, viewer),
    enabled: !!works,
    retry: (count, error) => !(error instanceof CreateRunError) && count < 2,
    staleTime: 60_000,
  });
  if (failed) return <FilesFailed onRetry={retry} />;
  if (!works || check.isLoading) return <StreamLoading onRetry={works ? () => void check.refetch() : undefined} />;
  if (check.error || !check.data) {
    const key = check.error instanceof CreateRunError ? PREFLIGHT_MESSAGES[check.error.errorName] : KNOWN_ERRORS[errorNameOf(check.error)];
    return (
      <p role="alert" className="tw-m-0 tw-text-sm tw-text-red">
        {t(locale, key ?? "streamSepolia.loadError")}
      </p>
    );
  }
  return (
    <PackageSteps draft={draft} works={works} viewer={viewer} sharedCollectionId={check.data.sharedCollectionId} onDone={onDone} />
  );
}

/** A step's label for one work of the package: "Store the art (work 2)". */
function ofWork(locale: SupportedLocale, key: MessageKey, index: number): string {
  return t(locale, "streamSepolia.create.step.ofWork", { step: t(locale, key), n: String(index + 1) });
}

function storeStep(id: string, index: number, label: string, help: string | undefined, fileOf: (run: CuratedWorkContext) => StoredFile | null | undefined): Step<PackageRunContext> {
  return {
    id: `${id}-${index}`,
    label,
    help,
    run: async (ctx, io) => {
      const file = fileOf(ctx.runs[index]!);
      return file ? (await storeFile(file, io)).sent : false;
    },
  };
}

/** Each work's files: art, record, and the license text and preview when the draft asks for them. */
function fileSteps(works: readonly StoredFiles[], locale: SupportedLocale): Step<PackageRunContext>[] {
  return works.flatMap((work, index) => {
    const steps = [
      storeStep("media", index, ofWork(locale, "streamSepolia.create.step.media", index), undefined, (run) => run.media),
      storeStep("record", index, ofWork(locale, "streamSepolia.create.step.record", index), undefined, (run) => run.record),
    ];
    if (work.extras.license) {
      steps.push(storeStep("licenseText", index, ofWork(locale, "streamSepolia.create.step.licenseText", index), undefined, (run) => run.extras?.license?.text));
    }
    if (work.extras.preview) {
      steps.push(storeStep("preview", index, ofWork(locale, "streamSepolia.create.step.preview", index), undefined, (run) => run.extras?.preview));
    }
    return steps;
  });
}

/**
 * Each work's sale: its start (with its proof), its edition sale when asked
 * for, and its details. Each work is its own group: one that fails leaves the
 * others to go on, and "Continue" retries it.
 */
function saleSteps(count: number, editions: boolean, locale: SupportedLocale, onMinted: () => void): Step<PackageRunContext>[] {
  return Array.from({ length: count }, (_unused, index) => {
    const group = `work-${index}`;
    const steps: Step<PackageRunContext>[] = [
      {
        id: `start-${index}`,
        group,
        label: ofWork(locale, "streamSepolia.create.step.curatedStart", index),
        run: async (ctx, io) => {
          const sent = await startCuratedSale(ctx.runs[index]!, io);
          onMinted();
          return sent;
        },
      },
    ];
    if (editions) {
      steps.push({
        id: `edition-${index}`,
        group,
        label: ofWork(locale, "streamSepolia.create.step.edition", index),
        run: (ctx, io) => openCuratedEdition(ctx.runs[index]!, io),
      });
    }
    steps.push({
      id: `facts-${index}`,
      group,
      label: ofWork(locale, "streamSepolia.create.step.facts", index),
      run: (ctx, io) => completeCuratedRecord(ctx.runs[index]!, io),
    });
    return steps;
  }).flat();
}

/** Links to the works already on sale, as each one lands. */
function MintedSoFar({ context }: { readonly context: PackageRunContext }) {
  const locale = useBrowserLocale();
  const token = getStreamInstance().addresses.stream;
  const minted = context.runs.flatMap((run, index) => (run.tokenId === undefined ? [] : [{ index, tokenId: run.tokenId }]));
  // Shown until the run finishes (the done card then lists every work), also when every work
  // is minted but a later step of one failed.
  if (minted.length === 0) return null;
  return (
    <ul className="tw-m-0 tw-mt-3 tw-flex tw-list-none tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-p-0 tw-text-sm">
      {minted.map((entry) => (
        <li key={entry.tokenId.toString()}>
          <Link href={workHref({ token, tokenId: entry.tokenId })} className={`${LINK} tw-font-semibold`}>
            {t(locale, "streamSepolia.create.viewWorkN", { n: String(entry.index + 1) })}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PackageSteps({
  draft,
  works,
  viewer,
  sharedCollectionId,
  onDone,
}: {
  readonly draft: Draft;
  readonly works: readonly StoredFiles[];
  readonly viewer: Address;
  readonly sharedCollectionId: bigint | null;
  readonly onDone: (work: CreatedWork) => void;
}) {
  const locale = useBrowserLocale();
  const closeOffset = useEditionCloseOffset(true);
  const editionCap = draft.editions ? (parseCap(draft.cap) ?? 0) : null;
  // One state for the whole package, filled step by step so "Continue" resumes after a failure.
  const [context] = useState<PackageRunContext>(() => ({
    runs: works.map((work) => ({
      artist: viewer,
      media: work.media,
      record: work.record,
      collectionId: sharedCollectionId,
      editionCap,
      extras: work.extras,
    })),
  }));
  // Bumped when a work's sale starts, so its link shows while the rest go on.
  const [, setMintedCount] = useState(0);
  const needsCollection = sharedCollectionId === null;
  const steps: Step<PackageRunContext>[] = [
    {
      id: "check",
      label: t(locale, "streamSepolia.create.step.packageCheck"),
      help: t(locale, "streamSepolia.create.step.packageCheckHelp", { count: works.length }),
      // Checked again when the run starts: the gate may have closed since the review screen opened.
      run: async (_ctx, io) => {
        await packagePreflight(works, editionCap, io.account);
        return false;
      },
    },
    ...fileSteps(works, locale),
  ];
  if (needsCollection) {
    steps.push({
      id: "collection",
      label: t(locale, "streamSepolia.create.step.collection"),
      help: t(locale, "streamSepolia.create.step.collectionHelp"),
      run: async (ctx, io) => {
        const sent = await ensureCollection(ctx.runs[0]!, io);
        for (const run of ctx.runs) run.collectionId = ctx.runs[0]!.collectionId;
        return sent;
      },
    });
  }
  steps.push(
    {
      id: "package",
      label: t(locale, "streamSepolia.create.step.package"),
      help: t(locale, "streamSepolia.create.step.packageManyHelp", { count: works.length }),
      run: async (ctx, io) => {
        await prepareCuratedPackage(ctx.runs, io.account);
        return registerCuratedPackage(ctx.runs[0]!, io);
      },
    },
    {
      id: "accept",
      label: t(locale, "streamSepolia.create.step.accept"),
      help: t(locale, "streamSepolia.create.step.acceptManyHelp", { count: works.length }),
      run: (ctx, io) => acceptCuratedPackage(ctx.runs[0]!, io),
    },
    ...saleSteps(works.length, draft.editions, locale, () => setMintedCount((count) => count + 1))
  );
  if (draft.editions && closeOffset) {
    // The edition window is the same for every work.
    const first = steps.find((step) => step.id === "edition-0");
    if (first) steps[steps.indexOf(first)] = { ...first, help: t(locale, "streamSepolia.create.step.editionHelpTimed", { offset: closeOffset }) };
  }
  // Steps for each work: files (chunks and registrations), start (a signature, then a send), edition sale,
  // details (two sends). Steps run once: collection, package, acceptance (a signature, then a send).
  const confirmations =
    works.reduce((total, work) => total + work.media.chunks.length + 3 + extraConfirmations(work.extras) + 2 + (draft.editions ? 1 : 0) + 2, 0) +
    (needsCollection ? 1 : 0) +
    1 +
    2;
  return (
    <>
      <RunHeader files={works} curated newCollection={needsCollection} editions={draft.editions} confirmations={confirmations} />
      <p className="tw-m-0 tw-mb-3 tw-text-xs tw-text-iron-400">{t(locale, "streamSepolia.create.packageResume")}</p>
      <StepRunner
        steps={steps}
        context={context}
        startLabel={t(locale, "streamSepolia.create.go")}
        onFinished={(ctx) => {
          const minted = ctx.runs.map((run) => run.tokenId);
          if (minted.some((tokenId) => tokenId === undefined)) return;
          const token = getStreamInstance().addresses.stream;
          onDone({
            token,
            tokenId: minted[0]!,
            editions: draft.editions,
            more: minted.slice(1).map((tokenId) => ({ token, tokenId: tokenId! })),
          });
        }}
      />
      <MintedSoFar context={context} />
    </>
  );
}
