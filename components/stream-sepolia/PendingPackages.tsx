"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-money";
import { packageRegistryAbi } from "@/lib/stream/abis";
import { getStreamClient } from "@/lib/stream/client";
import {
  acceptPackageRoot,
  completeCuratedRecord,
  openCuratedEdition,
  startCuratedSale,
  type AcceptanceHolder,
  type CuratedWorkContext,
} from "@/lib/stream/curatedCreate";
import { contextFromPackage } from "@/lib/stream/curatedPackage";
import { getStreamInstance } from "@/lib/stream/instances";
import { encodeStreamMint } from "@/lib/stream/item";
import { payeeNow } from "@/lib/stream/money";
import { findPendingPackages, type PendingPackage } from "@/lib/stream/packageFile";
import { signIndependentConsent, type ConsentHolder } from "@/lib/stream/independentConsent";
import { findConsentRequests, readStartPreview, type ConsentRequest } from "@/lib/stream/startFile";

import { formatShare } from "./format";
import { CARD, LABEL } from "./OneOfOnePanel";
import { StepRunner, type Step } from "./StepRunner";
import { StreamIdentity } from "./StreamIdentity";
import { workHref } from "./StreamNav";

const KEY = [QueryKey.STREAM_SEPOLIA, getStreamInstance().name] as const;

function kindText(item: PendingPackage["item"], locale: ReturnType<typeof useBrowserLocale>): string {
  if (item.kind !== 1) return t(locale, "streamSepolia.pending.kindOriginal");
  if (item.edition.maxCount === 0) return t(locale, "streamSepolia.pending.kindEditions");
  return t(locale, "streamSepolia.pending.kindEditionsCap", { cap: String(item.edition.maxCount) });
}

/**
 * A payee by who is paid now: an artist account's payout address, or a fixed
 * address. While a frozen or changing account's payout address answers zero,
 * the line names the account's current payout and says why it waits.
 */
function PayeeLine({ payee }: { readonly payee: PendingPackage["item"]["payees"][number] }) {
  const locale = useBrowserLocale();
  const now = useQuery({
    queryKey: [...KEY, "payee-now", payee.artistId.toString(), payee.account.toLowerCase()],
    queryFn: () => payeeNow(payee),
    staleTime: 60_000,
  });
  const owner = now.data?.paidTo ?? now.data?.heldFor;
  let paused: string | null = null;
  if (now.data?.paused) {
    paused = t(locale, now.data.paused === "changing" ? "streamSepolia.money.pausedChanging" : "streamSepolia.money.pausedFrozen");
  }
  const noAccount = now.data ? t(locale, "streamSepolia.facts.noAccountYet") : "";
  return (
    <li className="tw-text-iron-300">
      {tRich(locale, "streamSepolia.pending.to", {
        share: formatShare((payee.share / 100_000) * 100, locale),
        payee: owner ? <StreamIdentity key="payee" address={owner} /> : noAccount,
      })}
      {payee.artistId === 0n ? null : (
        <span className="tw-text-xs tw-text-iron-500"> ({t(locale, "streamSepolia.pending.viaAccount")})</span>
      )}
      {paused ? <span className="tw-block tw-text-xs tw-font-semibold tw-text-amber-300">{paused}</span> : null}
    </li>
  );
}

/**
 * What a party is shown before signing: the work's picture, title, lead artist and split, and
 * either a package (with who accepted) or an Independent start (with its consents).
 */
type Summarized = Pick<PendingPackage, "item" | "media" | "itemHash"> & { readonly parties?: PendingPackage["parties"] | undefined };

function PackageSummary({ pkg }: { readonly pkg: Summarized }) {
  const locale = useBrowserLocale();
  const preview = useQuery({
    queryKey: [...KEY, "packagePreview", pkg.itemHash],
    queryFn: () => readStartPreview(pkg),
    staleTime: Infinity,
  });
  const title = preview.data?.title ?? t(locale, "streamSepolia.start.untitled");
  return (
    <div className="tw-grid tw-gap-4 sm:tw-grid-cols-[8rem_minmax(0,1fr)]">
      <div className="tw-flex tw-aspect-square tw-w-32 tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-lg tw-bg-iron-950">
        {preview.data?.image ? (
          // Art read from the chain and checked against its hash; next/image cannot optimize a data URL.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.data.image} alt={title} className="tw-h-full tw-w-full tw-object-contain" />
        ) : null}
      </div>
      <div className="tw-min-w-0">
        <p className="tw-m-0 tw-truncate tw-text-base tw-font-semibold tw-text-iron-50">{title}</p>
        <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">
          {t(locale, "streamSepolia.pending.lead")} <StreamIdentity address={pkg.item.parties[0]!.account} />
        </p>
        {/* Everything the acceptance covers: the terms and every payee by who is paid. */}
        <p className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-300">
          {kindText(pkg.item, locale)}
          {" · "}
          {t(locale, "streamSepolia.pending.license", { spdx: pkg.item.license.spdxId })}
        </p>
        <ul className="tw-m-0 tw-mt-2 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0 tw-text-sm">
          {pkg.item.payees.map((payee) => (
            <PayeeLine key={`${payee.artistId}-${payee.account}`} payee={payee} />
          ))}
        </ul>
        <ul className="tw-m-0 tw-mt-2 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0 tw-text-xs tw-text-iron-500">
          {(pkg.parties ?? []).map((party) => (
            <li key={party.account}>
              <StreamIdentity address={party.account} />{" "}
              {party.accepted ? t(locale, "streamSepolia.pending.accepted") : t(locale, "streamSepolia.pending.notYet")}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** A collaborator reviews the item (checked by the registry first) and accepts the package. */
function AcceptCard({ pkg }: { readonly pkg: PendingPackage }) {
  const locale = useBrowserLocale();
  const [holder] = useState<AcceptanceHolder>(() => ({}));
  const steps: Step<typeof holder>[] = [
    {
      id: "check",
      label: t(locale, "streamSepolia.pending.step.check"),
      help: t(locale, "streamSepolia.pending.step.checkHelp"),
      run: async () => {
        // The registry runs every rule the start will apply, before this wallet signs anything.
        if (getStreamInstance().itemPreview) {
          await getStreamClient().readContract({
            address: getStreamInstance().addresses.packageRegistry,
            abi: packageRegistryAbi,
            functionName: "preview",
            args: [
              getStreamInstance().addresses.stream,
              encodeStreamMint({ packageRoot: pkg.packageRoot, item: pkg.item, proof: [], nonce: 0n, deadline: 0n, signature: "0x" }),
            ],
          });
        }
        return false;
      },
    },
    {
      id: "accept",
      label: t(locale, "streamSepolia.pending.step.accept"),
      help: t(locale, "streamSepolia.pending.step.acceptHelp"),
      run: (ctx, io) => acceptPackageRoot(ctx, pkg.packageRoot, io),
    },
  ];
  return (
    <section className={CARD} aria-label={t(locale, "streamSepolia.pending.acceptTitle")}>
      <PackageSummary pkg={pkg} />
      <div className="tw-mt-4">
        <StepRunner protectCreation steps={steps} context={holder} startLabel={t(locale, "streamSepolia.pending.accept")} />
      </div>
    </section>
  );
}

/** The lead starts the sale once every collaborator has accepted, then opens editions and the record. */
function StartCard({ pkg }: { readonly pkg: PendingPackage }) {
  const locale = useBrowserLocale();
  const router = useRouter();
  const [run] = useState<CuratedWorkContext>(() => contextFromPackage(pkg));
  const steps: Step<CuratedWorkContext>[] = [
    {
      id: "start",
      label: t(locale, "streamSepolia.create.step.curatedStart"),
      help: t(locale, "streamSepolia.create.step.curatedStartHelp"),
      run: (ctx, io) => startCuratedSale(ctx, io),
    },
  ];
  if (run.editionCap !== null) {
    steps.push({
      id: "edition",
      label: t(locale, "streamSepolia.create.step.edition"),
      help: t(locale, "streamSepolia.create.step.editionHelp"),
      run: (ctx, io) => openCuratedEdition(ctx, io),
    });
  }
  steps.push({
    id: "facts",
    label: t(locale, "streamSepolia.create.step.facts"),
    help: t(locale, "streamSepolia.create.step.curatedFactsHelp"),
    run: (ctx, io) => completeCuratedRecord(ctx, io),
  });
  return (
    <section className={CARD} aria-label={t(locale, "streamSepolia.pending.startTitle")}>
      <PackageSummary pkg={pkg} />
      <div className="tw-mt-4">
        <StepRunner
          protectCreation
          steps={steps}
          context={run}
          startLabel={t(locale, "streamSepolia.start.button")}
          onFinished={(ctx) => {
            if (ctx.tokenId !== undefined) router.push(workHref({ token: getStreamInstance().addresses.stream, tokenId: ctx.tokenId }));
          }}
        />
      </div>
    </section>
  );
}

/**
 * Independent works naming this wallet as a collaborator that wait for its
 * consent: the same summary, then one signature, passed on as a consent file.
 */
function ConsentCard({ start }: { readonly start: ConsentRequest }) {
  const locale = useBrowserLocale();
  const [context] = useState<ConsentHolder>(() => ({}));
  const steps: Step<ConsentHolder>[] = [
    {
      id: "consent",
      label: t(locale, "streamSepolia.pending.step.consent"),
      help: t(locale, "streamSepolia.pending.step.consentHelp"),
      // Exactly the rate shown below: the step refuses if the artist has approved another since.
      run: (ctx, io) => signIndependentConsent({ token: start.token, item: start.item, royaltyRate: start.royaltyRate, io, keep: ctx }),
    },
  ];
  return (
    <section className={CARD} aria-label={t(locale, "streamSepolia.pending.consentTitle")}>
      <PackageSummary pkg={start} />
      {/* What the consent covers beyond the item: the royalty rate and the contract. */}
      <dl className="tw-m-0 tw-mt-3 tw-grid tw-grid-cols-[auto_minmax(0,1fr)] tw-gap-x-3 tw-gap-y-1 tw-text-sm">
        <dt className="tw-text-iron-400">{t(locale, "streamSepolia.pending.royalty")}</dt>
        <dd className="tw-m-0 tw-font-semibold tw-text-iron-100">{formatShare(start.royaltyRate / 1_000, locale)}</dd>
        <dt className="tw-text-iron-400">{t(locale, "streamSepolia.pending.contract")}</dt>
        <dd className="tw-m-0 tw-min-w-0 tw-text-iron-200">
          {/* The contract names itself (its own name()); not verified, so not shown as a title. */}
          {start.contractName ? <span className="tw-block tw-text-iron-300">{t(locale, "streamSepolia.pending.contractCalls", { name: start.contractName })}</span> : null}
          <span className="tw-block tw-break-all tw-font-mono tw-text-xs">{start.token}</span>
        </dd>
      </dl>
      <div className="tw-mt-4">
        <StepRunner steps={steps} context={context} startLabel={t(locale, "streamSepolia.pending.consent")} />
      </div>
    </section>
  );
}

/** Independent works waiting for this wallet's consent as a collaborator. */
export function ConsentRequests({ viewer }: { readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const requests = useQuery({
    queryKey: [...KEY, "consentRequests", viewer.toLowerCase()],
    queryFn: () => findConsentRequests(viewer),
    refetchInterval: 30_000,
  });
  if (requests.isError && !requests.data) {
    return (
      <p role="alert" className="tw-m-0 tw-text-sm tw-text-red">
        {t(locale, "streamSepolia.pending.consentLoadError")}
      </p>
    );
  }
  if (!requests.data || requests.data.length === 0) return null;
  return (
    <section aria-labelledby="stream-consent-requests" className="tw-flex tw-flex-col tw-gap-3">
      <h2 id="stream-consent-requests" className={LABEL}>
        {t(locale, "streamSepolia.pending.consentTitle")}
      </h2>
      <p className="tw-m-0 tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.pending.consentHelp")}</p>
      {requests.data.map((start) => (
        <ConsentCard key={`${start.token}:${start.itemHash}:${start.royaltyRate}`} start={start} />
      ))}
    </section>
  );
}

/**
 * Works with collaborators waiting on this wallet: as a collaborator, to
 * review and accept; as the lead artist, to start the sale once everyone has.
 */
export function PendingPackages({ viewer }: { readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const pending = useQuery({
    queryKey: [...KEY, "pendingPackages", viewer.toLowerCase()],
    queryFn: () => findPendingPackages(viewer),
    refetchInterval: 30_000,
  });
  if (!pending.data) return null;
  const { toAccept, toStart } = pending.data;
  if (toAccept.length === 0 && toStart.length === 0) return null;
  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      {toAccept.length > 0 ? (
        <section aria-labelledby="stream-pending-accept" className="tw-flex tw-flex-col tw-gap-3">
          <h2 id="stream-pending-accept" className={LABEL}>
            {t(locale, "streamSepolia.pending.acceptTitle")}
          </h2>
          <p className="tw-m-0 tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.pending.acceptHelp")}</p>
          {toAccept.map((pkg) => (
            <AcceptCard key={pkg.packageRoot} pkg={pkg} />
          ))}
        </section>
      ) : null}
      {toStart.length > 0 ? (
        <section aria-labelledby="stream-pending-start" className="tw-flex tw-flex-col tw-gap-3">
          <h2 id="stream-pending-start" className={LABEL}>
            {t(locale, "streamSepolia.pending.startTitle")}
          </h2>
          {toStart.map((pkg) => (
            <StartCard key={pkg.packageRoot} pkg={pkg} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
