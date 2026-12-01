"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getAddress, isAddress, type Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { darkInputClassName } from "@/components/utils/input/dark-input-styles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-money";
import {
  cancelChangeRequest,
  executeChangeRequest,
  readArtistAccount,
  readIsAccountWallet,
  stagePayoutChange,
  type ArtistAccount,
  type IdentityChangeHolder,
} from "@/lib/stream/accountChange";
import { getStreamInstance } from "@/lib/stream/instances";

import { FIELD_LABEL, HINT } from "./createShared";
import { formatClock } from "./format";
import { CARD, LABEL } from "./OneOfOnePanel";
import { StepRunner, type Step } from "./StepRunner";
import { StreamIdentity } from "./StreamIdentity";
import { TxAction } from "./TxAction";
import { useNow } from "./useStreamData";

const KEY = [QueryKey.STREAM_SEPOLIA, getStreamInstance().name, "artistAccount"] as const;

function Row({ term, children }: { readonly term: string; readonly children: React.ReactNode }) {
  return (
    <div className="tw-contents">
      <dt className="tw-text-iron-500">{term}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-text-iron-100">{children}</dd>
    </div>
  );
}

/** A change waiting on the account: what it sets, when it takes effect, and cancel or apply. */
function PendingChange({ account }: { readonly account: ArtistAccount }) {
  const locale = useBrowserLocale();
  const now = useNow();
  const pending = account.pending;
  if (!pending) return null;
  const due = now >= pending.executableAt;
  return (
    <div className="tw-mt-4 tw-rounded-lg tw-bg-amber-400/10 tw-p-3 tw-text-sm">
      <p className="tw-m-0 tw-font-semibold tw-text-amber-200">
        {t(locale, pending.kind === "own" ? "streamSepolia.account.pendingOwn" : "streamSepolia.account.pendingReplacement")}
      </p>
      <dl className="tw-m-0 tw-mt-2 tw-grid tw-grid-cols-[auto_minmax(0,1fr)] tw-gap-x-4 tw-gap-y-1">
        <Row term={t(locale, "streamSepolia.account.payout")}>
          <StreamIdentity address={pending.next.payout} />
        </Row>
        <Row term={t(locale, "streamSepolia.account.root")}>
          <StreamIdentity address={pending.next.root} />
        </Row>
        <Row term={t(locale, "streamSepolia.account.takesEffect")}>{formatClock(pending.executableAt, locale)}</Row>
      </dl>
      <div className="tw-mt-3 tw-flex tw-flex-wrap tw-gap-3">
        {account.viewerIsWallet ? (
          <TxAction
            label={t(locale, "streamSepolia.account.cancel")}
            variant="secondary"
            doneText={t(locale, "streamSepolia.account.cancelled")}
            request={() => cancelChangeRequest(account.artistId)}
          />
        ) : null}
        <TxAction
          label={t(locale, "streamSepolia.account.apply")}
          disabled={!due}
          doneText={t(locale, "streamSepolia.account.applied")}
          request={() => executeChangeRequest(account.artistId)}
        />
      </div>
      <p className={HINT}>{t(locale, due ? "streamSepolia.account.applyNow" : "streamSepolia.account.applyLater")}</p>
    </div>
  );
}

/** A wallet of the account sets a new payout address: signed now, applied after the wait. */
function ChangePayout({ account }: { readonly account: ArtistAccount }) {
  const locale = useBrowserLocale();
  const [typed, setTyped] = useState("");
  const [context] = useState<IdentityChangeHolder>(() => ({}));
  const trimmed = typed.trim();
  const payout = isAddress(trimmed) ? getAddress(trimmed) : null;
  const steps: Step<IdentityChangeHolder>[] = payout
    ? [
        {
          id: `payout-${payout}`,
          label: t(locale, "streamSepolia.account.stageStep"),
          help: t(locale, "streamSepolia.account.stageStepHelp"),
          // Signed against the identity shown above; refused if it moved since.
          run: (ctx, io) => stagePayoutChange({ artistId: account.artistId, shown: account.identity, payout, io, keep: ctx }),
        },
      ]
    : [];
  return (
    <div className="tw-mt-4">
      <label htmlFor="stream-account-payout" className={FIELD_LABEL}>
        {t(locale, "streamSepolia.account.newPayout")}
      </label>
      <input
        id="stream-account-payout"
        className={darkInputClassName}
        inputMode="text"
        autoComplete="off"
        spellCheck={false}
        placeholder="0x…"
        value={typed}
        aria-describedby="stream-account-payout-hint"
        onChange={(event) => setTyped(event.target.value)}
      />
      <p id="stream-account-payout-hint" className={HINT}>
        {t(locale, "streamSepolia.account.newPayoutHelp")}
      </p>
      {payout ? (
        <div className="tw-mt-3">
          <StepRunner key={payout} steps={steps} context={context} startLabel={t(locale, "streamSepolia.account.stageButton")} />
        </div>
      ) : null}
    </div>
  );
}

/** Whether a wallet counts as one of the account's: the root, or a wallet consolidated with it on 6529. */
function CheckWallet({ artistId }: { readonly artistId: bigint }) {
  const locale = useBrowserLocale();
  const [typed, setTyped] = useState("");
  const trimmed = typed.trim();
  const wallet = isAddress(trimmed) ? getAddress(trimmed) : null;
  const check = useQuery({
    queryKey: [...KEY, "isWallet", artistId.toString(), wallet],
    queryFn: () => readIsAccountWallet(artistId, wallet!),
    enabled: wallet !== null,
  });
  let answer: string | null = null;
  if (wallet && check.data !== undefined) {
    answer = t(locale, check.data ? "streamSepolia.account.isWallet" : "streamSepolia.account.notWallet");
  }
  return (
    <div className="tw-mt-4">
      <label htmlFor="stream-account-check" className={FIELD_LABEL}>
        {t(locale, "streamSepolia.account.checkWallet")}
      </label>
      <input
        id="stream-account-check"
        className={darkInputClassName}
        autoComplete="off"
        spellCheck={false}
        placeholder="0x…"
        value={typed}
        aria-describedby="stream-account-check-hint"
        onChange={(event) => setTyped(event.target.value)}
      />
      <p id="stream-account-check-hint" className={HINT}>
        {t(locale, "streamSepolia.account.checkWalletHelp")}
      </p>
      {answer ? (
        <p role="status" className="tw-m-0 tw-mt-2 tw-text-sm tw-font-semibold tw-text-iron-100">
          {answer}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The connected wallet's artist account: its ID, root wallet and payout
 * address, whether this wallet counts as one of its wallets, a change waiting
 * to take effect, a new payout address, and a check for any other wallet.
 */
export function AccountPanel({ viewer }: { readonly viewer: Address }) {
  const own = useQuery({
    queryKey: [...KEY, viewer.toLowerCase()],
    queryFn: () => readArtistAccount(viewer),
    refetchInterval: 60_000,
  });
  if (own.isLoading) return null;
  if (own.data) return <AccountCard account={own.data} />;
  return <OtherAccount viewer={viewer} />;
}

/**
 * A wallet with no account of its own opens the account it is consolidated
 * with, by that account's root wallet. It is shown only when this wallet
 * counts as one of its wallets; otherwise the page says so.
 */
function OtherAccount({ viewer }: { readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const [typed, setTyped] = useState("");
  const trimmed = typed.trim();
  const root = isAddress(trimmed) ? getAddress(trimmed) : null;
  const account = useQuery({
    queryKey: [...KEY, viewer.toLowerCase(), "root", root],
    queryFn: () => readArtistAccount(viewer, root!),
    enabled: root !== null,
    refetchInterval: 60_000,
  });
  let notice: string | null = null;
  if (root && account.data === null) notice = t(locale, "streamSepolia.account.noAccountAtRoot");
  else if (account.data && !account.data.viewerIsWallet) notice = t(locale, "streamSepolia.account.notYourAccount");
  return (
    <section aria-labelledby="stream-other-account" className={CARD}>
      <h2 id="stream-other-account" className={LABEL}>
        {t(locale, "streamSepolia.account.otherTitle")}
      </h2>
      <label htmlFor="stream-account-root" className={`${FIELD_LABEL} tw-mt-3`}>
        {t(locale, "streamSepolia.account.otherRoot")}
      </label>
      <input
        id="stream-account-root"
        className={darkInputClassName}
        autoComplete="off"
        spellCheck={false}
        placeholder="0x…"
        value={typed}
        aria-describedby="stream-account-root-hint"
        onChange={(event) => setTyped(event.target.value)}
      />
      <p id="stream-account-root-hint" className={HINT}>
        {t(locale, "streamSepolia.account.otherRootHelp")}
      </p>
      {notice ? (
        <p role="status" className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-300">
          {notice}
        </p>
      ) : null}
      {account.data?.viewerIsWallet ? (
        <div className="tw-mt-4">
          <AccountCard account={account.data} />
        </div>
      ) : null}
    </section>
  );
}

function AccountCard({ account: data }: { readonly account: ArtistAccount }) {
  const locale = useBrowserLocale();
  return (
    <section aria-labelledby="stream-account" className={CARD}>
      <h2 id="stream-account" className={LABEL}>
        {t(locale, "streamSepolia.account.title")}
      </h2>
      <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.account.intro")}</p>
      <dl className="tw-m-0 tw-mt-3 tw-grid tw-grid-cols-[auto_minmax(0,1fr)] tw-gap-x-4 tw-gap-y-1 tw-text-sm">
        <Row term={t(locale, "streamSepolia.account.id")}>
          <span className="tw-break-all tw-font-mono tw-text-xs">{`0x${data.artistId.toString(16).padStart(40, "0")}`}</span>
        </Row>
        <Row term={t(locale, "streamSepolia.account.root")}>
          <StreamIdentity address={data.identity.root} />
        </Row>
        <Row term={t(locale, "streamSepolia.account.payout")}>
          <StreamIdentity address={data.identity.payout} />
        </Row>
        <Row term={t(locale, "streamSepolia.account.thisWallet")}>
          {t(locale, data.viewerIsWallet ? "streamSepolia.account.isWallet" : "streamSepolia.account.notWallet")}
        </Row>
      </dl>
      <PendingChange account={data} />
      {data.viewerIsWallet && !data.pending ? <ChangePayout account={data} /> : null}
      <CheckWallet artistId={data.artistId} />
    </section>
  );
}
