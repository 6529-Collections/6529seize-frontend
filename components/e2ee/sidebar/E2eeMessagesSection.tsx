"use client";

import { ChevronRightIcon, LockClosedIcon } from "@heroicons/react/24/outline";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import {
  getEncryptedConversationIdFromPathname,
  getEncryptedMessagesRoute,
  getMessagesBaseRoute,
} from "@/helpers/navigation.helpers";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import { useLegacyDmClosed } from "../legacy/useLegacyDmClosed";
import { usePhoneMessagesLayout } from "@/hooks/usePhoneMessagesLayout";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { E2eeConversation } from "@/lib/e2ee/types";

// Encrypted chats are available only in the browser. Keep their loading
// boundary inside the sidebar so the inbox can render independently.
const E2eeConversationList = dynamic(
  () =>
    import("../list/E2eeConversationList").then(
      (module) => module.E2eeConversationList
    ),
  { ssr: false }
);

/**
 * Chats the sidebar previews: in the collapsed rail, on a phone, and while
 * the unencrypted DM list still follows.
 */
const SIDEBAR_LIMIT = 8;
const HEADING_CLASS =
  "tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400";

interface SectionData {
  readonly conversations: readonly E2eeConversation[];
  readonly profileId: string | null;
  readonly activeGroup: string | null;
  readonly onEncryptedList: boolean;
  /** On Messages itself: chats opened here return here. */
  readonly onMessages: boolean;
  readonly hasList: boolean;
  readonly needsSetup: boolean;
}

function CollapsedSection({ data }: { readonly data: SectionData }) {
  const locale = useBrowserLocale();
  return (
    <nav
      aria-label={t(locale, "e2ee.section.encrypted")}
      className="tw-mb-3 tw-flex tw-flex-col tw-items-center tw-gap-1 tw-px-2"
    >
      <Link
        href={getEncryptedMessagesRoute()}
        aria-label={t(locale, "e2ee.list.entry")}
        title={t(locale, "e2ee.list.entry")}
        aria-current={data.onEncryptedList ? "page" : undefined}
        className="tw-flex tw-size-9 tw-items-center tw-justify-center tw-rounded-lg tw-bg-emerald-500/10 tw-text-emerald-300 tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      >
        <LockClosedIcon aria-hidden="true" className="tw-size-4" />
      </Link>
      {data.hasList ? (
        <E2eeConversationList
          conversations={data.conversations}
          selfProfileId={data.profileId}
          activeGroup={data.activeGroup}
          collapsed
          limit={SIDEBAR_LIMIT}
          label={t(locale, "e2ee.list.label")}
          fromMessages={data.onMessages}
        />
      ) : null}
    </nav>
  );
}

function EntryLink({
  data,
  phone,
}: {
  readonly data: SectionData;
  readonly phone: boolean;
}) {
  const locale = useBrowserLocale();
  const stateClass = data.onEncryptedList
    ? "tw-bg-iron-900 tw-text-iron-50"
    : "tw-text-iron-300 desktop-hover:hover:tw-bg-iron-900/60";
  const entryHint =
    phone && data.onMessages && data.needsSetup
      ? "e2ee.deviceStatus.enableEncryption"
      : "e2ee.list.entryHint";
  return (
    <Link
      href={getEncryptedMessagesRoute()}
      aria-current={data.onEncryptedList ? "page" : undefined}
      className={`tw-flex tw-items-center tw-gap-3 ${phone ? "tw-min-h-[68px] tw-px-4 tw-py-2.5 tw-text-[15px]" : "tw-rounded-lg tw-px-3 tw-py-2 tw-text-sm"} tw-no-underline tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 ${stateClass}`}
    >
      <span className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col">
        <span className="tw-font-semibold">
          {t(locale, data.hasList ? "e2ee.list.viewAll" : "e2ee.list.entry")}
        </span>
        {data.hasList ? null : (
          <span className="tw-text-xs tw-text-iron-500">
            {t(locale, entryHint)}
          </span>
        )}
      </span>
      <ChevronRightIcon
        aria-hidden="true"
        className="tw-size-4 tw-flex-shrink-0"
      />
    </Link>
  );
}

function ExpandedSection({
  data,
  variant,
  phone,
}: {
  readonly data: SectionData;
  readonly variant: "web" | "app";
  readonly phone: boolean;
}) {
  const locale = useBrowserLocale();
  const headingId = useId();
  // No plaintext list follows once unencrypted DMs are closed.
  const legacyDmsClosed = useLegacyDmClosed();
  // Then the side pane is the whole messages list: every chat, and no link
  // to "all" of them. A phone keeps the preview and the link into the
  // encrypted inbox, whose header holds its actions.
  const showAll = legacyDmsClosed && !phone;
  const padding = variant === "app" && !phone ? "tw-px-2" : "tw-px-4";
  const inset = variant === "web" && !phone ? "tw-px-1" : "";
  return (
    <>
      <section aria-labelledby={headingId} className="tw-mb-3">
        <div
          className={`tw-mb-1 tw-flex tw-items-center tw-justify-between tw-gap-2 ${padding}`}
        >
          <h2
            id={headingId}
            className={`tw-flex tw-items-center tw-gap-1.5 ${HEADING_CLASS}`}
          >
            <LockClosedIcon
              aria-hidden="true"
              className="tw-size-3.5 tw-text-emerald-300"
            />
            {t(locale, "e2ee.section.encrypted")}
          </h2>
        </div>
        {data.hasList ? (
          <div className={inset}>
            <E2eeConversationList
              conversations={data.conversations}
              selfProfileId={data.profileId}
              activeGroup={data.activeGroup}
              limit={showAll ? undefined : SIDEBAR_LIMIT}
              phone={phone}
              label={t(locale, "e2ee.list.label")}
              fromMessages={data.onMessages}
            />
          </div>
        ) : null}
        {showAll && data.hasList ? null : (
          <div className={inset}>
            <EntryLink data={data} phone={phone} />
          </div>
        )}
      </section>
      {/* Labels the existing plaintext DM list that follows this section. */}
      {legacyDmsClosed ? null : (
        <h2 className={`tw-mb-1 ${HEADING_CLASS} ${padding}`}>
          {t(locale, "e2ee.section.plaintext")}
        </h2>
      )}
    </>
  );
}

function ProxyNotice({
  variant,
  phone,
}: {
  readonly variant: "web" | "app";
  readonly phone: boolean;
}) {
  const locale = useBrowserLocale();
  const headingId = useId();
  const padding = variant === "app" && !phone ? "tw-px-2" : "tw-px-4";
  return (
    <section aria-labelledby={headingId} className={`tw-mb-3 ${padding}`}>
      <h2
        id={headingId}
        className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-200"
      >
        {t(locale, "e2ee.gate.proxy.title")}
      </h2>
      <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-text-iron-400">
        {t(locale, "e2ee.gate.proxy.body")}
      </p>
    </section>
  );
}

interface E2eeMessagesSectionProps {
  readonly collapsed?: boolean | undefined;
  /** Spacing for the web side pane or the app's messages screen. */
  readonly variant?: "web" | "app" | undefined;
}

/**
 * "Encrypted" section above the plaintext DM list (D109). Lists encrypted
 * chats once this browser has an enrolled device; before that it is a single
 * entry into `/messages/encrypted`. Renders nothing when the build has
 * encrypted messages off, without a profile, or for proxy sessions. Once
 * unencrypted DMs are closed nothing else is listed, so a proxy gets a short
 * notice instead of an empty screen.
 */
export function E2eeMessagesSection({
  collapsed = false,
  variant = "web",
}: E2eeMessagesSectionProps) {
  const pathname = usePathname();
  const phone = usePhoneMessagesLayout();
  const { status, conversations, profileId } = useE2ee();
  const legacyDmsClosed = useLegacyDmClosed();

  if (status === "proxy" && legacyDmsClosed && !collapsed) {
    return <ProxyNotice variant={variant} phone={phone} />;
  }
  if (status === "disabled" || status === "proxy" || status === "unavailable") {
    return null;
  }

  const data: SectionData = {
    conversations,
    profileId,
    activeGroup: getEncryptedConversationIdFromPathname(pathname),
    onEncryptedList: pathname === getEncryptedMessagesRoute(),
    onMessages: pathname === getMessagesBaseRoute(false),
    hasList: status === "ready" && conversations.length > 0,
    needsSetup:
      status === "idle" ||
      status === "needs-enrollment" ||
      status === "enrolling" ||
      status === "device-limit",
  };

  return collapsed ? (
    <CollapsedSection data={data} />
  ) : (
    <ExpandedSection
      data={data}
      variant={variant}
      phone={phone && (variant === "app" || data.onMessages)}
    />
  );
}
