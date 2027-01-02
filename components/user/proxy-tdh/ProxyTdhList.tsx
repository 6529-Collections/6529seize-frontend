"use client";

import { HEADING, CARD, LINE } from "@/components/user/proxy/proxyStyles";
import { displayHandle } from "@/helpers/chainHandle";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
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
      <h3 id={headingId} className={HEADING}>
        {heading}
      </h3>
      <div className={`${CARD} tw-mt-3`}>
        {live.length === 0 ? (
          <p className="tw-m-0 tw-text-balance tw-p-5 tw-text-meta/5 tw-font-normal tw-italic tw-text-iron-500">
            {grants.length === 0 ? empty : t(locale, "proxyTdh.tab.noneActive")}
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
          <div className="tw-px-5">
            <div className={`${LINE} [&_a]:tw-text-iron-400`}>
              <button
                type="button"
                aria-expanded={showEnded}
                aria-controls={endedId}
                onClick={() => setShowEnded((shown) => !shown)}
                className="tw-inline-flex tw-min-h-12 tw-cursor-pointer tw-items-center tw-gap-1.5 tw-border-0 tw-bg-transparent tw-p-0 tw-text-meta tw-font-medium tw-text-iron-400 tw-transition-colors [font-family:inherit] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-iron-100"
              >
                {showEnded
                  ? t(locale, "proxyTdh.tab.hideEnded")
                  : t(locale, "proxyTdh.tab.showEnded", {
                      count: ended.length,
                    })}
                <ChevronDownIcon
                  aria-hidden="true"
                  className={`tw-size-3.5 tw-transition-transform motion-reduce:tw-transition-none ${showEnded ? "tw-rotate-180" : ""}`}
                />
              </button>
              <div id={endedId} hidden={!showEnded}>
                {showEnded && (
                  <GrantRows
                    locale={locale}
                    side={side}
                    grants={ended}
                    ended
                    handles={handles}
                    viewerIsGiver={viewerIsGiver}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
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

function statusClass(locale: SupportedLocale, status: string) {
  if (status === t(locale, "proxyTdh.status.active")) {
    return "tw-font-medium tw-text-emerald-400";
  }
  if (status === t(locale, "proxyTdh.status.pending")) {
    return "tw-font-medium tw-text-amber-300";
  }
  return "";
}

function GrantRows({
  ended = false,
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
  readonly ended?: boolean;
  readonly handles: Readonly<Record<string, string>>;
  readonly viewerIsGiver: boolean;
  readonly actions?: ((grant: PtdhGrant) => ReactNode) | undefined;
}) {
  const handleOf = (id: Hex): string | null =>
    handles[id.toLowerCase()] ?? null;
  return (
    <ul
      className={`tw-m-0 tw-list-none tw-py-0 ${ended ? "tw-px-0" : "tw-px-5"}`}
    >
      {grants.map((grant) => {
        const status = statusWords(
          locale,
          grant,
          viewerIsGiver && side === "gave"
        );
        const tone = statusClass(locale, status);
        return (
          <li
            key={grant.grantId}
            className={`${LINE} tw-py-4 first:tw-border-t-0`}
          >
            <div
              className={`tw-grid tw-grid-cols-1 tw-items-center tw-gap-x-8 tw-gap-y-2.5 @2xl/proxy:tw-grid-cols-[minmax(0,20rem)_minmax(0,1fr)] ${actions ? "@[68rem]/proxy:tw-grid-cols-[minmax(0,20rem)_minmax(0,1fr)_23rem]" : ""}`}
            >
              <div className="tw-min-w-0">
                <p
                  className={`tw-m-0 tw-text-sm tw-font-semibold tw-leading-5 ${ended ? "tw-text-iron-400" : "tw-text-iron-100"}`}
                >
                  {t(locale, "proxyTdh.row.amount", {
                    amount: tdhText(locale, grant.amount),
                  })}
                </p>
                <p className="tw-m-0 tw-mt-0.5 tw-text-meta tw-leading-5 tw-text-iron-400 [overflow-wrap:anywhere]">
                  {sideWords(locale, side, grant, handleOf)}
                </p>
              </div>
              <div className="tw-min-w-0 [overflow-wrap:anywhere]">
                <p
                  className={`tw-m-0 tw-text-pretty tw-text-sm tw-leading-5 ${ended ? "tw-text-iron-400" : "tw-text-iron-300"}`}
                >
                  {t(locale, "proxyTdh.row.for", {
                    scope: scopeWords(locale, grant.scope),
                  })}
                </p>
                <p className="tw-m-0 tw-mt-0.5 tw-text-meta tw-leading-5 tw-text-iron-400">
                  {t(locale, "proxyTdh.row.until", {
                    date: dayText(locale, grant.endDay),
                  })}
                  {" · "}
                  <span className={tone} data-testid="proxy-tdh-status">
                    {status}
                  </span>
                </p>
              </div>
              {actions?.(grant)}
            </div>
          </li>
        );
      })}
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
        className="tw-font-medium tw-text-iron-100 tw-no-underline tw-transition-colors desktop-hover:hover:tw-text-white"
      >
        {displayHandle(handle)}
      </Link>
    );
  }
  return <>{partyWords(locale, party, handleOf)}</>;
}
