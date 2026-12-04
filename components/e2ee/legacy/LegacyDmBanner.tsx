"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth/Auth";
import Button from "@/components/utils/button/Button";
import { getButtonClasses } from "@/components/utils/button/buttonStyles";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getEncryptedConversationRoute } from "@/helpers/navigation.helpers";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useStartEncryptedChatFromDm } from "../plaintext/PlaintextDmEncryptionNotice";
import { E2eeBanner } from "../ui/E2eeBanner";
import { LegacyDmExportDialog } from "./LegacyDmExportDialog";
import { LegacyDmImportDialog } from "./LegacyDmImportDialog";
import { formatLegacyDmPurgeDate } from "./legacyDmRetention";
import { useEncryptedEquivalent } from "./useEncryptedEquivalent";
import { useLegacyDmClosed } from "./useLegacyDmClosed";

const ACTION_CLASS =
  "tw-max-w-full tw-min-h-8 tw-break-words tw-px-2.5 tw-py-1 tw-text-center tw-text-xs !tw-whitespace-normal";

/**
 * Unencrypted DM threads (D146): a permanent notice that the history leaves
 * 6529's servers on the deletion date, with export, start or open the
 * encrypted chat, and move the history into it. The composer is replaced by
 * the notice once an encrypted chat with the same people exists on this
 * device, and for everyone from the deletion date. Without the banner (the
 * quick-DM popup), a closed chat still says so, in a compact notice.
 */
export function LegacyDmComposerGate({
  wave,
  enabled,
  showBanner = true,
  children,
}: {
  readonly wave: ApiWave;
  readonly enabled: boolean;
  readonly showBanner?: boolean;
  readonly children: ReactNode;
}) {
  const active = enabled && isE2eeEnabled();
  const closed = useLegacyDmClosed(enabled);
  const equivalent = useEncryptedEquivalent(wave, active);
  if (!active) {
    return <>{children}</>;
  }
  const readOnly = closed || equivalent !== null;
  let notice: ReactNode = null;
  if (showBanner) {
    notice = (
      <LegacyDmBanner
        wave={wave}
        closed={closed}
        encryptedG={equivalent?.g ?? null}
      />
    );
  } else if (closed) {
    notice = <LegacyDmClosedNotice compact />;
  }
  return (
    <>
      {notice}
      {readOnly ? null : children}
    </>
  );
}

/** What a closed chat shows in place of its composer. */
function LegacyDmClosedNotice({
  compact = false,
}: {
  readonly compact?: boolean;
}) {
  const locale = useBrowserLocale();
  return (
    <E2eeBanner
      tone="warning"
      live={false}
      className={
        compact
          ? "tw-mx-2 tw-mb-2 !tw-px-2.5 !tw-py-2 !tw-text-xs"
          : "tw-mx-2 tw-mb-2"
      }
    >
      {t(locale, "e2ee.legacy.banner.closed", {
        date: formatLegacyDmPurgeDate(locale),
      })}
    </E2eeBanner>
  );
}

function LegacyDmBanner({
  wave,
  closed,
  encryptedG,
}: {
  readonly wave: ApiWave;
  readonly closed: boolean;
  readonly encryptedG: string | null;
}) {
  const locale = useBrowserLocale();
  const { activeProfileProxy } = useAuth();
  const { engine, status } = useE2ee();
  const start = useStartEncryptedChatFromDm(wave);
  const [dialog, setDialog] = useState<"export" | "import" | null>(null);
  const date = formatLegacyDmPurgeDate(locale);
  const isProxy = activeProfileProxy !== null;

  if (closed) {
    return <LegacyDmClosedNotice />;
  }

  const canMove = encryptedG !== null && engine !== null && status === "ready";
  let encryptedAction: ReactNode = null;
  if (encryptedG) {
    encryptedAction = (
      <Link
        href={getEncryptedConversationRoute(encryptedG)}
        className={getButtonClasses({
          variant: "secondary",
          size: null,
          className: `${ACTION_CLASS} tw-no-underline`,
        })}
      >
        {t(locale, "e2ee.legacy.action.openEncrypted")}
      </Link>
    );
  } else if (start.available) {
    encryptedAction = (
      <Button
        variant="secondary"
        size={null}
        className={ACTION_CLASS}
        loading={start.pending}
        onClick={() => void start.start()}
      >
        {t(locale, "e2ee.plaintext.startShort")}
      </Button>
    );
  }

  return (
    <section
      aria-label={t(locale, "e2ee.legacy.region")}
      className="tw-mx-2 tw-mb-2 tw-@container/legacy-dm"
    >
      <E2eeBanner
        tone="warning"
        live={false}
        compactActions
        action={
          isProxy ? null : (
            <>
              <Button
                variant="secondary"
                size={null}
                className={ACTION_CLASS}
                onClick={() => setDialog("export")}
              >
                {t(locale, "e2ee.legacy.action.export")}
              </Button>
              {canMove ? (
                <Button
                  variant="secondary"
                  size={null}
                  className={ACTION_CLASS}
                  onClick={() => setDialog("import")}
                >
                  {t(locale, "e2ee.legacy.action.move")}
                </Button>
              ) : null}
              {encryptedAction}
            </>
          )
        }
      >
        <strong className="tw-font-semibold">
          {t(locale, "e2ee.legacy.banner.label")}
        </strong>{" "}
        {t(locale, "e2ee.legacy.banner.deletion", { date })}
        {encryptedG ? (
          <span className="tw-mt-1 tw-block">
            {t(locale, "e2ee.legacy.readOnly")}
          </span>
        ) : null}
      </E2eeBanner>
      {dialog === "export" ? (
        <LegacyDmExportDialog
          open
          onClose={() => setDialog(null)}
          wave={wave}
        />
      ) : null}
      {dialog === "import" && encryptedG && engine ? (
        <LegacyDmImportDialog
          open
          onClose={() => setDialog(null)}
          wave={wave}
          g={encryptedG}
          engine={engine}
        />
      ) : null}
    </section>
  );
}
