"use client";

import "@/i18n/namespaces/wave-stream-controls";
import {
  Cog6ToothIcon,
  DevicePhoneMobileIcon,
  LockClosedIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import Link from "next/link";
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { getPreferencesHref } from "@/helpers/preferences-navigation";
import {
  DesktopMessagesContext,
  MESSAGE_HEADER_ACTION,
} from "@/components/messages/DesktopMessagesContext";
import { MessagesHeaderContext } from "@/components/layout/MessagesHeaderContext";
import { InboxRowsSkeleton } from "@/components/messages/MessagesSkeleton";
import PreferencesGearLink from "@/components/preferences/PreferencesGearLink";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";
import Button from "@/components/utils/button/Button";
import { getButtonClasses } from "@/components/utils/button/buttonStyles";
import { type UseE2eeResult, useE2ee } from "@/hooks/e2ee/useE2ee";
import {
  getEncryptedDevicesPhoneHref,
  NEW_MESSAGE_ROUTE,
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
  const desktop = useContext(DesktopMessagesContext);
  const actionClass = phone
    ? E2EE_PHONE_HEADER_ACTION_CLASS
    : `${ACTION_LINK_CLASS} tw-border-white/10 tw-bg-white/[0.07] tw-text-iron-100 desktop-hover:hover:tw-bg-white/10`;
  return (
    <Link
      href={phone ? getEncryptedDevicesPhoneHref() : getEncryptedDevicesRoute()}
      title={t(locale, "e2ee.devices.open")}
      aria-label={t(locale, "e2ee.devices.open")}
      className={desktop ? MESSAGE_HEADER_ACTION : actionClass}
    >
      <DevicePhoneMobileIcon
        aria-hidden="true"
        className={phone || desktop ? "tw-size-5" : "tw-size-4"}
      />
      {!phone && !desktop && !compact && (
        <span className="tw-hidden sm:tw-inline">
          {t(locale, "e2ee.action.devices")}
        </span>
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

function LoadingRows() {
  const locale = useBrowserLocale();
  return (
    <>
      <output className="tw-sr-only">{t(locale, "e2ee.list.loading")}</output>
      <InboxRowsSkeleton />
    </>
  );
}

function EncryptedChats({
  e2ee,
  activeGroup,
  compact,
}: {
  readonly e2ee: UseE2eeResult;
  readonly activeGroup: string | null;
  readonly compact: boolean;
}) {
  const phone = usePhoneMessagesLayout();
  const locale = useBrowserLocale();
  const { conversations, profileId, initialSyncStatus, engine } = e2ee;
  const { checking, checkAgain } = useInboxRecheck(engine);

  // An invitation for another chat can still be outstanding on this device.
  if (conversations.length > 0) {
    return (
      <E2eeConversationList
        conversations={conversations}
        activeGroup={activeGroup}
        selfProfileId={profileId}
        phone={phone}
        label={t(locale, "e2ee.list.label")}
      />
    );
  }
  if (checking || initialSyncStatus === "pending") return <LoadingRows />;
  if (initialSyncStatus === "failed" || initialSyncStatus === "delayed") {
    const status = t(
      locale,
      initialSyncStatus === "delayed" ? "e2ee.list.delayed" : "e2ee.list.error"
    );
    return (
      <>
        <output className="tw-sr-only">{status}</output>
        <E2eeCenteredMessage title={status}>
          <Button variant="secondary" size="md" onClick={checkAgain}>
            {t(locale, "e2ee.action.retry")}
          </Button>
        </E2eeCenteredMessage>
      </>
    );
  }

  // "waiting" already confirms this device is missing from a chat and has
  // no queued invitation. Show setup while discovery keeps checking.
  const needsInvitation =
    initialSyncStatus === "waiting" ||
    initialSyncStatus === "awaiting-invitation";
  const title = t(
    locale,
    needsInvitation
      ? "e2ee.list.awaitingInvitation.title"
      : "e2ee.list.empty.title"
  );
  return (
    <>
      {needsInvitation && <output className="tw-sr-only">{title}</output>}
      <E2eeCenteredMessage
        icon={<LockClosedIcon className="tw-size-6" />}
        title={title}
        body={t(
          locale,
          needsInvitation
            ? "e2ee.list.awaitingInvitation.body"
            : "e2ee.list.empty.body"
        )}
      >
        {needsInvitation && (
          <>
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
          </>
        )}
        {!needsInvitation && !compact && (
          <Link
            href={NEW_MESSAGE_ROUTE}
            className={getButtonClasses({
              variant: "action",
              className: "tw-no-underline",
            })}
          >
            {t(locale, "quickDm.createModalTitle")}
          </Link>
        )}
      </E2eeCenteredMessage>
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
  const webMessagesHeader = useContext(MessagesHeaderContext);
  const sharedHeader = webMessagesHeader || native;
  const Heading = compact ? "h2" : "h1";
  const desktop = useContext(DesktopMessagesContext);
  const settingsLabel = t(locale, "profilePreferences.dm.linkLabel");
  const settings = desktop ? (
    <Link
      href={getPreferencesHref({ tab: "messages" })}
      aria-label={settingsLabel}
      title={settingsLabel}
      className={MESSAGE_HEADER_ACTION}
    >
      <Cog6ToothIcon aria-hidden="true" className="tw-size-5" />
    </Link>
  ) : (
    <PreferencesGearLink
      tab="messages"
      label={settingsLabel}
      className={sharedHeader ? "" : "!tw-size-8"}
    />
  );
  return (
    <header
      className={clsx(
        "tw-flex tw-shrink-0 tw-items-center tw-gap-2 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-bg-black tw-px-4",
        desktop && "tw-h-[74px]",
        sharedHeader && "tw-min-h-11",
        !desktop && !sharedHeader && "tw-min-h-[74px] tw-py-3"
      )}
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
            {!desktop && settings}
          </div>
        )}
        {ready && (
          <span className="tw-flex tw-min-w-0 tw-items-center tw-gap-1 tw-text-xs tw-font-medium tw-text-emerald-300">
            <LockClosedIcon
              aria-hidden="true"
              className="tw-size-3.5 tw-shrink-0"
            />
            <span
              className={
                desktop
                  ? "tw-line-clamp-2 tw-break-words tw-text-iron-400"
                  : "tw-truncate"
              }
            >
              {t(locale, "e2ee.badge.encrypted")}
            </span>
          </span>
        )}
      </div>
      {(sharedHeader || desktop) && settings}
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

function InboxNotices({ phone }: { readonly phone: boolean }) {
  const inset = phone ? "tw-mx-4" : "tw-mx-2";
  return (
    <>
      <E2eeNewDeviceNotice className={phone ? "tw-px-4" : "tw-px-2"} />
      <E2eeRenewalBanner className={inset} />
      <BackupNudgeBanner className={inset} />
    </>
  );
}

/** Give device setup and reminders room without moving the conversation rows. */
export function E2eeInboxOverview() {
  const locale = useBrowserLocale();
  return (
    <div className="tw-h-full tw-overflow-y-auto">
      <E2eeRouteGate loading={null}>
        {({ conversations }) => (
          <div className="tw-flex tw-min-h-full tw-flex-col tw-gap-3 tw-px-1 tw-py-2">
            <InboxNotices phone={false} />
            {conversations.length > 0 && (
              <div className="tw-m-auto tw-flex tw-max-w-[380px] tw-flex-col tw-gap-1.5 tw-text-balance tw-text-center">
                <h2 className="tw-m-0 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-200">
                  {t(locale, "waveStreamControls.selectConversationTitle")}
                </h2>
                <p className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400">
                  {t(
                    locale,
                    "waveStreamControls.chooseConversationInstruction"
                  )}
                </p>
              </div>
            )}
          </div>
        )}
      </E2eeRouteGate>
    </div>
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
  const starting = status === "idle" || status === "loading";
  const desktop = useContext(DesktopMessagesContext);
  const showSetup = !compact && !desktop;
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
        {starting && (
          <div className="tw-flex tw-h-full tw-flex-col tw-py-2 md:tw-px-1">
            <LoadingRows />
          </div>
        )}
        {!starting && compact && status !== "ready" && (
          // The active pane owns setup and recovery controls.
          <p className="tw-m-0 tw-px-4 tw-py-6 tw-text-center tw-text-sm tw-text-iron-400">
            {t(locale, "common.unavailable")}
          </p>
        )}
        {!starting && (showSetup || status === "ready") && (
          <E2eeRouteGate phoneSetup={phone}>
            {(e2ee) => (
              <div
                className={`tw-flex tw-min-h-full tw-w-full tw-flex-col tw-gap-3 tw-py-2 ${phone ? "" : "tw-px-1"}`}
              >
                {showSetup && <InboxNotices phone={phone} />}
                <EncryptedChats
                  e2ee={e2ee}
                  activeGroup={activeGroup}
                  compact={compact}
                />
              </div>
            )}
          </E2eeRouteGate>
        )}
      </div>
    </section>
  );
}
