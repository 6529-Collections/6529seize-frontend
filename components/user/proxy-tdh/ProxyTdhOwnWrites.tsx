"use client";

import {
  WRAP_BUTTON,
  ACTIONS,
  HELP,
} from "@/components/user/proxy/proxyStyles";
import { useQuery } from "@tanstack/react-query";
import { useState, useRef, useLayoutEffect, type ReactNode } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import Button from "@/components/utils/button/Button";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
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
  renderHeader,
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
  readonly renderHeader: (trigger: ReactNode) => ReactNode;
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
          <p
            className={`${HELP} ${ACTIONS} [overflow-wrap:anywhere] @[68rem]/proxy:tw-text-right`}
          >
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
        isProfile
        renderHeader={renderHeader}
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
  isProfile,
  renderHeader,
  recipient,
  locale,
  principalId,
  wallet,
  write,
}: {
  readonly isProfile: boolean;
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  readonly wallet: Hex;
  readonly renderHeader?: (trigger: ReactNode) => ReactNode;
  readonly recipient?: ProfileRecipient | undefined;
  readonly write: ProxyTdhWrite;
}) {
  const isMobile = useIsMobileLayoutViewport();
  const offerSheet = isProfile && isMobile;
  // Choose the layout once per open so rotating the device keeps the draft.
  const [view, setView] = useState<"inline" | "sheet" | "closing" | null>(null);
  const inSheet = view === "sheet" || view === "closing";
  const toggle = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (view === "inline") container.current?.querySelector("h3")?.focus();
    if (view === null && wasOpen.current) toggle.current?.focus();
    wasOpen.current = view !== null;
  }, [view]);
  const close = () => setView(null);
  const trigger = view !== "inline" && (
    <Button
      className={WRAP_BUTTON}
      ref={toggle}
      aria-expanded={view === "sheet"}
      aria-haspopup={offerSheet || inSheet ? "dialog" : undefined}
      variant="primary"
      size="sm"
      disabled={write.locked}
      onClick={() => setView(offerSheet ? "sheet" : "inline")}
    >
      {t(locale, "proxyTdh.grant.open")}
    </Button>
  );
  const content = (
    <>
      <ProxyTdhProgress
        locale={locale}
        op={write.target?.op}
        state={write.state}
      />
      {view !== null && (
        <ProxyTdhGrantForm
          key={write.completedGrants}
          isProfile={isProfile}
          inSheet={inSheet}
          profileRecipient={recipient}
          locale={locale}
          principalId={principalId}
          wallet={wallet}
          write={write}
          onClose={close}
          review={
            write.target?.op === "PTDH_GRANT" &&
            write.state.kind !== "idle" && (
              <ProxyTdhWriteStatus
                locale={locale}
                inGrant
                op="PTDH_GRANT"
                state={write.state}
                note={write.note}
                onConfirm={() => void write.confirm()}
                onCancel={write.cancel}
              />
            )
          }
        />
      )}
    </>
  );
  return (
    <div ref={container}>
      {renderHeader ? renderHeader(trigger) : trigger}
      {inSheet ? (
        <MobileWrapperDialog
          isOpen={view === "sheet"}
          title={t(locale, "proxyTdh.grant.heading")}
          closeLabel={t(locale, "proxyTdh.grant.close")}
          onClose={() => setView("closing")}
          onAfterLeave={close}
          busy={write.locked}
          focusTitleOnOpen
          closeOnBackdropClick
          headerClassName="!tw-px-5"
          tall
        >
          {content}
        </MobileWrapperDialog>
      ) : (
        content
      )}
    </div>
  );
}
