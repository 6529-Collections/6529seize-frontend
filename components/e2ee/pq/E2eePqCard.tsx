"use client";

import { useId, useState } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { formatInteger } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";
import type { E2eeEngine, E2eePqState } from "@/lib/e2ee/types";
import { useE2eeNow } from "../useE2eeNow";
import { E2eePqApproveForm } from "./E2eePqApproveForm";
import { E2eePqUnavailable } from "./E2eePqUnavailable";
import { E2eePqEnrolDialog } from "./E2eePqEnrolDialog";
import { E2eePqKeyConflictWarning } from "./E2eePqKeyConflictWarning";
import { E2eePqOwnKeyChange } from "./E2eePqOwnKeyChange";
import { E2eePqThisDeviceApproval } from "./E2eePqThisDeviceApproval";
import { getPqErrorKey } from "./e2eePqErrors";
import { formatPqCutoff } from "./e2eePqFormat";
import { type E2eePqView, isPqWaiting, useE2eePq } from "./useE2eePq";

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

const TEXT_CLASS = "tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300";

/**
 * This approved device's approval names no approval key of its own yet
 * (v1.3 11.5): its code, for another device of the profile to finish it.
 */
function FinishThisDevice({ code }: { readonly code: string }) {
  const locale = useBrowserLocale();
  const labelId = useId();
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <p id={labelId} className={TEXT_CLASS}>
        {t(locale, "e2ee.pq.finish.thisDevice")}
      </p>
      <output
        aria-labelledby={labelId}
        className="tw-block tw-w-fit tw-select-all tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-2 tw-font-mono tw-text-lg tw-font-semibold tw-tracking-widest tw-text-iron-50"
      >
        {code}
      </output>
    </div>
  );
}

/** Other approved devices to finish setting up with the code they show. */
function FinishOtherDevices({
  engine,
  pq,
}: {
  readonly engine: E2eeEngine;
  readonly pq: E2eePqState;
}) {
  const locale = useBrowserLocale();
  return (
    <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-3 tw-p-0">
      {pq.unboundOwnDevices.map((device) => (
        <li key={device.deviceKey} className="tw-flex tw-flex-col tw-gap-2">
          <p className={TEXT_CLASS}>
            {t(locale, "e2ee.pq.finish.other", { label: device.label })}
          </p>
          <E2eePqApproveForm
            engine={engine}
            pending={[...pq.pendingOwnDevices, ...pq.unboundOwnDevices]}
            label={t(locale, "e2ee.pq.approve.labelFor", {
              label: device.label,
            })}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Renewals and the rest of an enrolment that wait because this browser
 * can't run the signing worker (v1.3 11.8): Sign now signs them here.
 */
function SigningWaits({ engine }: { readonly engine: E2eeEngine }) {
  const locale = useBrowserLocale();
  const [signing, setSigning] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const sign = async () => {
    if (signing) {
      return;
    }
    setSigning(true);
    setErrorKey(null);
    try {
      await engine.finishPqSigning();
    } catch (error) {
      setErrorKey(getPqErrorKey(error));
    } finally {
      setSigning(false);
    }
  };
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <p className={TEXT_CLASS}>{t(locale, "e2ee.pq.signingWaits")}</p>
      {errorKey ? (
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-rose-300">
          {t(locale, errorKey)}
        </p>
      ) : null}
      <output aria-live="polite" className="tw-block tw-text-xs">
        {signing ? t(locale, "e2ee.pq.signing") : null}
      </output>
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <Button
          variant="secondary"
          size="sm"
          loading={signing}
          onClick={() => void sign()}
        >
          {t(locale, "e2ee.pq.action.signNow")}
        </Button>
      </div>
    </div>
  );
}

/** The pill: waiting while this device can't use the profile's protection. */
function pillOf(view: E2eePqView): PqPill {
  if (isPqWaiting(view) || view.pq.ownKeyChange) {
    return "waiting";
  }
  return view.pq.enrolled ? "on" : "off";
}

/**
 * What protection means for this device now: the profile's own new key to
 * accept, this device's code while it waits, or on and off.
 */
function CardStatus({ view }: { readonly view: E2eePqView }) {
  const locale = useBrowserLocale();
  const { engine, pq } = view;
  if (pq.ownKeyChange) {
    return <E2eePqOwnKeyChange engine={engine} change={pq.ownKeyChange} />;
  }
  if (isPqWaiting(view)) {
    return (
      <E2eePqThisDeviceApproval
        engine={engine}
        keyConflict={pq.thisDevice.keyConflict}
        approvalCode={pq.thisDevice.approvalCode}
        codeWaits={pq.signingWaits}
      />
    );
  }
  return (
    <p className={TEXT_CLASS}>
      {t(locale, pq.enrolled ? "e2ee.pq.card.on" : "e2ee.pq.card.off")}
    </p>
  );
}

/**
 * Post-quantum protection on Devices & security (D258(b)), after encrypted
 * backup, whose recovery code it uses: off with Turn on (and the cutoff
 * when there is one), on with any re-authorization still running, this
 * device's code while it waits for approval or for its key to be finished,
 * the profile's own new key to accept, other devices to finish setting up,
 * and approvals that wait to be signed here.
 */
export function E2eePqCard() {
  const view = useE2eePq();
  if (view?.pq.enrolmentUnavailable && !view.pq.enrolled) {
    return <E2eePqUnavailable />;
  }
  if (!view || (!view.pq.enrolled && view.pq.enrolmentEnabled !== true)) {
    return null;
  }
  // Unmount the opt-in state when the capability disappears.
  return <PqCardContent view={view} />;
}

function PqCardContent({ view }: { readonly view: E2eePqView }) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const now = useE2eeNow();
  const titleId = useId();
  const [enrolling, setEnrolling] = useState(false);
  const { engine, pq } = view;
  const pill = pillOf(view);
  const cutoff = pq.enrolled ? null : formatPqCutoff(locale, pq, now, zone);
  const reauthorizing = pq.reauthorization
    ? t(locale, "e2ee.pq.reauthorizing", {
        done: formatInteger(locale, pq.reauthorization.done),
        total: formatInteger(locale, pq.reauthorization.total),
      })
    : null;
  const finishCode =
    pq.thisDevice.needsKeyBinding &&
    !pq.thisDevice.keyConflict &&
    !pq.ownKeyChange
      ? pq.thisDevice.approvalCode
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
      {pq.thisDevice.keyConflict ? <E2eePqKeyConflictWarning /> : null}
      <CardStatus view={view} />
      {finishCode ? <FinishThisDevice code={finishCode} /> : null}
      {pq.thisDevice.canApprove && pq.unboundOwnDevices.length > 0 ? (
        <FinishOtherDevices engine={engine} pq={pq} />
      ) : null}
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
      {/* A waiting device signs nothing: its code has the button. */}
      {pq.signingWaits && !isPqWaiting(view) ? (
        <SigningWaits engine={engine} />
      ) : null}
      {pq.enrolled || pq.thisDevice.keyConflict ? null : (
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
