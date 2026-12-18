"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-ipfs";
import { parseCap, type Draft } from "@/lib/stream/createDraft";
import { CreateRunError } from "@/lib/stream/createErrors";
import { curatedPrompts, linkCuratedArt, sendCurated, signCurated, storeCuratedArt } from "@/lib/stream/curatedBatch";
import { curatedPreflight, ensureCollection, type CuratedWorkContext } from "@/lib/stream/curatedCreate";
import { getStreamInstance } from "@/lib/stream/instances";
import type { ArtPins } from "@/lib/stream/ipfsArt";

import { FilesFailed, LINK, RunHeader, usePromptCount, useWorkFiles, type StoredFiles } from "./createShared";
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
  pins,
  onDone,
}: {
  readonly draft: Draft;
  readonly viewer: Address;
  /** The art already pinned on IPFS, by work; null when all art goes on chain. */
  readonly pins?: ArtPins | null | undefined;
  readonly onDone: (work: CreatedWork) => void;
}) {
  const locale = useBrowserLocale();
  const { works, failed, retry } = useWorkFiles(draft, viewer, pins);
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
      artUri: work.artUri ?? undefined,
      record: work.record,
      collectionId: sharedCollectionId,
      editionCap,
      extras: work.extras,
    })),
  }));
  // Bumped when the sales start, so their links show.
  const [, setMintedCount] = useState(0);
  const needsCollection = sharedCollectionId === null;
  const prompts = usePromptCount(
    [works.map((work) => `${work.media.sha256}:${work.record.sha256}`).join(","), editionCap, viewer.toLowerCase()],
    () => curatedPrompts(context.runs, viewer, {})
  );
  if (!prompts.ready) return <StreamLoading />;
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
  // Art too large to ride with the last transactions goes first, in transactions of its own.
  const artTransactions = prompts.count?.artTransactions ?? 1;
  if (artTransactions > 0) {
    steps.push({
      id: "art",
      label: t(locale, "streamSepolia.create.step.media"),
      help: prompts.count ? t(locale, "streamSepolia.create.step.artHelp", { count: artTransactions }) : undefined,
      run: (ctx, io) => storeCuratedArt(ctx.runs, io, { start: true }),
    });
  }
  steps.push(
    {
      id: "sign",
      label: t(locale, "streamSepolia.create.step.sign"),
      help: t(locale, "streamSepolia.create.step.signManyHelp", { count: works.length }),
      run: (ctx, io) => signCurated(ctx.runs, io, { start: true }),
    },
    {
      id: "sale",
      label: t(locale, "streamSepolia.create.step.saleMany"),
      help:
        draft.editions && closeOffset
          ? t(locale, "streamSepolia.create.step.saleHelpEdition", { offset: closeOffset })
          : t(locale, "streamSepolia.create.step.saleManyHelp"),
      run: async (ctx, io) => {
        try {
          return await sendCurated(ctx.runs, io, { start: true });
        } finally {
          // A transaction that went through before a later one failed leaves works on sale: show their links.
          setMintedCount((count) => count + 1);
        }
      },
    }
  );
  // Art on IPFS is linked once the sales have started: the contract takes each link from the artist's own wallet.
  if (context.runs.some((run) => run.artUri)) {
    steps.push({
      id: "link",
      label: t(locale, "streamSepolia.create.step.link"),
      help: t(locale, "streamSepolia.create.step.linkManyHelp"),
      run: (ctx, io) => linkCuratedArt(ctx.runs, io),
    });
  }
  return (
    <>
      <RunHeader files={works} curated newCollection={needsCollection} editions={draft.editions} prompts={prompts.count} />
      <p className="tw-m-0 tw-mb-3 tw-text-xs tw-text-iron-400">{t(locale, "streamSepolia.create.packageResume")}</p>
      <StepRunner protectCreation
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
