"use client";

import { useState } from "react";
import type { Address } from "viem";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import type { StoredFile } from "@/lib/stream/content";
import { approveIndependentItem, independentPreflight, type IndependentWorkContext, type WorkExtras } from "@/lib/stream/create";
import { collaboratorsOf, parseCap, parseRoyalty, type Draft } from "@/lib/stream/createDraft";
import { CreateRunError } from "@/lib/stream/createErrors";
import { independentPrompts, sendIndependent, storeIndependentArt } from "@/lib/stream/independentBatch";
import { gatherConsents } from "@/lib/stream/independentConsentRead";

import { FilesFailed, RunHeader, usePromptCount, useStoredFiles } from "./createShared";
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
  const [shelved, setShelved] = useState(false);
  const withCollaborators = (context.collaborators ?? []).length > 0;
  // The sale starts in this run unless the artist leaves it to anyone, or collaborators must consent first.
  const startsNow = !draft.shelve && !withCollaborators;
  const prompts = usePromptCount(
    [token.toLowerCase(), files.media.sha256, files.record.sha256, context.editionCap, context.royaltyRate, withCollaborators, draft.shelve, viewer.toLowerCase()],
    () => independentPrompts(context, viewer, { start: !draft.shelve, waitsForCollaborators: withCollaborators })
  );
  if (!prompts.ready) return <StreamLoading />;
  const steps: Step<IndependentWorkContext>[] = [];
  // Art too large to ride with the last transaction goes first, in transactions of its own.
  const artTransactions = prompts.count?.artTransactions ?? 1;
  if (artTransactions > 0) {
    steps.push({
      id: "art",
      label: t(locale, "streamSepolia.create.step.media"),
      help: prompts.count ? t(locale, "streamSepolia.create.step.artHelp", { count: artTransactions }) : undefined,
      run: (ctx, io) => storeIndependentArt(ctx, io, { start: startsNow }),
    });
  }
  steps.push({
    id: "approve",
    label: t(locale, "streamSepolia.create.step.approve"),
    help: t(locale, "streamSepolia.create.step.approveHelp"),
    run: (ctx, io) => approveIndependentItem(ctx, io),
  });
  if (!startsNow) {
    // Stored so that anyone can start the sale: later from the home page, or once every collaborator has consented.
    steps.push({
      id: "startFile",
      label: t(locale, "streamSepolia.create.step.startFile"),
      help: t(locale, "streamSepolia.create.step.startFileBatchHelp"),
      run: (ctx, io) => sendIndependent(ctx, io, { start: false }),
    });
  }
  if (!draft.shelve && withCollaborators) {
    steps.push({
      id: "waitConsents",
      label: t(locale, "streamSepolia.create.step.waitConsents"),
      help: t(locale, "streamSepolia.create.step.waitConsentsHelp"),
      run: async (ctx) => {
        const { missing } = await gatherConsents(ctx.token, ctx.item!, ctx.royaltyRate);
        if (missing.length > 0) throw new CreateRunError("waitingForParties", `${missing.length} collaborators have not consented yet`);
        return false;
      },
    });
  }
  if (!draft.shelve) {
    steps.push({
      id: "sale",
      label: t(locale, "streamSepolia.create.step.sale"),
      help:
        draft.editions && editionsToken && closeOffset
          ? t(locale, "streamSepolia.create.step.saleHelpEdition", { offset: closeOffset })
          : t(locale, "streamSepolia.create.step.saleHelp"),
      run: (ctx, io) => sendIndependent(ctx, io, { start: true }),
    });
  }
  // Nothing is paid for an image that is already another work in this contract.
  const first = steps[0]!;
  steps[0] = {
    ...first,
    run: async (ctx, io) => {
      await independentPreflight(ctx, io.account);
      return first.run(ctx, io);
    },
  };
  if (shelved) {
    return (
      <p role="status" className="tw-m-0 tw-text-sm tw-font-semibold tw-text-emerald-400">
        {t(locale, "streamSepolia.create.shelvedDone")}
      </p>
    );
  }
  return (
    <>
      <RunHeader files={files} curated={false} newCollection={false} editions={draft.editions && !!editionsToken} prompts={prompts.count} />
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
