"use client";

import { useId, useState } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { formatInteger } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import { useE2eeNow } from "../useE2eeNow";
import { E2eePqEnrolDialog } from "./E2eePqEnrolDialog";
import { E2eePqThisDeviceApproval } from "./E2eePqThisDeviceApproval";
import { formatPqCutoff } from "./e2eePqFormat";
import { isPqWaiting, useE2eePq } from "./useE2eePq";

type PqPill = "on" | "off" | "waiting";

const PILLS: Record<
  PqPill,
  { readonly key: MessageKey; readonly className: string }
> = {
  on: {
    key: "e2ee.pq.pill.on",
    className: "tw-bg-emerald-500/10 tw-text-emerald-300",
  },
  off: {
    key: "e2ee.pq.pill.off",
    className: "tw-bg-amber-500/10 tw-text-amber-200",
  },
  waiting: {
    key: "e2ee.pq.pill.waiting",
    className: "tw-bg-amber-500/10 tw-text-amber-200",
  },
};

/**
 * Post-quantum protection on Devices & security (D258(b)), after encrypted
 * backup, whose recovery code it uses: off with Turn on (and the cutoff
 * when there is one), on with any re-authorization still running, or this
 * device's code while it waits for approval.
 */
export function E2eePqCard() {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const now = useE2eeNow();
  const titleId = useId();
  const view = useE2eePq();
  const [enrolling, setEnrolling] = useState(false);
  if (!view) {
    return null;
  }
  const { engine, pq } = view;
  const waiting = isPqWaiting(view);
  let pill: PqPill = "off";
  if (waiting) {
    pill = "waiting";
  } else if (pq.enrolled) {
    pill = "on";
  }
  const cutoff = pq.enrolled ? null : formatPqCutoff(locale, pq, now, zone);
  const reauthorizing = pq.reauthorization
    ? t(locale, "e2ee.pq.reauthorizing", {
        done: formatInteger(locale, pq.reauthorization.done),
        total: formatInteger(locale, pq.reauthorization.total),
      })
    : null;
  return (
    <section
      aria-labelledby={titleId}
      className="tw-flex tw-flex-col tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-4"
    >
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <h2
          id={titleId}
          className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50"
        >
          {t(locale, "e2ee.pq.title")}
        </h2>
        <span
          className={`tw-inline-flex tw-shrink-0 tw-items-center tw-rounded-full tw-px-2 tw-py-0.5 tw-text-xs tw-font-semibold ${PILLS[pill].className}`}
        >
          {t(locale, PILLS[pill].key)}
        </span>
      </div>
      {waiting ? (
        <E2eePqThisDeviceApproval
          engine={engine}
          approvalCode={pq.thisDevice.approvalCode}
        />
      ) : (
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          {t(locale, pq.enrolled ? "e2ee.pq.card.on" : "e2ee.pq.card.off")}
        </p>
      )}
      {cutoff ? (
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-amber-200">
          {cutoff}
        </p>
      ) : null}
      {reauthorizing ? (
        <output className="tw-block tw-text-sm tw-text-iron-300">
          {reauthorizing}
        </output>
      ) : null}
      {pq.enrolled ? null : (
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          <Button variant="action" size="sm" onClick={() => setEnrolling(true)}>
            {t(locale, "e2ee.pq.action.turnOn")}
          </Button>
        </div>
      )}
      {enrolling ? (
        <E2eePqEnrolDialog
          engine={engine}
          onClose={() => setEnrolling(false)}
        />
      ) : null}
    </section>
  );
}
