"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, useRef, useEffect, type ReactNode } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import type { PtdhGrant } from "@/lib/chain-ptdh/gateway";
import { readIdentityFacts } from "@/lib/chain-ptdh/grantReads";
import { isLive, giverWords, partyWords } from "@/lib/chain-ptdh/words";
import type { ProfileRecipient } from "./grantFormChecks";
import ProxyTdhGrantForm from "./ProxyTdhGrantForm";
import ProxyTdhWriteStatus, { ProxyTdhProgress } from "./ProxyTdhWriteStatus";
import ProxyTdhRowActions from "./ProxyTdhRowActions";
import { useProxyTdhWrite, type ProxyTdhWrite } from "./useProxyTdhWrite";

/** What a running row of one list offers. */
export type ProxyTdhRowActionsFor = (
  side: "granted" | "held"
) => (grant: PtdhGrant) => ReactNode;

/**
 * Grant proxy TDH, and End a proxy and Change when a proxy ends on each
 * running row, for the signed-in identity's own lists, signed by its
 * connected wallet. One change runs at a time.
 */
export default function ProxyTdhOwnWrites({
  locale,
  principalId,
  wallet,
  lists,
  children,
}: {
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  readonly wallet: Hex;
  readonly lists: {
    readonly handles: Readonly<Record<string, string>>;
    readonly gave: readonly PtdhGrant[];
    readonly holds: readonly PtdhGrant[];
  };
  readonly children: (actionsFor: ProxyTdhRowActionsFor) => ReactNode;
}) {
  const write = useProxyTdhWrite(principalId);
  const today = useQuery({
    queryKey: [QueryKey.PROXY_TDH, "identity", principalId.toLowerCase()],
    queryFn: ({ signal }) => readIdentityFacts(principalId, signal),
  });
  const tdhDay = today.data?.tdhDay ?? null;
  const handleOf = (id: Hex): string | null =>
    lists.handles[id.toLowerCase()] ?? null;

  const onRow = (grant: PtdhGrant) =>
    grant.grantId === write.target?.key && isLive(grant);
  const rowMissing =
    write.target !== null &&
    write.target.op !== "PTDH_GRANT" &&
    !lists.gave.some(onRow) &&
    !lists.holds.some(onRow);
  const actionsFor: ProxyTdhRowActionsFor = (side) =>
    function renderRow(grant) {
      if (
        side === "held" &&
        grant.grantee.kind === "wallet" &&
        grant.grantee.wallet?.toLowerCase() !== wallet.toLowerCase()
      ) {
        return (
          <p className="tw-mt-2 tw-text-sm tw-text-iron-300">
            {t(locale, "proxyTdh.write.switchWallet", {
              wallet: grant.grantee.wallet ?? "",
            })}
          </p>
        );
      }
      const name =
        side === "granted"
          ? partyWords(locale, grant.grantee, handleOf)
          : giverWords(locale, grant, handleOf);
      return (
        <ProxyTdhRowActions
          locale={locale}
          principalId={principalId}
          side={side}
          grant={grant}
          name={name}
          wallet={wallet}
          tdhDay={tdhDay}
          write={write}
        />
      );
    };

  return (
    <>
      <ProxyTdhGrantPanel
        locale={locale}
        principalId={principalId}
        wallet={wallet}
        write={write}
      />
      {rowMissing && (
        <ProxyTdhWriteStatus
          locale={locale}
          op={write.target.op}
          state={write.state}
          note={write.note}
          onConfirm={() => void write.confirm()}
          onCancel={write.cancel}
        />
      )}
      {children(actionsFor)}
    </>
  );
}

/** The Grant proxy TDH button, and its form once opened. */
export function ProxyTdhGrantPanel({
  recipient,
  locale,
  principalId,
  wallet,
  write,
}: {
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  readonly wallet: Hex;
  readonly recipient?: ProfileRecipient | undefined;
  readonly write: ProxyTdhWrite;
}) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const changed = useRef(false);
  useEffect(() => {
    if (!changed.current) return;
    changed.current = false;
    if (open) container.current?.querySelector("h3")?.focus();
    else toggle.current?.focus();
  }, [open]);
  const change = (next: boolean) => {
    changed.current = true;
    setOpen(next);
  };
  return (
    <div ref={container}>
      <ProxyTdhProgress
        locale={locale}
        op={write.target?.op}
        state={write.state}
      />
      {open ? (
        <>
          <ProxyTdhGrantForm
            key={write.completedGrants}
            profileRecipient={recipient}
            locale={locale}
            principalId={principalId}
            wallet={wallet}
            write={write}
            onClose={() => change(false)}
          />
          {write.target?.op === "PTDH_GRANT" && (
            <ProxyTdhWriteStatus
              locale={locale}
              op="PTDH_GRANT"
              state={write.state}
              note={write.note}
              onConfirm={() => void write.confirm()}
              onCancel={write.cancel}
            />
          )}
        </>
      ) : (
        <Button
          ref={toggle}
          variant="primary"
          size="sm"
          disabled={write.locked}
          onClick={() => change(true)}
        >
          {t(locale, "proxyTdh.grant.open")}
        </Button>
      )}
    </div>
  );
}
