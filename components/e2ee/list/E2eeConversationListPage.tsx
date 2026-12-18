"use client";

import {
  DevicePhoneMobileIcon,
  LockClosedIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";
import PreferencesGearLink from "@/components/preferences/PreferencesGearLink";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";
import Button from "@/components/utils/button/Button";
import { getButtonClasses } from "@/components/utils/button/buttonStyles";
import { type UseE2eeResult, useE2ee } from "@/hooks/e2ee/useE2ee";
import {
  getEncryptedDevicesPhoneHref,
  getEncryptedDevicesRoute,
} from "@/helpers/navigation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { usePhoneMessagesLayout } from "@/hooks/usePhoneMessagesLayout";
import useCreateModalState from "@/hooks/useCreateModalState";
import { t } from "@/i18n/messages";
import { E2EE_INITIAL_INBOX_WAIT_MS } from "@/lib/e2ee/types";
import { E2eeNewDeviceNotice } from "../devices/E2eeNewDeviceNotice";
import { E2eeRenewalBanner } from "../gate/E2eeRenewalBanner";
import { BackupNudgeBanner } from "../backup/BackupNudgeBanner";
import { E2eeRouteGate } from "../gate/E2eeRouteGate";
import { E2EE_PHONE_HEADER_ACTION_CLASS } from "../ui/E2eePhoneHeader";
import { E2eeCenteredMessage } from "../ui/E2eePageShell";
import { E2eeConversationList } from "./E2eeConversationList";
import { useSyncEncryptedPush } from "./useSyncEncryptedPush";

const ACTION_LINK_CLASS =
  "tw-inline-flex tw-h-9 tw-items-center tw-gap-1.5 tw-rounded-lg tw-border tw-border-solid tw-px-2.5 tw-text-xs tw-font-semibold tw-no-underline tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";

function DevicesLink({
  phone,
  compact,
}: {
  readonly phone: boolean;
  readonly compact: boolean;
}) {
  const locale = useBrowserLocale();
  return (
    <Link
      href={phone ? getEncryptedDevicesPhoneHref() : getEncryptedDevicesRoute()}
      title={t(locale, "e2ee.devices.open")}
      aria-label={t(locale, "e2ee.devices.open")}
      className={
        phone
          ? E2EE_PHONE_HEADER_ACTION_CLASS
          : `${ACTION_LINK_CLASS} tw-border-white/10 tw-bg-white/[0.07] tw-text-iron-100 desktop-hover:hover:tw-bg-white/10`
      }
    >
      <DevicePhoneMobileIcon
        aria-hidden="true"
        className={phone ? "tw-size-5" : "tw-size-4"}
      />
      {!phone && !compact && (
        <>
          {/* A short label on narrow screens (no icon-only entry to backup),
              the full one from sm; the accessible name contains both. */}
          <span className="sm:tw-hidden">
            {t(locale, "e2ee.action.devicesShort")}
          </span>
          <span className="tw-hidden sm:tw-inline">
            {t(locale, "e2ee.action.devices")}
          </span>
        </>
      )}
    </Link>
  );
}

function useInboxRecheck(engine: UseE2eeResult["engine"]) {
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    if (!checking) return;
    const timer = globalThis.setTimeout(
      () => setChecking(false),
      E2EE_INITIAL_INBOX_WAIT_MS
    );
    return () => globalThis.clearTimeout(timer);
  }, [checking]);
  const checkAgain = () => {
    if (!engine) return;
    setChecking(true);
    void engine
      .sync({ recheckInbox: true })
      .catch(() => undefined)
      .finally(() => setChecking(false));
  };
  return { checking, checkAgain };
}

function useInboxStatus(
  initialSyncStatus: UseE2eeResult["initialSyncStatus"],
  hasChats: boolean,
  checking: boolean
) {
  const locale = useBrowserLocale();
  const waiting = initialSyncStatus === "waiting";
  const loading =
    checking || waiting || (!hasChats && initialSyncStatus === "pending");
  const showRetry =
    !checking &&
    !hasChats &&
    (initialSyncStatus === "failed" || initialSyncStatus === "delayed");
  const awaitingInvitation = initialSyncStatus === "awaiting-invitation";
  const showEmpty =
    !checking &&
    !hasChats &&
    (awaitingInvitation || initialSyncStatus === "complete");
  const emptyTitle = t(
    locale,
    awaitingInvitation
      ? "e2ee.list.awaitingInvitation.title"
      : "e2ee.list.empty.title"
  );
  let status = "";
  if (loading) status = t(locale, "e2ee.list.loading");
  if (waiting && !checking) status = t(locale, "e2ee.list.waiting");
  if (showRetry) {
    status = t(
      locale,
      initialSyncStatus === "delayed" ? "e2ee.list.delayed" : "e2ee.list.error"
    );
  }
  if (showEmpty && awaitingInvitation) status = emptyTitle;
  return {
    loading,
    showEmpty,
    showRetry,
    awaitingInvitation,
    emptyTitle,
    status,
  };
}

function EncryptedChats({
  e2ee,
  activeGroup,
}: {
  readonly e2ee: UseE2eeResult;
  readonly activeGroup: string | null;
}) {
  const phone = usePhoneMessagesLayout();
  const locale = useBrowserLocale();
  const { conversations, profileId, initialSyncStatus, engine } = e2ee;
  const hasChats = conversations.length > 0;
  const { checking, checkAgain } = useInboxRecheck(engine);
  const {
    loading,
    showEmpty,
    showRetry,
    awaitingInvitation,
    emptyTitle,
    status,
  } = useInboxStatus(initialSyncStatus, hasChats, checking);
  const loadingPadding = hasChats ? "tw-py-3" : "tw-py-12";

  return (
    <>
      {hasChats && (
        <E2eeConversationList
          conversations={conversations}
          activeGroup={activeGroup}
          selfProfileId={profileId}
          phone={phone}
          label={t(locale, "e2ee.list.label")}
        />
      )}
      <output
        className={
          loading
            ? `tw-flex tw-items-center tw-justify-center tw-gap-3 tw-px-6 tw-text-center tw-text-sm tw-text-iron-400 motion-reduce:[&>svg]:tw-animate-none ${loadingPadding}`
            : "tw-sr-only"
        }
      >
        {loading && <CircleLoader />}
        {status}
      </output>
      {showRetry && (
        <E2eeCenteredMessage title={status}>
          <Button variant="secondary" size="md" onClick={checkAgain}>
            {t(locale, "e2ee.action.retry")}
          </Button>
        </E2eeCenteredMessage>
      )}
      {showEmpty && (
        <E2eeCenteredMessage
          icon={<LockClosedIcon className="tw-size-6" />}
          title={emptyTitle}
          body={t(
            locale,
            awaitingInvitation
              ? "e2ee.list.awaitingInvitation.body"
              : "e2ee.list.empty.body"
          )}
        >
          {awaitingInvitation && (
            <div className="tw-flex tw-flex-wrap tw-justify-center tw-gap-2">
              <Link
                href={
                  phone
                    ? getEncryptedDevicesPhoneHref()
                    : getEncryptedDevicesRoute()
                }
                className={getButtonClasses({
                  variant: "secondary",
                  className: "tw-no-underline",
                })}
              >
                {t(locale, "e2ee.list.awaitingInvitation.action")}
              </Link>
              <Button variant="ghost" size="md" onClick={checkAgain}>
                {t(locale, "e2ee.list.checkAgain")}
              </Button>
            </div>
          )}
        </E2eeCenteredMessage>
      )}
    </>
  );
}

interface InboxProps {
  readonly activeGroup?: string | null;
  readonly compact?: boolean;
  readonly native?: boolean;
}

function InboxHeader({
  ready,
  compact,
  native,
}: {
  readonly ready: boolean;
  readonly compact: boolean;
  readonly native: boolean;
}) {
  const locale = useBrowserLocale();
  const phone = usePhoneMessagesLayout();
  const { openDirectMessage } = useCreateModalState();
  // On phones the app header already owns the title, menu, search and compose.
  const narrow = useMediaQuery(PHONE_WAVES_LAYOUT_QUERY);
  const sharedHeader = narrow || native;
  const Heading = compact ? "h2" : "h1";
  const settings = (
    <PreferencesGearLink
      tab="messages"
      label={t(locale, "profilePreferences.dm.linkLabel")}
      className={sharedHeader ? "" : "!tw-size-8"}
    />
  );
  return (
    <header
      className={`tw-flex tw-shrink-0 tw-items-center tw-gap-2 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-bg-black tw-px-4 ${sharedHeader ? "tw-min-h-11" : "tw-min-h-[74px] tw-py-3"}`}
    >
      <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col">
        {sharedHeader ? (
          <Heading className="tw-sr-only">
            {t(locale, "quickDm.listTitle")}
          </Heading>
        ) : (
          <div className="tw-flex tw-items-center tw-gap-1">
            <Heading className="tw-m-0 tw-truncate tw-text-xl tw-font-bold tw-leading-tight tw-text-iron-50">
              {t(locale, "quickDm.listTitle")}
            </Heading>
            {settings}
          </div>
        )}
        {ready && (
          <span className="tw-flex tw-min-w-0 tw-items-center tw-gap-1 tw-text-xs tw-font-medium tw-text-emerald-300">
            <LockClosedIcon
              aria-hidden="true"
              className="tw-size-3.5 tw-shrink-0"
            />
            <span className="tw-truncate">
              {t(locale, "e2ee.badge.encrypted")}
            </span>
          </span>
        )}
      </div>
      {sharedHeader && settings}
      {ready && <DevicesLink phone={phone} compact={compact} />}
      {!sharedHeader && (
        <Button
          onClick={openDirectMessage}
          aria-label={t(locale, "quickDm.createModalTitle")}
          title={t(locale, "quickDm.createModalTitle")}
          variant="action"
          size={null}
          className="tw-size-9 tw-shrink-0 tw-p-0"
        >
          <PlusIcon aria-hidden="true" className="tw-size-5" />
        </Button>
      )}
    </header>
  );
}

function useSelectedRow(activeGroup: string | null) {
  const list = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLAnchorElement | null>(null);
  const { conversations } = useE2ee();
  useLayoutEffect(() => {
    const container = list.current;
    if (!container) return;
    // A deep link may arrive before the first inbox sync. Only scroll on
    // selection or return so incoming messages never interrupt manual scrolling.
    const selected = activeGroup
      ? container.querySelector<HTMLAnchorElement>('a[aria-current="page"]')
      : previous.current;
    if (activeGroup && selected === previous.current) return;
    previous.current = activeGroup ? selected : null;
    if (!selected || !container.contains(selected)) return;
    if (!activeGroup) selected.focus({ preventScroll: true });
    if (!container.clientHeight) return;
    const frame = container.getBoundingClientRect();
    const row = selected.getBoundingClientRect();
    if (row.top < frame.top) container.scrollTop += row.top - frame.top;
    else if (row.bottom > frame.bottom)
      container.scrollTop += row.bottom - frame.bottom;
  }, [activeGroup, conversations]);
  return list;
}

/** One scroll container for the full inbox and the desktop conversation list. */
export function E2eeConversationListPage({
  activeGroup = null,
  compact = false,
  native = false,
}: InboxProps) {
  const phone = usePhoneMessagesLayout();
  const { mobileWavesViewStyle } = useLayout();
  useSyncEncryptedPush();
  const { status } = useE2ee();
  const locale = useBrowserLocale();
  const list = useSelectedRow(activeGroup);
  const inset = phone ? "tw-mx-4" : "tw-mx-2";
  return (
    <section
      aria-label={t(locale, "quickDm.listTitle")}
      style={native ? mobileWavesViewStyle : undefined}
      className="tw-flex tw-h-full tw-min-h-0 tw-w-full tw-flex-col tw-bg-black"
    >
      <InboxHeader
        ready={status === "ready"}
        compact={compact}
        native={native}
      />
      <div
        ref={list}
        data-messages-scroll=""
        data-mobile-bottom-nav-scroll-target={native || undefined}
        className={`tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-overflow-x-hidden tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 ${native ? "tw-pb-[calc(4rem+env(safe-area-inset-bottom,0px))]" : ""}`}
      >
        {(!compact || status === "ready") && (
          <E2eeRouteGate phoneSetup={phone}>
            {(e2ee) => (
              <div
                className={`tw-flex tw-w-full tw-flex-col tw-gap-3 tw-py-2 ${phone ? "" : "tw-px-1"}`}
              >
                {!compact && (
                  <>
                    <E2eeNewDeviceNotice
                      className={phone ? "tw-px-4" : "tw-px-2"}
                    />
                    <E2eeRenewalBanner className={inset} />
                    <BackupNudgeBanner className={inset} />
                  </>
                )}
                <EncryptedChats e2ee={e2ee} activeGroup={activeGroup} />
              </div>
            )}
          </E2eeRouteGate>
        )}
      </div>
    </section>
  );
}
