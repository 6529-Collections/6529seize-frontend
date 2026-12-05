"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream-sepolia";
import type { StoredFile } from "@/lib/stream/content";
import { storeFile, type WorkExtras } from "@/lib/stream/create";
import { collaboratorsOf, parseCap, type Draft } from "@/lib/stream/createDraft";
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
import { publishPackageFile, waitForCollaborators } from "@/lib/stream/curatedPackage";
import { shelveCuratedStart } from "@/lib/stream/curatedShelf";
import { getStreamInstance } from "@/lib/stream/instances";

import { CuratedPackageRun } from "./CuratedPackageRun";
import { extraConfirmations, extraFileSteps, FilesFailed, RunHeader, useStoredFiles } from "./createShared";
import { errorNameOf } from "./sendStreamTx";
import { StepRunner, type Step, type StepIo } from "./StepRunner";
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

type Files = { readonly media: StoredFile; readonly record: StoredFile; readonly extras: WorkExtras };

/** "Create an NFT on 6529 Stream": files, package, acceptance, start, edition sale, record. */
export function CuratedRun({
  draft,
  viewer,
  onDone,
}: {
  readonly draft: Draft;
  readonly viewer: Address;
  readonly onDone: (work: CreatedWork) => void;
}) {
  if (draft.moreWorks.length > 0) return <CuratedPackageRun draft={draft} viewer={viewer} onDone={onDone} />;
  return <CuratedSingleRun draft={draft} viewer={viewer} onDone={onDone} />;
}

function CuratedSingleRun({
  draft,
  viewer,
  onDone,
}: {
  readonly draft: Draft;
  readonly viewer: Address;
  readonly onDone: (work: CreatedWork) => void;
}) {
  const { files, failed, retry } = useStoredFiles(draft, viewer);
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
    record: files.record,
    collectionId: sharedCollectionId,
    editionCap: draft.editions ? (parseCap(draft.cap) ?? 0) : null,
    extras: files.extras,
    collaborators: collaboratorsOf(draft),
  }));
  const withCollaborators = (run.collaborators ?? []).length > 0;
  const [shelved, setShelved] = useState(false);
  const chunks = files.media.chunks.length;
  const needsCollection = sharedCollectionId === null;
  const steps: Step<CuratedWorkContext>[] = [
    {
      id: "media",
      label: t(locale, "streamSepolia.create.step.media"),
      help: t(locale, "streamSepolia.create.step.mediaHelp", { count: chunks + 1 }),
      run: async (ctx, io) => {
        // Checked again when the run starts: the gate may have closed since the review screen opened.
        await curatedPreflight({
          media: ctx.media,
          record: ctx.record,
          editionCap: ctx.editionCap,
          extras: ctx.extras,
          collaborators: ctx.collaborators,
          account: io.account,
        });
        const { fileId, sent } = await storeFile(ctx.media, io);
        ctx.primaryFileId = fileId;
        return sent;
      },
    },
    {
      id: "record",
      label: t(locale, "streamSepolia.create.step.record"),
      help: t(locale, "streamSepolia.create.step.recordHelp"),
      run: async (ctx, io) => {
        const { fileId, sent } = await storeFile(ctx.record, io);
        ctx.recordFileId = fileId;
        return sent;
      },
    },
    ...extraFileSteps<CuratedWorkContext>(files.extras, locale),
  ];
  // Only the first work on an instance creates the shared test collection.
  if (needsCollection) {
    steps.push({
      id: "collection",
      label: t(locale, "streamSepolia.create.step.collection"),
      help: t(locale, "streamSepolia.create.step.collectionHelp"),
      run: (ctx, io) => ensureCollection(ctx, io),
    });
  }
  steps.push(
    {
      id: "package",
      label: t(locale, "streamSepolia.create.step.package"),
      help: t(locale, "streamSepolia.create.step.packageHelp"),
      run: (ctx, io) => registerCuratedPackage(ctx, io),
    },
    ...(withCollaborators
      ? [
          {
            id: "packageFile",
            label: t(locale, "streamSepolia.create.step.packageFile"),
            help: t(locale, "streamSepolia.create.step.packageFileHelp"),
            run: (ctx: CuratedWorkContext, io: StepIo) => publishPackageFile(ctx, io),
          },
        ]
      : []),
    {
      id: "accept",
      label: t(locale, "streamSepolia.create.step.accept"),
      help: t(locale, "streamSepolia.create.step.acceptHelp"),
      run: (ctx, io) => acceptCuratedPackage(ctx, io),
    },
    ...(withCollaborators
      ? [
          {
            id: "waitParties",
            label: t(locale, "streamSepolia.create.step.waitParties"),
            help: t(locale, "streamSepolia.create.step.waitPartiesHelp"),
            run: (ctx: CuratedWorkContext, io: StepIo) => waitForCollaborators(ctx, io),
          },
        ]
      : []),
    {
      id: "start",
      label: t(locale, "streamSepolia.create.step.curatedStart"),
      help: t(locale, "streamSepolia.create.step.curatedStartHelp"),
      run: (ctx, io) => startCuratedSale(ctx, io),
    }
  );
  if (draft.shelve) {
    // The artist signs the start now; anyone puts the work on sale later from the home page.
    steps.pop();
    steps.push({
      id: "shelve",
      label: t(locale, "streamSepolia.create.step.shelve"),
      help: t(locale, "streamSepolia.create.step.shelveHelp"),
      run: (ctx, io) => shelveCuratedStart(ctx, io),
    });
  } else if (draft.editions) {
    steps.push({
      id: "edition",
      label: t(locale, "streamSepolia.create.step.edition"),
      help: closeOffset
        ? t(locale, "streamSepolia.create.step.editionHelpTimed", { offset: closeOffset })
        : t(locale, "streamSepolia.create.step.editionHelp"),
      run: (ctx, io) => openCuratedEdition(ctx, io),
    });
  }
  if (!draft.shelve) {
    steps.push({
      id: "facts",
      label: t(locale, "streamSepolia.create.step.facts"),
      help: t(locale, "streamSepolia.create.step.curatedFactsHelp"),
      run: (ctx, io) => completeCuratedRecord(ctx, io),
    });
  }
  // The steps: files (chunks and registrations), collection, package, acceptance (a signature, then a send),
  // start (a signature, then a send), edition sale, record.
  const confirmations =
    chunks + 3 + extraConfirmations(files.extras) + (withCollaborators ? 2 : 0) + (needsCollection ? 1 : 0) + 1 + 2 + 2 + (draft.editions ? 1 : 0) + 1;
  if (shelved) {
    return (
      <p role="status" className="tw-m-0 tw-text-sm tw-font-semibold tw-text-emerald-400">
        {t(locale, "streamSepolia.create.shelvedDone")}
      </p>
    );
  }
  return (
    <>
      <RunHeader
        files={files}
        curated
        newCollection={needsCollection}
        editions={draft.editions}
        confirmations={confirmations}
      />
      <StepRunner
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
