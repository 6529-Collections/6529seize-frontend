"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { THE_MEMES_GRID_CLASS_NAME } from "@/components/the-memes/theMemesLayout";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import type { PendingStart } from "@/lib/stream/startFile";
import { publishStartedWork, startFromFile } from "@/lib/stream/startShelf";


import { workHref } from "./StreamNav";
import { StepRunner, type Step } from "./StepRunner";
import { formatSpan } from "./format";
import { usePendingStarts, useSaleTerms, useStartPreview } from "./useStreamData";
import { useStreamWallet, WalletGate } from "./WalletGate";

const LABEL =
  "tw-m-0 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500";

function StartCard({ start, canSend }: { readonly start: PendingStart; readonly canSend: boolean }) {
  const locale = useBrowserLocale();
  const router = useRouter();
  const preview = useStartPreview(start);
  const terms = useSaleTerms();
  const title = preview.data?.title ?? t(locale, "streamSepolia.start.untitled");
  const [run] = useState<{ tokenId?: bigint }>(() => ({}));
  const steps: Step<{ tokenId?: bigint }>[] = [
    {
      id: "start",
      label: t(locale, "streamSepolia.start.button"),
      help: t(locale, "streamSepolia.start.help"),
      run: async (ctx, io) => {
        if (ctx.tokenId !== undefined) return false;
        ctx.tokenId = await startFromFile(start, io);
        return true;
      },
    },
    {
      id: "publish",
      label: t(locale, "streamSepolia.start.publish"),
      help: t(locale, "streamSepolia.start.publishHelp"),
      run: (ctx, io) => (ctx.tokenId === undefined ? Promise.resolve(false) : publishStartedWork(start, ctx.tokenId, io)),
    },
  ];
  return (
    <li className="tw-flex tw-flex-col tw-gap-3">
      <div className="tw-flex tw-aspect-square tw-w-full tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-lg tw-bg-iron-950">
        {preview.data?.image ? (
          // Art is a data URL read from the chain; next/image cannot optimise it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.data.image} alt={title} className="tw-h-full tw-w-full tw-object-contain" />
        ) : null}
      </div>
      <div>
        <p className="tw-m-0 tw-truncate tw-text-base tw-font-semibold tw-text-iron-50">{title}</p>
        <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.start.status")}</p>
        {terms.data !== undefined && terms.data.duration > 0 ? (
          <p className="tw-m-0 tw-mt-1 tw-text-xs tw-text-iron-500">
            {t(locale, "streamSepolia.saleLength", { duration: formatSpan(terms.data.duration, locale) })}
          </p>
        ) : null}
      </div>
      {canSend ? (
        <StepRunner
          steps={steps}
          context={run}
          startLabel={t(locale, "streamSepolia.start.button")}
          onFinished={(ctx) => {
            // Straight to the work, where opening its edition sale is the next action.
            if (ctx.tokenId !== undefined) router.push(workHref({ token: start.token, tokenId: ctx.tokenId }));
          }}
        />
      ) : null}
    </li>
  );
}

/** Approved works of one product nobody has started yet. Anyone may start a sale, with one click. */
export function ReadyToStart({ kind }: { readonly kind: PendingStart["kind"] }) {
  const locale = useBrowserLocale();
  const pending = usePendingStarts();
  const wallet = useStreamWallet();
  const starts = (pending.data ?? []).filter((start) => start.kind === kind);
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
          <StartCard key={start.itemHash} start={start} canSend={canSend} />
        ))}
      </ul>
    </section>
  );
}
