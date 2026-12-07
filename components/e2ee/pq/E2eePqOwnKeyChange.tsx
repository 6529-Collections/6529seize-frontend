"use client";

import { useState } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import type { E2eeEngine, E2eePqKeyChange } from "@/lib/e2ee/types";
import { getPqErrorKey } from "./e2eePqErrors";

/** What changed about this profile's own key, as another device did it. */
export const ownKeyChangeKey = (change: E2eePqKeyChange): MessageKey =>
  change.reason === "late"
    ? "e2ee.pq.banner.lateSelf"
    : "e2ee.pq.banner.replacedSelf";

/**
 * This profile's own post-quantum key changed on another device (a late
 * enrolment or a new one) and waits for this device's accept (D258(b)
 * contract 5 point 1, v1.3 11.7): what changed, when to accept, and Accept
 * for exactly the key shown. Until then this device trusts none of the
 * profile's devices, so its approval code would not help yet.
 */
export function E2eePqOwnKeyChange({
  engine,
  change,
}: {
  readonly engine: E2eeEngine;
  readonly change: E2eePqKeyChange;
}) {
  const locale = useBrowserLocale();
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);

  const accept = async () => {
    if (pending) {
      return;
    }
    setPending(true);
    setErrorKey(null);
    try {
      await engine.acceptPqKey(change.profileId, change.enrolmentId);
    } catch (error) {
      setErrorKey(getPqErrorKey(error));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="tw-flex tw-w-full tw-flex-col tw-gap-2 tw-text-left">
      <p className="tw-m-0 tw-text-sm tw-text-iron-200">
        {t(locale, ownKeyChangeKey(change))}
      </p>
      <p className="tw-m-0 tw-text-xs tw-text-iron-400">
        {t(locale, "e2ee.pq.banner.acceptHelpSelf")}
      </p>
      {errorKey ? (
        <p role="alert" className="tw-m-0 tw-text-xs tw-text-rose-200">
          {t(locale, errorKey)}
        </p>
      ) : null}
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <Button
          variant="action"
          size="sm"
          loading={pending}
          onClick={() => void accept()}
        >
          {t(locale, "e2ee.pq.banner.accept")}
        </Button>
      </div>
    </div>
  );
}
