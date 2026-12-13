"use client";

import dynamic from "next/dynamic";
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

/**
 * The notice once changes are on the 6529 Network: with its link to
 * /network/identity, or without it while that is decided, or on your own
 * page where your changes are made on its tabs ("here"). `thisWallet`:
 * that page shows the identity the chain has your wallet in, not this
 * page's, and the link says so.
 */
function MovedChainCallout({
  className,
  linked,
  here = false,
  thisWallet = false,
}: {
  readonly className: string;
  readonly linked: boolean;
  readonly here?: boolean;
  readonly thisWallet?: boolean;
}) {
  const locale = useBrowserLocale();
  return (
    <IdentityMoveCallout
      label={t(locale, "identityMove.noticeLabel")}
      text={t(
        locale,
        here ? "identityMove.movedChainHere" : "identityMove.movedChain"
      )}
      link={
        linked && !here
          ? {
              href: MOVED_CHAIN_HREF,
              label: t(
                locale,
                thisWallet
                  ? "identityMove.movedChainWalletLink"
                  : "identityMove.movedChainLink"
              ),
            }
          : undefined
      }
      testId="identity-move-notice"
      className={className}
    />
  );
}

/**
 * Says when profiles, handles, ratings, consolidations and delegations move
 * to the 6529 Network and what that means for editing them on this site.
 * Renders nothing unless NEXT_PUBLIC_IDENTITY_FREEZE_AT is set. On an
 * identity page (`profile`), its link to /network/identity never leads
 * back to the same page.
 */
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

  if (chainActive) {
    if (profile === undefined) {
      return <MovedChainCallout className={className} linked />;
    }
    // Whose page this is for the reader is known only in the browser: the
    // link waits for it.
    if (!hydrated) {
      return <MovedChainCallout className={className} linked={false} />;
    }
    if (isOwnIdentity(connectedProfile, profile)) {
      // While that is decided it says "here", as it does once your identity
      // is on the chain: the usual answer, so the text rarely changes.
      return (
        <>
          <OwnPageMoveDecision onDecided={setOwnChanges} />
          <MovedChainCallout
            className={className}
            linked={ownChanges === "there" || ownChanges === "thisWallet"}
            here={ownChanges === "here" || ownChanges === "deciding"}
            thisWallet={ownChanges === "thisWallet"}
          />
        </>
      );
    }
    return <MovedChainCallout className={className} linked />;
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
