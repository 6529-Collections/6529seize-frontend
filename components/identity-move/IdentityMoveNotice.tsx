"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import {
  useChainIdentityActive,
  useIdentityMovePhase,
} from "@/hooks/useIdentityMovePhase";
import { formatUtcDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  getIdentityFreezeAtMs,
  getIdentitySwitchOnMs,
  type IdentityMovePhase,
} from "@/lib/identity-move/schedule";
import IdentityMoveCallout from "./IdentityMoveCallout";
import type { OwnChangesWhere } from "./OwnPageMoveDecision";
import {
  formatIdentityMoveDay,
  formatIdentityMoveTime,
} from "./identityMoveFormat";

const HOUR_MS = 60 * 60 * 1000;
const MOVED_CHAIN_HREF = "/network/identity";

// Loaded after hydration on your own identity page alone: someone else's
// page downloads and reads none of it.
const OwnPageMoveDecision = dynamic(() => import("./OwnPageMoveDecision"), {
  ssr: false,
});

const getNoticeText = (
  locale: SupportedLocale,
  phase: IdentityMovePhase,
  freezeAtMs: number
): string | null => {
  const switchOnMs = getIdentitySwitchOnMs(freezeAtMs);
  switch (phase) {
    case "notice":
      return t(locale, "identityMove.notice", {
        freezeDay: formatIdentityMoveDay(locale, freezeAtMs),
        freezeTime: formatIdentityMoveTime(locale, freezeAtMs),
        freezeHours: String(Math.round((switchOnMs - freezeAtMs) / HOUR_MS)),
        switchOnWeekday: formatUtcDate(locale, switchOnMs, {
          weekday: "long",
        }),
      });
    case "frozen":
      return t(locale, "identityMove.frozen", {
        switchOnDay: formatIdentityMoveDay(locale, switchOnMs),
        switchOnTime: formatIdentityMoveTime(locale, switchOnMs),
      });
    case "moved":
      return t(locale, "identityMove.moved", {
        switchOnDay: formatIdentityMoveDay(locale, switchOnMs),
      });
    case "none":
      return null;
  }
};

/** Profile pages keep only a useful owner action. They never show a migration announcement. */
export default function IdentityMoveNotice({
  className = "",
  profile,
}: {
  readonly className?: string;
  /** The identity whose page shows the notice. */
  readonly profile?: ApiIdentity | undefined;
}) {
  const locale = useBrowserLocale();
  const phase = useIdentityMovePhase();
  const chainActive = useChainIdentityActive();
  const hydrated = useHasHydrated();
  const { connectedProfile } = useAuth();
  // On your own page: where your changes are made, by /network/identity's
  // own decision to stay or to open your identity page again.
  const [ownChanges, setOwnChanges] = useState<OwnChangesWhere>("deciding");
  const freezeAtMs = getIdentityFreezeAtMs();
  const text =
    freezeAtMs === null ? null : getNoticeText(locale, phase, freezeAtMs);

  if (text === null) {
    return null;
  }

  if (profile) {
    if (
      !chainActive ||
      !hydrated ||
      !isOwnIdentity(connectedProfile, profile)
    ) {
      return null;
    }
    return (
      <>
        <OwnPageMoveDecision onDecided={setOwnChanges} />
        {ownChanges === "there" || ownChanges === "thisWallet" ? (
          <Link
            className={`tw-inline-flex tw-min-h-11 tw-items-center tw-text-sm tw-font-medium tw-text-primary-300 tw-underline ${className}`}
            href={MOVED_CHAIN_HREF}
            data-identity-setup=""
          >
            {t(
              locale,
              ownChanges === "thisWallet"
                ? "identityMove.movedChainWalletLink"
                : "identityMove.movedChainLink"
            )}
          </Link>
        ) : null}
      </>
    );
  }

  if (chainActive) {
    return (
      <IdentityMoveCallout
        label={t(locale, "identityMove.noticeLabel")}
        text={t(locale, "identityMove.movedChain")}
        link={{
          href: MOVED_CHAIN_HREF,
          label: t(locale, "identityMove.movedChainLink"),
        }}
        testId="identity-move-notice"
        className={className}
      />
    );
  }

  return (
    <IdentityMoveCallout
      label={t(locale, "identityMove.noticeLabel")}
      text={text}
      testId="identity-move-notice"
      className={className}
    />
  );
}
