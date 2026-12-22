"use client";

import { XMarkIcon } from "@heroicons/react/24/outline";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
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
  closeOwnSection,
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

function RetainedForm({
  open,
  children,
}: {
  readonly open: boolean;
  readonly children: ReactNode;
}) {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return opened ? <div hidden={!open}>{children}</div> : null;
}

function CloseButton({ onClose }: { readonly onClose: () => void }) {
  const close = t(useBrowserLocale(), "identityPage.scale.close");
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={close}
      title={close}
      className="-tw-mr-3 tw-inline-flex tw-size-11 tw-shrink-0 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-400 tw-transition-colors tw-duration-150 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 @xl/own:tw-size-9 desktop-hover:hover:tw-text-white motion-reduce:tw-transition-none"
    >
      <XMarkIcon className="tw-size-5" aria-hidden="true" />
    </button>
  );
}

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
  const detailsButton = useRef<HTMLButtonElement>(null);
  const handleButton = useRef<HTMLButtonElement>(null);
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
              ref={detailsButton}
              variant={detailsOpen ? OPEN_VARIANT : "secondary"}
              size="sm"
              aria-expanded={detailsOpen}
              aria-controls={detailsOpen ? DETAILS_SECTION : undefined}
              onClick={() => toggleOwnSection(DETAILS_SECTION)}
            >
              {t(locale, "identityPage.own.editDetails")}
            </Button>
            <Button
              ref={handleButton}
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
        <RetainedForm open={detailsOpen}>
          <ChainIdentityProfile
            closeButton={
              <CloseButton
                onClose={() => {
                  closeOwnSection(DETAILS_SECTION);
                  detailsButton.current?.focus({ preventScroll: true });
                }}
              />
            }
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
        </RetainedForm>
        <RetainedForm open={handleOpen}>
          <ChainIdentityHandle
            closeButton={
              <CloseButton
                onClose={() => {
                  closeOwnSection(HANDLE_SECTION);
                  handleButton.current?.focus({ preventScroll: true });
                }}
              />
            }
            wallet={wallet}
            config={config}
            principalId={identity.principalId}
            currentHandle={identity.handle}
            claim={identity.handleClaim ?? null}
            onChanged={changed}
          />
        </RetainedForm>
      </div>
    </OwnChainScope>
  );
}
