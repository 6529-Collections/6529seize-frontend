"use client";

import { ShieldCheckIcon } from "@heroicons/react/24/outline";
import { useId, useState } from "react";
import Button from "@/components/utils/button/Button";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-backup-setup";
import "@/i18n/namespaces/e2ee-pq";
import { formatE2eeDate } from "../e2eeFormat";
import { nextNudgeSnoozeMs, useNudgeSnoozeState } from "../nudgeSnoozeStorage";
import { useE2eeNow } from "../useE2eeNow";
import { formatPqCutoff } from "./e2eePqFormat";
import { E2eePqUnavailable } from "./E2eePqUnavailable";
import { E2eePqEnrolDialog } from "./E2eePqEnrolDialog";
import { E2eePqKeyConflictWarning } from "./E2eePqKeyConflictWarning";
import { pqNudgeStorage } from "./pqNudgeStorage";
import { type E2eePqView, isPqWaiting, useE2eePq } from "./useE2eePq";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The latest a "remind me" may hide the reminder: the day before the
 * cutoff, or not at all once that day has come. Unlimited without a cutoff.
 */
function snoozeLimit(cutoffAt: number | null): number {
  return cutoffAt === null ? Number.POSITIVE_INFINITY : cutoffAt - DAY_MS;
}

/**
 * The encrypted inbox's reminder to turn on post-quantum protection
 * (D258(b)) while this profile hasn't. "Remind me" hides it for 7 days,
 * then 30, never past the day before the cutoff once the server names one,
 * and Turn on opens the enrolment here.
 */
export function E2eePqNudgeBanner({
  className = "",
}: {
  readonly className?: string | undefined;
}) {
  const { profileId } = useE2ee();
  const view = useE2eePq();
  if (profileId && view?.pq.enrolmentUnavailable && !view.pq.enrolled) {
    return <E2eePqUnavailable />;
  }
  if (
    !profileId ||
    !view ||
    (!view.pq.enrolled && view.pq.enrolmentEnabled !== true)
  ) {
    return null;
  }
  if (
    view.pq.thisDevice.keyConflict &&
    !isPqWaiting(view) &&
    !view.pq.ownKeyChange
  ) {
    return (
      <div className={className}>
        <E2eePqKeyConflictWarning />
      </div>
    );
  }
  return (
    <PqNudgeContent className={className} profileId={profileId} view={view} />
  );
}

function PqNudgeContent({
  className,
  profileId,
  view,
}: {
  readonly className: string;
  readonly profileId: string;
  readonly view: E2eePqView;
}) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const titleId = useId();
  const now = useE2eeNow();
  const nudge = useNudgeSnoozeState(pqNudgeStorage, profileId);
  const [enrolling, setEnrolling] = useState(false);
  const dialog = enrolling ? (
    <E2eePqEnrolDialog
      engine={view.engine}
      onClose={() => setEnrolling(false)}
    />
  ) : null;
  if (view.pq.enrolled) {
    // An enrolment that just finished keeps its dialog to its done step.
    return dialog;
  }
  const limit = snoozeLimit(view.pq.cutoffAt);
  if (Math.min(nudge.snoozedUntil, limit) > now) {
    return dialog;
  }
  const fullSnooze = now + nextNudgeSnoozeMs(nudge);
  const snoozeUntil = Math.min(fullSnooze, limit);
  // A day at least: closer to the cutoff the reminder stays.
  const canSnooze = snoozeUntil >= now + DAY_MS;
  let snoozeLabel = t(locale, "e2ee.backupNudge.snoozeMonth");
  if (snoozeUntil < fullSnooze) {
    snoozeLabel = t(locale, "e2ee.pq.nudge.snoozeUntil", {
      date: formatE2eeDate(locale, snoozeUntil, zone),
    });
  } else if (nudge.snoozes === 0) {
    snoozeLabel = t(locale, "e2ee.backupNudge.snoozeWeek");
  }
  const cutoff = formatPqCutoff(locale, view.pq, now, zone);
  return (
    <>
      <section
        aria-labelledby={titleId}
        className={`tw-flex tw-flex-col tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-amber-500/30 tw-bg-amber-500/5 tw-p-3 sm:tw-flex-row sm:tw-items-center ${className}`}
      >
        <ShieldCheckIcon
          aria-hidden="true"
          className="tw-hidden tw-size-5 tw-shrink-0 tw-text-amber-300 sm:tw-block"
        />
        <div className="tw-min-w-0 tw-flex-1">
          <p
            id={titleId}
            className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50"
          >
            {t(locale, "e2ee.pq.nudge.title")}
          </p>
          <p className="tw-m-0 tw-mt-0.5 tw-text-xs tw-leading-5 tw-text-iron-300">
            {t(locale, "e2ee.pq.nudge.body")}
          </p>
          {cutoff ? (
            <p className="tw-m-0 tw-mt-1 tw-text-xs tw-font-semibold tw-leading-5 tw-text-amber-200">
              {cutoff}
            </p>
          ) : null}
        </div>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          <Button variant="action" size="sm" onClick={() => setEnrolling(true)}>
            {t(locale, "e2ee.pq.action.turnOn")}
          </Button>
          {canSnooze ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                pqNudgeStorage.snooze(profileId, Date.now(), limit)
              }
            >
              {snoozeLabel}
            </Button>
          ) : null}
        </div>
      </section>
      {dialog}
    </>
  );
}
