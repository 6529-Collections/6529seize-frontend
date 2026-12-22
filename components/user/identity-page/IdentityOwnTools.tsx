"use client";

import { useCallback, useEffect } from "react";
import { useConfig } from "wagmi";
import ChainIdentityHandle from "@/components/chain-identity/ChainIdentityHandle";
import ChainIdentityProfile from "@/components/chain-identity/ChainIdentityProfile";
import { ChainRatingLine } from "@/components/chain-identity/ChainIdentitySummary";
import Button from "@/components/utils/button/Button";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { identityName } from "./identityName";
import OwnChainScope from "./OwnChainScope";
import {
  OwnToolsConnectLine,
  OwnToolsReadState,
  SigningWallet,
  walletList,
} from "./OwnToolsLines";
import {
  closeOwnSections,
  DETAILS_SECTION,
  HANDLE_SECTION,
  toggleOwnSection,
  useBringIntoView,
  useOwnSections,
} from "./ownSections";
import { useOwnChainTools } from "./useOwnChainTools";

/** A toggle whose section is open shows selected, as a chosen filter does. */
const OPEN_VARIANT = "filterSelected";

/** The sections a link can name on the Identity tab. */
const SECTIONS = [
  DETAILS_SECTION,
  HANDLE_SECTION,
  "chain-identity-rating",
] as const;

/**
 * Your identity's own changes on its Identity tab, as /network/identity
 * made them: "Edit your details" (classification, About, website,
 * picture and banner colours), your handle (opened from the header's
 * "Change your handle" too), and the REP and NIC you have left to give.
 * Only on your own identity, signed in with one of its wallets on the
 * chain; IdentityOwnToolsLazy loads it there alone. While the chain's
 * reads for them come in, or after they failed, a line says so in their
 * place; signed in with a wallet that can't make them, a line names the
 * wallets to connect; shown, they name the wallet that signs them.
 */
export default function IdentityOwnTools({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const config = useConfig();
  const { wallet, data, identity, readState, retry, connectTo } =
    useOwnChainTools(profile);
  const open = useOwnSections();
  const refresh = data.refresh;
  const changed = useCallback(() => {
    void refresh();
  }, [refresh]);
  const shown = wallet !== null && identity !== null;
  useBringIntoView(shown, SECTIONS);
  // Leaving the tab closes them: back on it, they are closed again.
  useEffect(() => closeOwnSections, []);

  if (!shown) {
    if (connectTo !== null) {
      return (
        <OwnToolsConnectLine
          text={t(locale, "identityPage.own.connectToChange", {
            name: identityName(profile),
            wallets: walletList(locale, connectTo),
          })}
        />
      );
    }
    return <OwnToolsReadState state={readState} onRetry={retry} />;
  }
  const detailsOpen = open.has(DETAILS_SECTION);
  const handleOpen = open.has(HANDLE_SECTION);
  return (
    <OwnChainScope ruleVersion={data.ruleVersion}>
      <div
        className="tw-mb-4 tw-space-y-4 lg:tw-mb-8"
        data-own-identity-tools=""
      >
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-6 tw-gap-y-2">
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
            <Button
              variant={detailsOpen ? OPEN_VARIANT : "secondary"}
              size="sm"
              aria-expanded={detailsOpen}
              aria-controls={detailsOpen ? DETAILS_SECTION : undefined}
              onClick={() => toggleOwnSection(DETAILS_SECTION)}
            >
              {t(locale, "identityPage.own.editDetails")}
            </Button>
            <Button
              variant={handleOpen ? OPEN_VARIANT : "secondary"}
              size="sm"
              aria-expanded={handleOpen}
              aria-controls={handleOpen ? HANDLE_SECTION : undefined}
              onClick={() => toggleOwnSection(HANDLE_SECTION)}
            >
              {t(
                locale,
                identity.handle === null
                  ? "identityPage.own.claimHandle"
                  : "identityPage.own.changeHandle"
              )}
            </Button>
            <SigningWallet wallet={wallet} />
          </div>
          <ChainRatingLine
            locale={locale}
            identity={identity}
            given={data.given.data}
          />
        </div>
        {detailsOpen ? (
          <ChainIdentityProfile
            wallet={wallet}
            config={config}
            identity={identity}
            sessionKey={data.session.data ?? null}
            refreshFeeBalance={
              readState === null &&
              data.identity.isSuccess &&
              data.ops.isSuccess &&
              data.session.isSuccess
                ? () => {
                    void data.balances.refetch();
                  }
                : undefined
            }
            onChanged={changed}
          />
        ) : null}
        {handleOpen ? (
          <ChainIdentityHandle
            wallet={wallet}
            config={config}
            principalId={identity.principalId}
            currentHandle={identity.handle}
            claim={identity.handleClaim ?? null}
            onChanged={changed}
          />
        ) : null}
      </div>
    </OwnChainScope>
  );
}
