"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import {
  NETWORK_PAGE_TITLE_CLASSES,
  NETWORK_REFERENCE_PAGE_CLASSES,
} from "@/components/network/networkPageLayoutClasses";
import Button from "@/components/utils/button/Button";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { Say } from "@/lib/chain-transactions/send";

export const TX_CARD =
  "tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.07] tw-bg-iron-950/60 tw-p-4 sm:tw-p-5";

export const TX_LINK =
  "tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-300/50 tw-underline-offset-4 hover:tw-text-primary-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

export const TX_MONO = "tw-break-all tw-font-mono tw-text-[13px] tw-leading-6";

const TONES: Readonly<Record<Say["tone"], string>> = {
  ok: "tw-text-emerald-300",
  bad: "tw-text-rose-300",
  warn: "tw-text-amber-200",
  dim: "tw-text-iron-400",
};

/** One line under a field, in its tone. */
export function SayLine({
  locale,
  say,
  id,
  className = "",
}: {
  readonly locale: SupportedLocale;
  readonly say: Say | null;
  readonly id?: string | undefined;
  readonly className?: string | undefined;
}) {
  if (say === null) {
    return null;
  }
  return (
    <p
      id={id}
      role={say.tone === "bad" ? "alert" : undefined}
      data-tone={say.tone}
      className={`tw-mb-0 tw-mt-1.5 tw-break-words tw-text-sm tw-leading-6 ${TONES[say.tone]} ${className}`}
    >
      {t(locale, say.key, say.values ?? {})}
    </p>
  );
}

/** An EIP-712 field's name, or a figure, as the wallet writes it. */
export const WalletField = ({ children }: { readonly children: string }) => (
  <code className={`${TX_MONO} tw-text-iron-50`}>{children}</code>
);

/**
 * The card that says what to compare in the wallet's signature request
 * before signing: its heading and lede, then the lines it is given.
 */
export function WalletCheckFrame({
  locale,
  children,
}: {
  readonly locale: SupportedLocale;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-labelledby="tx-wallet-check"
      data-wallet-check=""
      className="tw-rounded-lg tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/[0.06] tw-p-4"
    >
      <h2
        id="tx-wallet-check"
        className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50"
      >
        {t(locale, "transactions.check.head")}
      </h2>
      <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-300">
        {t(locale, "transactions.check.lede")}
      </p>
      <ol className="tw-mb-0 tw-mt-3 tw-flex tw-list-decimal tw-flex-col tw-gap-2 tw-pl-5 tw-text-sm tw-leading-6 tw-text-iron-200">
        {children}
      </ol>
    </section>
  );
}

/** A Transactions page: its title, its one-line lede and a way back. */
export function TxFrame({
  locale,
  title,
  lede,
  back = true,
  children,
}: {
  readonly locale: SupportedLocale;
  readonly title: string;
  readonly lede?: string | undefined;
  readonly back?: boolean | undefined;
  readonly children?: ReactNode;
}) {
  return (
    <main className={NETWORK_REFERENCE_PAGE_CLASSES}>
      <div className="tw-mx-auto tw-max-w-3xl">
        <header className="tw-pb-6">
          {back && (
            <p className="tw-mb-3 tw-mt-0 tw-text-sm">
              <Link href="/transactions" className={TX_LINK}>
                {t(locale, "transactions.page.back")}
              </Link>
            </p>
          )}
          <h1 className={NETWORK_PAGE_TITLE_CLASSES}>{title}</h1>
          {lede !== undefined && (
            <p className="tw-mb-0 tw-mt-2 tw-text-base tw-leading-7 tw-text-iron-300">
              {lede}
            </p>
          )}
        </header>
        {children}
      </div>
    </main>
  );
}

/** A status sentence: reading, closed, or a read that failed with Try again. */
export function TxStatus({
  locale,
  kind,
  onRetry,
}: {
  readonly locale: SupportedLocale;
  readonly kind: "closed" | "loading" | "error";
  readonly onRetry?: (() => void) | undefined;
}) {
  if (kind === "error") {
    return (
      <div>
        <p role="alert" className="tw-mt-0 tw-text-sm tw-text-iron-300">
          {t(locale, "transactions.page.readError")}
        </p>
        {onRetry && (
          <Button variant="secondary" size="md" onClick={onRetry}>
            {t(locale, "transactions.page.retry")}
          </Button>
        )}
      </div>
    );
  }
  return (
    <p
      role="status"
      className={`tw-mt-0 tw-text-sm ${kind === "loading" ? "tw-text-iron-400" : "tw-text-iron-300"}`}
    >
      {t(
        locale,
        kind === "loading"
          ? "transactions.page.loading"
          : "transactions.page.closed"
      )}
    </p>
  );
}

/** Not connected: one line with the sign-in, never a form that can't send. */
export function TxSignIn({ locale }: { readonly locale: SupportedLocale }) {
  const { seizeConnect } = useSeizeConnectContext();
  return (
    <div className={`${TX_CARD} tw-flex tw-flex-wrap tw-items-center tw-gap-3`}>
      <p className="tw-m-0 tw-flex-1 tw-text-sm tw-leading-6 tw-text-iron-200">
        {t(locale, "transactions.signIn.body")}
      </p>
      <Button variant="primary" size="md" onClick={seizeConnect}>
        {t(locale, "transactions.signIn.action")}
      </Button>
    </div>
  );
}

/**
 * The wallet that signs must be the one connected: nothing when it is;
 * else one line saying which wallet to connect, with Connect when none is.
 */
export function TxConnectLine({
  locale,
  wallet,
  connected,
}: {
  readonly locale: SupportedLocale;
  readonly wallet: string | null;
  readonly connected: string | null;
}) {
  const { seizeConnect } = useSeizeConnectContext();
  if (wallet === null || connected === wallet) {
    return null;
  }
  const short = shortHex(wallet);
  return (
    <div
      className="tw-flex tw-flex-wrap tw-items-center tw-gap-3"
      data-connect-line=""
    >
      <p
        role="status"
        className="tw-m-0 tw-flex-1 tw-text-sm tw-leading-6 tw-text-amber-200"
      >
        {connected === null
          ? t(locale, "transactions.connectToSign", { wallet: short })
          : t(locale, "transactions.switchWallet", { wallet: short })}
      </p>
      {connected === null && (
        <Button
          variant="secondary"
          size="md"
          type="button"
          onClick={seizeConnect}
        >
          {t(locale, "transactions.signIn.action")}
        </Button>
      )}
    </div>
  );
}

/** A label and its value, as a record's rows. */
export function TxFact({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-grid tw-gap-1 tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.06] tw-py-3 last:tw-border-b-0 sm:tw-grid-cols-[9rem_1fr] sm:tw-gap-4">
      <dt className="tw-text-sm tw-text-iron-400">{label}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-break-words tw-text-sm tw-text-iron-100">
        {children}
      </dd>
    </div>
  );
}
