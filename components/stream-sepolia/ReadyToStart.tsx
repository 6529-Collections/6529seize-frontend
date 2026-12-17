"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { THE_MEMES_GRID_CLASS_NAME } from "@/components/the-memes/theMemesLayout";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-ipfs";
import type { PendingStart } from "@/lib/stream/startFile";
import { publishStartedWork, startFromFile } from "@/lib/stream/startShelf";

import { waitingWorkHref, workHref } from "./StreamNav";
import { StepRunner, type Step } from "./StepRunner";
import { formatSpan } from "./format";
import { usePendingStarts, useSaleTerms, useStartPreview } from "./useStreamData";
import { useStreamWallet, WalletGate } from "./WalletGate";

const LABEL =
  "tw-m-0 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500";

type SaleRun = { tokenId?: bigint; busy?: boolean };
type Retain = (start: PendingStart, run: SaleRun | null) => void;

export function saleStatus(locale: SupportedLocale, run?: SaleRun): string {
  return t(locale, run?.tokenId === undefined ? "streamSepolia.start.status" : "streamSepolia.start.publish");
}

/** Keep the start while a receipt or publication is outstanding, even when the next scan drops it. */
export function useStartRuns() {
  const [runs, setRuns] = useState<ReadonlyMap<string, { start: PendingStart; run: SaleRun }>>(() => new Map());
  const retain: Retain = (start, run) => {
    setRuns((prior) => {
      const next = new Map(prior);
      const key = start.itemHash.toLowerCase();
      if (run) next.set(key, { start, run });
      else next.delete(key);
      return next;
    });
  };
  return { runs, retain };
}

export type SaleProps = {
  readonly start: PendingStart;
  readonly retain: Retain;
  readonly run?: SaleRun | undefined;
};

/** The two steps anyone takes to put a waiting work on sale: the start, then its details. */
function useStartSteps(start: PendingStart, retain: Retain): Step<SaleRun>[] {
  const locale = useBrowserLocale();
  return [
    {
      id: "start",
      label: t(locale, "streamSepolia.start.button"),
      help: t(locale, "streamSepolia.start.help"),
      run: async (ctx, io) => {
        if (ctx.tokenId !== undefined) return false;
        if (ctx.busy) throw new Error("Waiting for the start receipt");
        retain(start, { busy: true });
        try {
          ctx.tokenId = await startFromFile(start, io);
          retain(start, { tokenId: ctx.tokenId });
        } catch (error) {
          retain(start, null);
          throw error;
        }
        return true;
      },
    },
    {
      id: "publish",
      label: t(locale, "streamSepolia.start.publish"),
      help: t(locale, "streamSepolia.start.publishHelp"),
      run: async (ctx, io) => {
        const { tokenId } = ctx;
        if (tokenId === undefined) return false;
        retain(start, { tokenId, busy: true });
        try {
          return await publishStartedWork(start, tokenId, io);
        } catch (error) {
          retain(start, { tokenId });
          throw error;
        }
      },
    },
  ];
}

/** Starts a waiting work's sale and goes to the work, where opening its edition sale is the next action. */
export function StartSale({ start, retain, run }: SaleProps) {
  const locale = useBrowserLocale();
  const router = useRouter();
  const steps = useStartSteps(start, retain);
  const [initial] = useState<SaleRun>(() => ({}));
  return (
    <StepRunner
      steps={steps}
      context={run ?? initial}
      disabled={!!run?.busy}
      startLabel={t(locale, run?.tokenId === undefined ? "streamSepolia.start.button" : "streamSepolia.start.publish")}
      onFinished={(ctx) => {
        retain(start, null);
        if (ctx.tokenId !== undefined) router.push(workHref({ token: start.token, tokenId: ctx.tokenId }));
      }}
    />
  );
}

function StartCard({ start, canSend, run, retain }: SaleProps & { readonly canSend: boolean }) {
  const locale = useBrowserLocale();
  const preview = useStartPreview(start);
  const terms = useSaleTerms();
  const title = preview.data?.title ?? t(locale, "streamSepolia.start.untitled");
  return (
    <li className="tw-flex tw-flex-col">
      {/* One link for the picture and the title: one tab stop, named by the title. */}
      <Link
        href={waitingWorkHref(start.itemHash)}
        className="tw-group tw-flex tw-flex-col tw-gap-3 tw-rounded-xl tw-no-underline focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      >
        <span className="tw-flex tw-aspect-square tw-w-full tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-lg tw-bg-iron-950">
          {preview.data?.image ? (
            // Art is a data URL read from the chain; next/image cannot optimize it.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview.data.image} alt="" className="tw-h-full tw-w-full tw-object-contain" />
          ) : null}
        </span>
        <span className="tw-truncate tw-text-base tw-font-semibold tw-text-iron-50 group-hover:tw-text-white">{title}</span>
      </Link>
      <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{saleStatus(locale, run)}</p>
      {preview.data?.artStored === false && !preview.data.artFromIpfs ? (
        <p className={`tw-m-0 tw-mt-1 tw-text-xs ${preview.data.artOffChain ? "tw-text-iron-400" : "tw-text-amber-300"}`}>
          {t(locale, preview.data.artOffChain ? "streamSepolia.start.artOffChain" : "streamSepolia.start.artMissing")}
        </p>
      ) : null}
      {terms.data !== undefined && terms.data.duration > 0 ? (
        <p className="tw-m-0 tw-mt-1 tw-text-xs tw-text-iron-500">
          {t(locale, "streamSepolia.saleLength", { duration: formatSpan(terms.data.duration, locale) })}
        </p>
      ) : null}
      {canSend ? (
        <div className="tw-mt-3">
          <StartSale start={start} retain={retain} run={run} />
        </div>
      ) : null}
    </li>
  );
}

/** Approved works of one product nobody has started yet. Anyone may start a sale, with one click. */
export function ReadyToStart({ kind }: { readonly kind: PendingStart["kind"] }) {
  const locale = useBrowserLocale();
  const pending = usePendingStarts();
  const wallet = useStreamWallet();
  const { runs, retain } = useStartRuns();
  const byHash = new Map((pending.data ?? []).map((start) => [start.itemHash.toLowerCase(), start]));
  for (const [key, held] of runs) byHash.set(key, held.start);
  const starts = [...byHash.values()].filter((start) => start.kind === kind);
  if (starts.length === 0) return null;
  const canSend = !!wallet.address && wallet.onSepolia;
  return (
    <section className="tw-mt-6" aria-labelledby={`stream-ready-to-start-${kind}`}>
      <h3 id={`stream-ready-to-start-${kind}`} className={LABEL}>
        {t(locale, "streamSepolia.start.title")}
      </h3>
      {canSend ? null : (
        <div className="tw-mt-2">
          {/* One wallet prompt for the shelf, not one per card. */}
          <WalletGate reason={t(locale, "streamSepolia.start.connect")}>{null}</WalletGate>
        </div>
      )}
      <ul className={`tw-m-0 tw-mt-3 tw-list-none tw-p-0 ${THE_MEMES_GRID_CLASS_NAME}`}>
        {starts.map((start) => (
          <StartCard
            key={start.itemHash.toLowerCase()}
            start={start}
            canSend={canSend}
            run={runs.get(start.itemHash.toLowerCase())?.run}
            retain={retain}
          />
        ))}
      </ul>
    </section>
  );
}
