"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useConfig } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import ChainIdentityHandle from "@/components/chain-identity/ChainIdentityHandle";
import ChainIdentityProfile from "@/components/chain-identity/ChainIdentityProfile";
import { ChainRatingLine } from "@/components/chain-identity/ChainIdentitySummary";
import {
  IdentityPickerContext,
  type IdentityPicker,
} from "@/components/chain-identity/IdentityFormSelect";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import Button from "@/components/utils/button/Button";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsMdViewportOrUnknown from "@/hooks/useIsMdViewportOrUnknown";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/identity-page";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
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

function IdentityEditorDialog({
  id,
  title,
  open,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly open: boolean;
  readonly children: ReactNode;
}) {
  // Start the form's reads on first open, then keep the draft until tab exit.
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  // MobileWrapperDialog's tabletModal centers at Tailwind's md breakpoint.
  const isSheet = useIsMdViewportOrUnknown() === false;
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [picker, setPicker] = useState<IdentityPicker | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const pickerView = useMemo(
    () =>
      isSheet && target ? { target, active: picker, show: setPicker } : "modal",
    [isSheet, target, picker]
  );
  if (picker && (!open || !isSheet)) setPicker(null);
  useEffect(() => {
    if (picker || !open) {
      trigger.current = picker?.trigger ?? null;
      return;
    }
    // The shared header focuses the new title when views change.
    if (!trigger.current) return;
    const frame = globalThis.requestAnimationFrame(() => {
      trigger.current?.focus({ preventScroll: true });
      trigger.current = null;
    });
    return () => globalThis.cancelAnimationFrame(frame);
  }, [open, picker]);
  if (!opened) return null;
  const back = picker ? () => setPicker(null) : undefined;
  return (
    <MobileWrapperDialog
      id={id}
      title={picker?.title ?? title}
      isOpen={open}
      onClose={() => closeOwnSection(id)}
      onBack={back}
      onEscape={back}
      tabletModal
      tall
      fixedHeight={!!picker}
      noPadding
      scrollableContent={false}
      focusTitleOnOpen={!picker}
      keepMounted
      maxWidthClass="md:tw-max-w-2xl"
      zIndexClassName="tw-z-[998]"
      surfaceClassName="tw-@container/own tw-bg-iron-950"
      headerClassName="!tw-px-5 tw-pb-2 tw-pt-2 @xl/own:!tw-px-7 md:tw-pt-5"
      titleClassName="!tw-text-lg !tw-font-semibold"
    >
      <IdentityPickerContext.Provider value={pickerView}>
        <div
          hidden={!!picker}
          className="tw-min-h-0 tw-scroll-py-3 tw-overflow-y-auto tw-overscroll-contain tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 desktop-hover:hover:tw-scrollbar-thumb-iron-300"
        >
          {children}
        </div>
        <div
          ref={setTarget}
          hidden={!picker}
          className="tw-min-h-0 tw-overflow-y-auto tw-overscroll-contain"
        />
      </IdentityPickerContext.Provider>
    </MobileWrapperDialog>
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
  const { setToast } = useAuth();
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
        className="tw-mb-6 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-900 tw-pb-5 tw-@container/owner lg:tw-mb-8 lg:tw-border-b-0 lg:tw-pb-0"
        data-own-identity-tools=""
      >
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-6 tw-gap-y-4">
          <div className="tw-flex tw-min-w-0 tw-grow tw-basis-full tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2 @[40rem]/owner:tw-basis-auto">
            <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-2 [&>button]:tw-grow [&>button]:tw-px-2 @[18rem]/owner:[&>button]:tw-px-3">
              <Button
                aria-haspopup="dialog"
                variant={detailsOpen ? OPEN_VARIANT : "secondary"}
                size="sm"
                aria-expanded={detailsOpen}
                aria-controls={detailsOpen ? DETAILS_SECTION : undefined}
                onClick={() => toggleOwnSection(DETAILS_SECTION)}
              >
                {t(locale, "identityPage.own.editDetails")}
              </Button>
              <Button
                aria-haspopup="dialog"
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
            </div>
            <SigningWallet wallet={wallet} />
          </div>
          <ChainRatingLine
            locale={locale}
            identity={identity}
            given={data.given.data}
          />
        </div>
        <IdentityEditorDialog
          id={DETAILS_SECTION}
          title={t(locale, "chainIdentity.profile.heading")}
          open={detailsOpen}
        >
          <ChainIdentityProfile
            embedded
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
            onSaved={(final) => {
              closeOwnSection(DETAILS_SECTION);
              setToast({
                type: "success",
                title: t(locale, "user.profileHeader.edit.success"),
                description: final ? undefined : inBlockWords(locale).note,
              });
            }}
          />
        </IdentityEditorDialog>
        <IdentityEditorDialog
          id={HANDLE_SECTION}
          title={t(locale, "chainIdentity.handle.heading")}
          open={handleOpen}
        >
          <ChainIdentityHandle
            embedded
            wallet={wallet}
            config={config}
            principalId={identity.principalId}
            currentHandle={identity.handle}
            claim={identity.handleClaim ?? null}
            onChanged={changed}
          />
        </IdentityEditorDialog>
      </div>
    </OwnChainScope>
  );
}
