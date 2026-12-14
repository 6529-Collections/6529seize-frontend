"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, type ReactNode } from "react";
import type { Hex } from "viem";

import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import type { DoEntry } from "@/lib/chain-transactions/do/entry";
import { entryBySlug } from "@/lib/chain-transactions/do/entryBySlug";
import { formOf } from "@/lib/chain-transactions/do/form";
import { entryStart, linkParams } from "@/lib/chain-transactions/do/linkParams";
import type { OpsFacts } from "@/lib/chain-transactions/reads";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";

import { TX_CARD, TX_LINK, TxFrame, TxSignIn, TxStatus } from "../txUi";
import { txKey, useTxBase } from "../useTxBase";

import { DoForm } from "./DoForm";
import { helpText, sayText } from "./doWords";
import { devStartProblems } from "./useDoPicks";

/** A plain card with one sentence. */
const Card = ({
  data,
  children,
}: {
  readonly data: string;
  readonly children: ReactNode;
}) => (
  <p
    className={`${TX_CARD} tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200`}
    {...{ [`data-${data}`]: "" }}
  >
    {children}
  </p>
);

/**
 * Whether the chain runs the entry's operation yet: GET /v1/ops lists it,
 * and its rule version has come (an operation the chain opens later names
 * the version it opens at).
 */
function servedNow(entry: DoEntry, facts: OpsFacts): boolean {
  const op = SIGNED_OPS[entry.op];
  return (
    facts.names.has(op.codec.name) &&
    (op.fromRule === undefined || facts.ruleVersion >= op.fromRule)
  );
}

/** Never aborted: for the entry's checks, which read nothing. */
const STILL = new AbortController().signal;

/** A link's values, by name, in the order the address gives them. */
type LinkQuery = readonly (readonly [string, string])[];

/**
 * Once the chain's facts and the identity are in: the screen's start (the
 * link's values, the entry's reads and the form's first values,
 * linkParams.ts entryStart), then its form (DoForm).
 */
function DoReads({
  locale,
  entry,
  query,
  facts,
  wallet,
  connected,
  identity,
  networkId,
}: {
  readonly locale: SupportedLocale;
  readonly entry: DoEntry;
  readonly query: LinkQuery;
  readonly facts: OpsFacts;
  readonly wallet: Hex;
  readonly connected: Hex | null;
  readonly identity: ChainIdentity | null;
  readonly networkId: Hex | null;
}) {
  const form = useMemo(() => formOf(entry), [entry]);
  const id = identity?.principalId ?? null;
  const handle = identity?.handle ?? null;
  // A form the screen can't fill stops it below, so nothing is read for it.
  const start = useQuery({
    queryKey: txKey("do-start", entry.slug, wallet, id, query),
    queryFn: ({ signal }) =>
      entryStart(entry, query, {
        wallet,
        identity: id === null ? null : { id, handle },
        signal,
      }),
    enabled: form.unfilled.length === 0,
    staleTime: 15_000,
    retry: 1,
  });
  // The entry's checks run long after the start's read is done, and read
  // nothing themselves: their context keeps a signal never aborted.
  const begun = useMemo(() => {
    const data = start.data;
    return data === undefined || "refused" in data || "problems" in data
      ? null
      : { ...data, ctx: { ...data.ctx, signal: STILL } };
  }, [start.data]);
  // The entry's own mistakes at the start: named once in development.
  const startProblems =
    start.data !== undefined && "problems" in start.data
      ? start.data.problems
      : null;
  useEffect(() => {
    if (startProblems !== null) {
      devStartProblems(entry.slug, startProblems);
    }
  }, [entry.slug, startProblems]);
  if (form.unfilled.length > 0 || startProblems !== null) {
    return (
      <Card data="cant-fill">
        {t(locale, "transactions.doScreen.cantFill")}
      </Card>
    );
  }
  if (start.isError) {
    return (
      <TxStatus
        locale={locale}
        kind="error"
        onRetry={() => void start.refetch()}
      />
    );
  }
  if (start.data !== undefined && "refused" in start.data) {
    return <Card data="bad-link">{sayText(locale, start.data.refused)}</Card>;
  }
  if (begun === null) {
    return <TxStatus locale={locale} kind="loading" />;
  }
  return (
    // A read that refreshes changes what the picks offer, never what the
    // person has typed: the form starts from the first read only.
    <DoForm
      locale={locale}
      entry={entry}
      reads={begun.reads}
      ctx={begun.ctx}
      values={begun.values}
      facts={facts}
      networkId={networkId}
      connected={connected}
    />
  );
}

/**
 * /transactions/do/{slug}: the screen for one kind of change, from its
 * entry (entry.ts). Its title is the Transactions page row that opens it;
 * its fields, checks and signers are the entry's; the check before
 * signing, the signing and the record afterwards are every screen's.
 */
export default function DoScreen({ entry }: { readonly entry: DoEntry }) {
  const locale = useBrowserLocale();
  const search = useSearchParams();
  const query = useMemo<LinkQuery>(() => [...search.entries()], [search]);
  const link = useMemo(() => linkParams(entry, query), [entry, query]);
  const row = entryBySlug(entry.slug, [entry])?.row ?? null;
  const title =
    row === null
      ? t(locale, "transactions.doScreen.title")
      : t(locale, row.name, row.values ?? {});
  useSetTitle(title);
  const { ready, open, wallet, connected, ops, network, identity } =
    useTxBase();
  const lede =
    helpText(locale, entry.row, "lede") ??
    (row === null ? undefined : t(locale, row.line, row.values ?? {}));
  const frame = (body: ReactNode) => (
    <TxFrame locale={locale} title={title} lede={lede}>
      {body}
    </TxFrame>
  );

  // A link's value the entry refuses stops the screen before anything is read.
  if ("refused" in link) {
    return frame(<Card data="bad-link">{sayText(locale, link.refused)}</Card>);
  }
  if (!ready) {
    return frame(<TxStatus locale={locale} kind="loading" />);
  }
  if (!open) {
    return frame(<TxStatus locale={locale} kind="closed" />);
  }
  if (wallet === null) {
    return frame(<TxSignIn locale={locale} />);
  }
  if (ops.isError || identity.isError || ops.data === null) {
    return frame(
      <TxStatus
        locale={locale}
        kind="error"
        onRetry={() => {
          void ops.refetch();
          void identity.refetch();
        }}
      />
    );
  }
  if (ops.isPending || identity.isPending) {
    return frame(<TxStatus locale={locale} kind="loading" />);
  }
  if (!servedNow(entry, ops.data)) {
    return frame(
      <Card data="not-served">{t(locale, "transactions.doScreen.notYet")}</Card>
    );
  }
  if (entry.actor === "identity" && identity.data === null) {
    return frame(
      <Card data="no-identity">
        {tRich(locale, "transactions.doScreen.noIdentityCard", {
          link: (
            <Link key="link" href="/network/identity" className={TX_LINK}>
              {t(locale, "transactions.noIdentity.link")}
            </Link>
          ),
        })}
      </Card>
    );
  }
  return frame(
    <DoReads
      locale={locale}
      entry={entry}
      query={query}
      facts={ops.data}
      wallet={wallet}
      connected={connected}
      identity={identity.data}
      networkId={network.data ?? null}
    />
  );
}
