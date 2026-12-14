"use client";

import { useState } from "react";
import type { Address } from "viem";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import type { StoredFile } from "@/lib/stream/content";
import {
  approveIndependentItem,
  independentPreflight,
  openIndependentEdition,
  openWorkRecord,
  startIndependentSale,
  storeFile,
  storeStartFile,
  type IndependentWorkContext,
  type WorkExtras,
} from "@/lib/stream/create";
import { collaboratorsOf, parseCap, parseRoyalty, type Draft } from "@/lib/stream/createDraft";
import { CreateRunError } from "@/lib/stream/createErrors";
import { gatherConsents } from "@/lib/stream/independentConsentRead";

import { extraConfirmations, extraFileSteps, FilesFailed, RunHeader, useStoredFiles } from "./createShared";
import type { CreatedWork } from "./CuratedRun";
import { StepRunner, type Step } from "./StepRunner";
import { StreamLoading } from "./StreamLoading";
import { useEditionCloseOffset } from "./useStreamData";

/**
 * The Independent Stream create run in the artist's own contract: files,
 * approval, the start file (so anyone can start the sale), the start, the
 * edition sale and the record. Pinned to the wallet that started it.
 */
export function IndependentRun(props: {
  readonly viewer: Address;
  readonly token: Address;
  readonly editionsToken: Address | null;
  readonly draft: Draft;
  readonly onDone: (work: CreatedWork) => void;
}) {
  const { files, failed, retry } = useStoredFiles(props.draft, props.viewer);
  if (failed) return <FilesFailed onRetry={retry} />;
  if (!files) return <StreamLoading />;
  return <IndependentSteps {...props} files={files} />;
}

function IndependentSteps({
  viewer,
  token,
  editionsToken,
  draft,
  files,
  onDone,
}: {
  readonly viewer: Address;
  readonly token: Address;
  readonly editionsToken: Address | null;
  readonly draft: Draft;
  readonly files: { readonly media: StoredFile; readonly record: StoredFile; readonly extras: WorkExtras };
  readonly onDone: (work: CreatedWork) => void;
}) {
  const locale = useBrowserLocale();
  const closeOffset = useEditionCloseOffset(false);
  // One run's state, created once and filled step by step so "Continue" resumes after a failure.
  const [context] = useState<IndependentWorkContext>(() => ({
    artist: viewer,
    token,
    editionsToken: draft.editions ? editionsToken : null,
    media: files.media,
    record: files.record,
    royaltyRate: parseRoyalty(draft.royalty) ?? 6529,
    editionCap: draft.editions ? (parseCap(draft.cap) ?? 0) : null,
    extras: files.extras,
    collaborators: collaboratorsOf(draft),
  }));
  const chunks = context.media.chunks.length;
  const [shelved, setShelved] = useState(false);
  const steps: Step<IndependentWorkContext>[] = [
    {
      id: "media",
      label: t(locale, "streamSepolia.create.step.media"),
      help: t(locale, "streamSepolia.create.step.mediaHelp", { count: chunks + 1 }),
      run: async (ctx, io) => {
        // Nothing is paid for an image that is already another work in this contract.
        await independentPreflight(ctx, io.account);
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
    ...extraFileSteps<IndependentWorkContext>(files.extras, locale),
    {
      id: "approve",
      label: t(locale, "streamSepolia.create.step.approve"),
      help: t(locale, "streamSepolia.create.step.approveHelp"),
      run: (ctx, io) => approveIndependentItem(ctx, io),
    },
    {
      id: "startFile",
      label: t(locale, "streamSepolia.create.step.startFile"),
      help: t(locale, "streamSepolia.create.step.startFileHelp"),
      run: (ctx, io) => storeStartFile(ctx, io),
    },
    ...((context.collaborators ?? []).length > 0
      ? [
          {
            id: "waitConsents",
            label: t(locale, "streamSepolia.create.step.waitConsents"),
            help: t(locale, "streamSepolia.create.step.waitConsentsHelp"),
            run: async (ctx: IndependentWorkContext) => {
              const { missing } = await gatherConsents(ctx.token, ctx.item!, ctx.royaltyRate);
              if (missing.length > 0) throw new CreateRunError("waitingForParties", `${missing.length} collaborators have not consented yet`);
              return false;
            },
          },
        ]
      : []),
    {
      id: "start",
      label: t(locale, "streamSepolia.create.step.start"),
      help: t(locale, "streamSepolia.create.step.startHelp"),
      run: (ctx, io) => startIndependentSale(ctx, io),
    },
  ];
  // "Let anyone start the sale later": the start file stored above lets anyone start it from the home page,
  // once every collaborator has consented, so the run ends with that file.
  if (draft.shelve) {
    for (const id of ["start", "waitConsents"]) {
      const at = steps.findIndex((step) => step.id === id);
      if (at >= 0) steps.splice(at, 1);
    }
  }
  if (!draft.shelve && draft.editions && editionsToken) {
    steps.push({
      id: "edition",
      label: t(locale, "streamSepolia.create.step.edition"),
      help: closeOffset
        ? t(locale, "streamSepolia.create.step.editionHelpTimed", { offset: closeOffset })
        : t(locale, "streamSepolia.create.step.editionHelp"),
      run: (ctx, io) => openIndependentEdition(ctx, io),
    });
  }
  if (!draft.shelve) {
    steps.push({
      id: "facts",
      label: t(locale, "streamSepolia.create.step.facts"),
      help: t(locale, "streamSepolia.create.step.factsHelp"),
      run: (ctx, io) => openWorkRecord(ctx, io),
    });
  }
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
        curated={false}
        newCollection={false}
        editions={draft.editions && !!editionsToken}
        confirmations={chunks + 3 + extraConfirmations(files.extras) + 1 + 2 + 1 + (draft.editions && editionsToken ? 1 : 0) + 2}
      />
      <StepRunner
        steps={steps}
        context={context}
        startLabel={t(locale, "streamSepolia.create.go")}
        onFinished={(ctx) => {
          if (draft.shelve) {
            setShelved(true);
            return;
          }
          if (ctx.tokenId !== undefined) onDone({ token: ctx.token, tokenId: ctx.tokenId, editions: draft.editions });
        }}
      />
    </>
  );
}
