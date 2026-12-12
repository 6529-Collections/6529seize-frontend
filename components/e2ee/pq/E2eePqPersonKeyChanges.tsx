"use client";

import { useRef, useState } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";
import type { E2eeEngine, E2eePqKeyChange } from "@/lib/e2ee/types";
import { E2eeBanner } from "../ui/E2eeBanner";
import { useE2eePqState } from "./useE2eePq";

/** What another person's key change waiting for an accept says. */
export const OTHER_KEY_CHANGE: Record<E2eePqKeyChange["reason"], MessageKey> = {
  late: "e2ee.pq.banner.late",
  replaced: "e2ee.pq.banner.replaced",
  wallet: "e2ee.pq.banner.newWallet",
};

type Decision = "accept" | "ignore";

interface Pending {
  readonly profileId: string;
  readonly decision: Decision;
}

/**
 * The key changes of `profileIds` that wait for this user's accept
 * (`needsAccept`), this profile's own left out (`E2eePqOwnKeyChange` shows
 * it), in `profileIds` order.
 */
export function pendingKeyChanges(
  needsAccept: readonly E2eePqKeyChange[],
  profileIds: readonly string[],
  selfProfileId: string | null
): E2eePqKeyChange[] {
  return profileIds.flatMap((profileId) => {
    const change =
      profileId === selfProfileId
        ? undefined
        : needsAccept.find((item) => item.profileId === profileId);
    return change ? [change] : [];
  });
}

/**
 * Other people's post-quantum key changes waiting for this user's accept
 * (D258(b), contract v1.6 section 14), one banner per person with Accept
 * and Ignore of exactly the key it names. It does not need a device of
 * theirs waiting here: a person whose devices are all in every shared chat
 * already, or whom a new chat or new members left out, gets the same
 * choice as the banner of a new device of theirs. Shown in the chats with
 * them, in the member list, and where a new chat or new members could not
 * add them.
 */
export function E2eePqPersonKeyChanges({
  engine,
  profileIds,
  selfProfileId,
  nameOf,
  className = "",
}: {
  readonly engine: E2eeEngine;
  readonly profileIds: readonly string[];
  readonly selfProfileId: string | null;
  readonly nameOf: (profileId: string) => string;
  readonly className?: string;
}) {
  const locale = useBrowserLocale();
  const pq = useE2eePqState(engine);
  // One decision at a time; the ref also blocks a second click that lands
  // before React re-renders the disabled buttons.
  const inFlight = useRef(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const changes = pendingKeyChanges(
    pq?.needsAccept ?? [],
    profileIds,
    selfProfileId
  );
  if (changes.length === 0) {
    return null;
  }

  const decide = async (change: E2eePqKeyChange, decision: Decision) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending({ profileId: change.profileId, decision });
    setFailed(null);
    try {
      // Exactly the key the banner shows (v1.3 11.7).
      await (decision === "accept"
        ? engine.acceptPqKey(change.profileId, change.enrolmentId)
        : engine.ignorePqKey(change.profileId, change.enrolmentId));
    } catch {
      setFailed(change.profileId);
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  };

  const button = (change: E2eePqKeyChange, decision: Decision) => {
    const name = nameOf(change.profileId);
    return (
      <Button
        variant="secondary"
        size="xs"
        loading={
          pending?.profileId === change.profileId &&
          pending.decision === decision
        }
        disabled={pending !== null}
        onClick={() => void decide(change, decision)}
        aria-label={t(
          locale,
          decision === "accept"
            ? "e2ee.pq.banner.acceptAria"
            : "e2ee.pq.banner.ignoreAria",
          { name }
        )}
      >
        {t(
          locale,
          decision === "accept"
            ? "e2ee.pq.banner.accept"
            : "e2ee.banner.ignoreDevice"
        )}
      </Button>
    );
  };

  return (
    <div className={`tw-flex tw-flex-col tw-gap-2 ${className}`}>
      {changes.map((change) => (
        <E2eeBanner
          key={change.profileId}
          tone="warning"
          action={
            <>
              {button(change, "accept")}
              {button(change, "ignore")}
            </>
          }
        >
          <span>
            {t(locale, OTHER_KEY_CHANGE[change.reason], {
              name: nameOf(change.profileId),
            })}
          </span>
          <span className="tw-mt-1 tw-block tw-text-xs tw-opacity-80">
            {t(locale, "e2ee.pq.banner.acceptHelp", {
              name: nameOf(change.profileId),
            })}
          </span>
          {failed === change.profileId ? (
            <span role="alert" className="tw-mt-1 tw-block tw-text-rose-200">
              {t(locale, "e2ee.pq.banner.keyActionFailed")}
            </span>
          ) : null}
        </E2eeBanner>
      ))}
    </div>
  );
}
