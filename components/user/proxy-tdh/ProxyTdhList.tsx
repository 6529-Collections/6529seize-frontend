"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import type { PtdhGrant, PtdhParty } from "@/lib/chain-ptdh/gateway";
import {
  dayText,
  isLive,
  partyWords,
  scopeWords,
  shortOf,
  statusWords,
  tdhText,
} from "@/lib/chain-ptdh/words";

type ProxyTdhSide = "gave" | "holds";

interface ProxyTdhListProps {
  readonly locale: SupportedLocale;
  readonly side: ProxyTdhSide;
  readonly heading: string;
  /** Said when the list has no grant at all. */
  readonly empty: string;
  readonly grants: readonly PtdhGrant[];
  readonly handles: Readonly<Record<string, string>>;
  /** Whether the viewer made these grants, so ended ones say when votes return. */
  readonly viewerIsGiver: boolean;
  /** What a running row offers its own identity: End a proxy and more. */
  readonly actions?: ((grant: PtdhGrant) => ReactNode) | undefined;
}

/** One side of an identity's proxy TDH: live grants, then ended ones on request. */
export default function ProxyTdhList({
  locale,
  side,
  heading,
  empty,
  grants,
  handles,
  viewerIsGiver,
  actions,
}: ProxyTdhListProps) {
  const headingId = useId();
  const endedId = useId();
  const [showEnded, setShowEnded] = useState(false);
  const live = grants.filter(isLive);
  const ended = grants.filter((grant) => !isLive(grant));

  return (
    <section aria-labelledby={headingId} data-testid={`proxy-tdh-${side}`}>
      <h3
        id={headingId}
        className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100"
      >
        {heading}
      </h3>
      {grants.length === 0 ? (
        <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-400">{empty}</p>
      ) : (
        <>
          {live.length === 0 ? (
            <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-400">
              {t(locale, "proxyTdh.tab.noneActive")}
            </p>
          ) : (
            <GrantRows
              locale={locale}
              side={side}
              grants={live}
              handles={handles}
              viewerIsGiver={viewerIsGiver}
              actions={actions}
            />
          )}
          {ended.length > 0 && (
            <div className="tw-mt-3">
              <button
                type="button"
                aria-expanded={showEnded}
                aria-controls={endedId}
                onClick={() => setShowEnded((shown) => !shown)}
                className="tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-medium tw-text-primary-400 hover:tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
              >
                {showEnded
                  ? t(locale, "proxyTdh.tab.hideEnded")
                  : t(locale, "proxyTdh.tab.showEnded", {
                      count: ended.length,
                    })}
              </button>
              <div id={endedId} hidden={!showEnded}>
                {showEnded && (
                  <GrantRows
                    locale={locale}
                    side={side}
                    grants={ended}
                    handles={handles}
                    viewerIsGiver={viewerIsGiver}
                  />
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** "to" the holder on the grantor's list; "from" the grantor on the holder's. */
function sideWords(
  locale: SupportedLocale,
  side: ProxyTdhSide,
  grant: PtdhGrant,
  handleOf: (id: Hex) => string | null
) {
  if (side === "gave") {
    return tRich(locale, "proxyTdh.row.to", {
      party: (
        <PartyName
          key="party"
          locale={locale}
          party={grant.grantee}
          handleOf={handleOf}
        />
      ),
    });
  }
  const key =
    grant.grantee.kind === "wallet"
      ? "proxyTdh.row.fromToWallet"
      : "proxyTdh.row.from";
  return tRich(locale, key, {
    party: (
      <PartyName
        key="party"
        locale={locale}
        party={{ kind: "identity", principalId: grant.grantor, wallet: null }}
        handleOf={handleOf}
      />
    ),
    wallet: shortOf(grant.grantee.wallet ?? ""),
  });
}

function GrantRows({
  locale,
  side,
  grants,
  handles,
  viewerIsGiver,
  actions,
}: {
  readonly locale: SupportedLocale;
  readonly side: ProxyTdhSide;
  readonly grants: readonly PtdhGrant[];
  readonly handles: Readonly<Record<string, string>>;
  readonly viewerIsGiver: boolean;
  readonly actions?: ((grant: PtdhGrant) => ReactNode) | undefined;
}) {
  const handleOf = (id: Hex): string | null =>
    handles[id.toLowerCase()] ?? null;
  return (
    <ul className="tw-m-0 tw-mt-2 tw-list-none tw-space-y-2 tw-p-0">
      {grants.map((grant) => (
        <li
          key={grant.grantId}
          className="tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.07] tw-bg-iron-900/60 tw-px-3 tw-py-2.5 tw-text-sm"
        >
          <p className="tw-m-0 tw-font-medium tw-text-iron-100">
            {t(locale, "proxyTdh.row.amount", {
              amount: tdhText(locale, grant.amount),
            })}{" "}
            <span className="tw-font-normal tw-text-iron-300">
              {sideWords(locale, side, grant, handleOf)}
            </span>
          </p>
          <p className="tw-mb-0 tw-mt-1 tw-text-iron-300">
            {t(locale, "proxyTdh.row.for", {
              scope: scopeWords(locale, grant.scope),
            })}
          </p>
          <p className="tw-mb-0 tw-mt-1 tw-text-iron-400">
            {t(locale, "proxyTdh.row.until", {
              date: dayText(locale, grant.endDay),
            })}
            {" · "}
            <span data-testid="proxy-tdh-status">
              {statusWords(locale, grant, viewerIsGiver && side === "gave")}
            </span>
          </p>
          {actions?.(grant)}
        </li>
      ))}
    </ul>
  );
}

/** A party's name, linked to its identity page when the page knows its handle. */
function PartyName({
  locale,
  party,
  handleOf,
}: {
  readonly locale: SupportedLocale;
  readonly party: PtdhParty;
  readonly handleOf: (id: Hex) => string | null;
}) {
  const handle =
    party.kind === "identity" && party.principalId !== null
      ? handleOf(party.principalId)
      : null;
  if (handle) {
    return (
      <Link
        href={`/${encodeURIComponent(handle)}`}
        className="tw-text-iron-100 tw-underline tw-decoration-iron-500 tw-underline-offset-2 hover:tw-decoration-iron-100"
      >
        {handle}
      </Link>
    );
  }
  return <>{partyWords(locale, party, handleOf)}</>;
}
