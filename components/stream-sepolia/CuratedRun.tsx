"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-ipfs";
import { collaboratorsOf, parseCap, type Draft } from "@/lib/stream/createDraft";
import { CreateRunError } from "@/lib/stream/createErrors";
import { curatedPrompts, linkCuratedArt, sendCurated, signCurated, storeCuratedArt } from "@/lib/stream/curatedBatch";
import { curatedPreflight, ensureCollection, type CuratedWorkContext } from "@/lib/stream/curatedCreate";
import { packageFileOf, waitForCollaborators } from "@/lib/stream/curatedPackage";
import { SHELF_FILE_GAS, shelveCuratedStart, storeShelvedArt } from "@/lib/stream/curatedShelf";
import { getStreamInstance } from "@/lib/stream/instances";
import type { ArtPins } from "@/lib/stream/ipfsArt";

import { CuratedPackageRun } from "./CuratedPackageRun";
import { FilesFailed, RunHeader, usePromptCount, useStoredFiles, type StoredFiles } from "./createShared";
import { errorNameOf } from "./sendStreamTx";
import { StepRunner, type Step } from "./StepRunner";
import { KNOWN_ERRORS } from "./TxStatus";
import { StreamLoading } from "./StreamLoading";
import { useEditionCloseOffset } from "./useStreamData";

export interface CreatedWork {
  readonly token: Address;
  readonly tokenId: bigint;
  readonly editions: boolean;
  /** The other works of a package of several, in package order. */
  readonly more?: readonly { readonly token: Address; readonly tokenId: bigint }[] | undefined;
}

/** Plain sentences for what stops a curated run before any step is paid for. */
const PREFLIGHT_MESSAGES: Record<string, MessageKey> = {
  gateClosed: "streamSepolia.tx.error.gateClosed",
  contentMinted: "streamSepolia.tx.error.contentMinted",
  contentReserved: "streamSepolia.tx.error.contentReserved",
  itemBarred: "streamSepolia.tx.error.itemBarred",
  invalidSplit: "streamSepolia.tx.error.invalidSplit",
};

type Files = StoredFiles;

/** "Create an NFT on 6529 Stream": files, package, acceptance, start, edition sale, record. */
export function CuratedRun({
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
  if (draft.moreWorks.length > 0) return <CuratedPackageRun draft={draft} viewer={viewer} pins={pins} onDone={onDone} />;
  return <CuratedSingleRun draft={draft} viewer={viewer} pins={pins} onDone={onDone} />;
}

function CuratedSingleRun({
  draft,
  viewer,
  pins,
  onDone,
}: {
  readonly draft: Draft;
  readonly viewer: Address;
  readonly pins?: ArtPins | null | undefined;
  readonly onDone: (work: CreatedWork) => void;
}) {
  const { files, failed, retry } = useStoredFiles(draft, viewer, pins);
  if (failed) return <FilesFailed onRetry={retry} />;
  if (!files) return <StreamLoading />;
  return <CuratedPreflight draft={draft} files={files} viewer={viewer} onDone={onDone} />;
}

/** Runs the checks that must pass before anything is paid for, then shows the steps. */
function CuratedPreflight({
  draft,
  files,
  viewer,
  onDone,
}: {
  readonly draft: Draft;
  readonly files: Files;
  readonly viewer: Address;
  readonly onDone: (work: CreatedWork) => void;
}) {
  const locale = useBrowserLocale();
  const editionCap = draft.editions ? (parseCap(draft.cap) ?? 0) : null;
  const collaborators = collaboratorsOf(draft);
  const check = useQuery({
    queryKey: [
      QueryKey.STREAM_SEPOLIA,
      getStreamInstance().name,
      "curatedPreflight",
      files.media.sha256,
      files.record.sha256,
      editionCap,
      collaborators.map((entry) => `${entry.account}:${entry.share}`).join(","),
      viewer.toLowerCase(),
    ],
    queryFn: () =>
      curatedPreflight({ media: files.media, record: files.record, editionCap, extras: files.extras, collaborators, account: viewer }),
    retry: (count, error) => !(error instanceof CreateRunError) && count < 2,
    // The gate can close at any time; the first step checks again before paying.
    staleTime: 60_000,
  });
  if (check.isLoading) return <StreamLoading onRetry={() => void check.refetch()} />;
  if (check.error || !check.data) {
    // A named refusal (the gate, the minted image, or the registry's item preview) gets its own sentence.
    const key = check.error instanceof CreateRunError ? PREFLIGHT_MESSAGES[check.error.errorName] : KNOWN_ERRORS[errorNameOf(check.error)];
    return (
      <p role="alert" className="tw-m-0 tw-text-sm tw-text-red">
        {t(locale, key ?? "streamSepolia.loadError")}
      </p>
    );
  }
  return (
    <CuratedSteps
      draft={draft}
      files={files}
      viewer={viewer}
      sharedCollectionId={check.data.sharedCollectionId}
      onDone={onDone}
    />
  );
}

function CuratedSteps({
  draft,
  files,
  viewer,
  sharedCollectionId,
  onDone,
}: {
  readonly draft: Draft;
  readonly files: Files;
  readonly viewer: Address;
  readonly sharedCollectionId: bigint | null;
  readonly onDone: (work: CreatedWork) => void;
}) {
  const locale = useBrowserLocale();
  const closeOffset = useEditionCloseOffset(true);
  // One run's state, created once and filled step by step so "Continue" resumes after a failure.
  const [run] = useState<CuratedWorkContext>(() => ({
    artist: viewer,
    media: files.media,
    artUri: files.artUri ?? undefined,
    record: files.record,
    collectionId: sharedCollectionId,
    editionCap: draft.editions ? (parseCap(draft.cap) ?? 0) : null,
    extras: files.extras,
    collaborators: collaboratorsOf(draft),
  }));
  const withCollaborators = (run.collaborators ?? []).length > 0;
  const [shelved, setShelved] = useState(false);
  const needsCollection = sharedCollectionId === null;
  // The package file a collaborator's page reads; it needs the collection, so not before that exists.
  const sharedFiles = async (account: Address) => (withCollaborators && run.collectionId !== null ? [await packageFileOf(run, account)] : []);
  const prompts = usePromptCount(
    [files.media.sha256, files.record.sha256, run.editionCap, withCollaborators, draft.shelve, viewer.toLowerCase()],
    async () =>
      curatedPrompts([run], viewer, {
        shelve: draft.shelve,
        waitsForCollaborators: withCollaborators,
        extraFiles: await sharedFiles(viewer),
        reserveGas: SHELF_FILE_GAS,
      })
  );
  if (!prompts.ready) return <StreamLoading />;
  const steps: Step<CuratedWorkContext>[] = [];
  // Only the first work on an instance creates the shared test collection.
  if (needsCollection) {
    steps.push({
      id: "collection",
      label: t(locale, "streamSepolia.create.step.collection"),
      help: t(locale, "streamSepolia.create.step.collectionHelp"),
      run: (ctx, io) => ensureCollection(ctx, io),
    });
  }
  // Art too large to ride with the last transaction goes first, in transactions of its own.
  const artTransactions = prompts.count?.artTransactions ?? 1;
  if (artTransactions > 0) {
    steps.push({
      id: "art",
      label: t(locale, "streamSepolia.create.step.media"),
      help: prompts.count ? t(locale, "streamSepolia.create.step.artHelp", { count: artTransactions }) : undefined,
      run: async (ctx, io) => {
        if (withCollaborators) return storeCuratedArt([ctx], io, { start: false, extraFiles: await sharedFiles(io.account) });
        return draft.shelve ? storeShelvedArt(ctx, io) : storeCuratedArt([ctx], io, { start: true });
      },
    });
  }
  if (withCollaborators) {
    steps.push(
      {
        id: "share",
        label: t(locale, "streamSepolia.create.step.packageFile"),
        help: t(locale, "streamSepolia.create.step.shareHelp"),
        run: async (ctx, io) => sendCurated([ctx], io, { start: false, extraFiles: await sharedFiles(io.account) }),
      },
      {
        id: "waitParties",
        label: t(locale, "streamSepolia.create.step.waitParties"),
        help: t(locale, "streamSepolia.create.step.waitPartiesHelp"),
        run: (ctx, io) => waitForCollaborators(ctx, io),
      }
    );
  }
  if (draft.shelve) {
    // The artist signs the start now; anyone puts the work on sale later from the home page.
    steps.push({
      id: "shelve",
      label: t(locale, "streamSepolia.create.step.shelve"),
      help: t(locale, "streamSepolia.create.step.shelveHelp"),
      run: (ctx, io) => shelveCuratedStart(ctx, io),
    });
  } else if (withCollaborators) {
    steps.push({
      id: "start",
      label: t(locale, "streamSepolia.create.step.curatedStart"),
      help: t(locale, "streamSepolia.create.step.curatedStartHelp"),
      run: (ctx, io) => sendCurated([ctx], io, { start: true }),
    });
  } else {
    steps.push(
      {
        id: "sign",
        label: t(locale, "streamSepolia.create.step.sign"),
        help: t(locale, "streamSepolia.create.step.signHelp"),
        run: (ctx, io) => signCurated([ctx], io, { start: true }),
      },
      {
        id: "sale",
        label: t(locale, "streamSepolia.create.step.sale"),
        help: draft.editions && closeOffset
          ? t(locale, "streamSepolia.create.step.saleHelpEdition", { offset: closeOffset })
          : t(locale, "streamSepolia.create.step.saleHelp"),
        run: (ctx, io) => sendCurated([ctx], io, { start: true }),
      }
    );
  }
  // Art on IPFS is linked once the sale has started. A start left to anyone has none yet: the artist links it from the work's page.
  if (run.artUri && !draft.shelve) {
    steps.push({
      id: "link",
      label: t(locale, "streamSepolia.create.step.link"),
      help: t(locale, "streamSepolia.create.step.linkHelp"),
      run: (ctx, io) => linkCuratedArt([ctx], io),
    });
  }
  // Checked again when the run starts: the gate may have closed since the review screen opened.
  const first = steps[0]!;
  steps[0] = {
    ...first,
    run: async (ctx, io) => {
      await curatedPreflight({
        media: ctx.media,
        record: ctx.record,
        editionCap: ctx.editionCap,
        extras: ctx.extras,
        collaborators: ctx.collaborators,
        account: io.account,
      });
      return first.run(ctx, io);
    },
  };
  if (shelved) {
    return (
      <p role="status" className="tw-m-0 tw-text-sm tw-font-semibold tw-text-emerald-400">
        {t(locale, run.artUri ? "streamSepolia.create.shelvedDoneIpfs" : "streamSepolia.create.shelvedDone")}
      </p>
    );
  }
  return (
    <>
      <RunHeader files={files} curated newCollection={needsCollection} editions={draft.editions} prompts={prompts.count} />
      <StepRunner protectCreation
        steps={steps}
        context={run}
        startLabel={t(locale, "streamSepolia.create.go")}
        onFinished={(ctx) => {
          if (draft.shelve) {
            setShelved(true);
            return;
          }
          if (ctx.tokenId !== undefined) {
            onDone({ token: getStreamInstance().addresses.stream, tokenId: ctx.tokenId, editions: draft.editions });
          }
        }}
      />
    </>
  );
}
