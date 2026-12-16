"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import type { PtdhGrant } from "@/lib/chain-ptdh/gateway";
import { readIdentityFacts } from "@/lib/chain-ptdh/grantReads";
import { giverWords, partyWords } from "@/lib/chain-ptdh/words";
import ProxyTdhGrantForm from "./ProxyTdhGrantForm";
import ProxyTdhWriteStatus from "./ProxyTdhWriteStatus";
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
  handles,
  children,
}: {
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  readonly wallet: Hex;
  readonly handles: Readonly<Record<string, string>>;
  readonly children: (actionsFor: ProxyTdhRowActionsFor) => ReactNode;
}) {
  const write = useProxyTdhWrite(principalId);
  const today = useQuery({
    queryKey: [QueryKey.PROXY_TDH, "identity", principalId.toLowerCase()],
    queryFn: ({ signal }) => readIdentityFacts(principalId, signal),
  });
  const tdhDay = today.data?.tdhDay ?? null;
  const handleOf = (id: Hex): string | null =>
    handles[id.toLowerCase()] ?? null;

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
      {write.target?.op === "PTDH_REVOKE" &&
        write.state.kind !== "confirm" &&
        write.state.kind !== "preparing" && (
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
  locale,
  principalId,
  wallet,
  write,
}: {
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  readonly wallet: Hex;
  readonly write: ProxyTdhWrite;
}) {
  const [open, setOpen] = useState(false);
  if (open) {
    return (
      <ProxyTdhGrantForm
        locale={locale}
        principalId={principalId}
        wallet={wallet}
        write={write}
        onClose={() => setOpen(false)}
      />
    );
  }
  return (
    <div>
      <Button
        variant="primary"
        size="sm"
        disabled={write.locked}
        onClick={() => setOpen(true)}
      >
        {t(locale, "proxyTdh.grant.open")}
      </Button>
    </div>
  );
}
