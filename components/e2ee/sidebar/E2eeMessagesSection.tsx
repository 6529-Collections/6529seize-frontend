"use client";

import { LockClosedIcon } from "@heroicons/react/24/outline";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import {
  getEncryptedConversationIdFromPathname,
  getEncryptedMessagesRoute,
} from "@/helpers/navigation.helpers";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import { useLegacyDmClosed } from "../legacy/useLegacyDmClosed";
import { usePhoneMessagesLayout } from "@/hooks/usePhoneMessagesLayout";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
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

const HEADING_CLASS =
  "tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400";

interface SectionData {
  readonly conversations: readonly E2eeConversation[];
  readonly profileId: string | null;
  readonly activeGroup: string | null;
  readonly onMessages: boolean;
  readonly hasList: boolean;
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
        aria-label={t(locale, "quickDm.listTitle")}
        title={t(locale, "quickDm.listTitle")}
        aria-current={data.onMessages ? "page" : undefined}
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
          label={t(locale, "e2ee.list.label")}
        />
      ) : null}
    </nav>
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
  // No plaintext list follows once unencrypted DMs are closed.
  const legacyDmsClosed = useLegacyDmClosed();
  const padding = variant === "app" && !phone ? "tw-px-2" : "tw-px-4";
  const inset = variant === "web" && !phone ? "tw-px-1" : "";
  return (
    <>
      <div className="tw-mb-3">
        {data.hasList ? (
          <div className={inset}>
            <E2eeConversationList
              conversations={data.conversations}
              selfProfileId={data.profileId}
              activeGroup={data.activeGroup}
              phone={phone}
              label={t(locale, "e2ee.list.label")}
            />
          </div>
        ) : (
          <Link
            className="tw-block tw-px-4 tw-py-3 tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
            href={getEncryptedMessagesRoute()}
          >
            {t(locale, "quickDm.listTitle")}
          </Link>
        )}
      </div>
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

/** The legacy wave sidebar can still be opened from a saved DM or chain link. */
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
    onMessages: pathname === getEncryptedMessagesRoute(),
    hasList: status === "ready" && conversations.length > 0,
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
