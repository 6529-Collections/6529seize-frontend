"use client";

import { type ReactNode, useId, useRef, useState } from "react";
import Button from "@/components/utils/button/Button";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";
import type {
  ApiE2eePqFirstNotice,
  ApiE2eePqFirstState,
} from "@/lib/e2ee/api-types";
import { formatE2eeDateTime } from "../e2eeFormat";
import { useE2eeNow } from "../useE2eeNow";
import { getPqFirstReviewError } from "./e2eePqErrors";
import { E2eePqUnavailable } from "./E2eePqUnavailable";
import { E2eePqKeyConflictWarning } from "./E2eePqKeyConflictWarning";
import {
  firstComparisonCode,
  firstState,
  mayRestart,
  reviewActions,
  type RequestOrigin,
  type ReviewAction,
  type ReviewSigner,
} from "./pqFirstReview";
import type { E2eePqView } from "./useE2eePq";

interface ReviewProps {
  readonly view: E2eePqView;
  readonly state: ApiE2eePqFirstState;
  readonly notice: ApiE2eePqFirstNotice;
}

const LABELS: Record<ReviewAction, Record<ReviewSigner["kind"], MessageKey>> = {
  acknowledge: {
    device: "e2ee.pq.first.ackDevice",
    wallet: "e2ee.pq.first.ackWallet",
  },
  confirm: {
    device: "e2ee.pq.first.confirmDevice",
    wallet: "e2ee.pq.first.confirmWallet",
  },
  cancel: {
    device: "e2ee.pq.first.cancelDevice",
    wallet: "e2ee.pq.first.cancelWallet",
  },
};

function statusKey(notice: ApiE2eePqFirstNotice, now: number): MessageKey {
  if (notice.status === "activated") return "e2ee.pq.first.checking";
  if (notice.status === "cancelled") return "e2ee.pq.first.cancelled";
  if (notice.status === "frozen") return "e2ee.pq.first.frozen";
  if (now >= notice.expires_at || notice.status === "expired") {
    return notice.acknowledged_by
      ? "e2ee.pq.first.expired"
      : "e2ee.pq.first.noDelivery";
  }
  if (
    notice.status === "ready" &&
    notice.confirm_after !== null &&
    now >= notice.confirm_after
  ) {
    return "e2ee.pq.first.ready";
  }
  return notice.acknowledged_by
    ? "e2ee.pq.first.received"
    : "e2ee.pq.first.pending";
}

function RequestDetails({
  view,
  state,
  notice,
  showCode,
}: ReviewProps & { readonly showCode: boolean }) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const date = (ms: number) => formatE2eeDateTime(locale, ms, zone);
  const times: DetailRow[] = [
    ["e2ee.pq.first.created", date(notice.created_at)],
    [
      "e2ee.pq.first.confirmAfter",
      notice.confirm_after === null ? null : date(notice.confirm_after),
    ],
    ["e2ee.pq.first.expires", date(notice.expires_at)],
  ];
  const details: DetailRow[] = [
    ["e2ee.pq.first.identity", state.profile_id],
    ["e2ee.pq.first.wallet", notice.primary_wallet],
    ["e2ee.pq.first.request", notice.request_id],
    ["e2ee.pq.first.device", notice.device_key],
    ["e2ee.pq.first.root", notice.root_key_hash],
    ["e2ee.pq.first.backup", notice.expected_backup_id],
    ["e2ee.pq.first.receipt", notice.acknowledged_by],
    ["e2ee.pq.first.yourWallet", view.pq.firstWallet],
    ["e2ee.pq.first.yourDevice", view.pq.firstDeviceKey],
  ];
  return (
    <>
      {showCode ? (
        <div className="tw-rounded-lg tw-bg-iron-900 tw-p-3">
          <p className="tw-m-0 tw-text-xs tw-font-medium tw-text-iron-300">
            {t(locale, "e2ee.pq.first.comparison")}
          </p>
          <p
            dir="ltr"
            className="tw-m-0 tw-select-all tw-font-mono tw-text-xl tw-font-semibold tw-tabular-nums tw-text-iron-50"
          >
            {firstComparisonCode(notice)}
          </p>
        </div>
      ) : null}
      <NoticeFields rows={times} />
      <details>
        <summary className="tw-cursor-pointer tw-font-medium tw-text-iron-100">
          {t(locale, "e2ee.pq.first.details")}
        </summary>
        <NoticeFields rows={details} />
      </details>
    </>
  );
}

type DetailRow = readonly [MessageKey, string | null | undefined];

function NoticeFields({ rows }: { readonly rows: readonly DetailRow[] }) {
  const locale = useBrowserLocale();
  return (
    <dl className="tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-gap-2 tw-text-xs">
      {rows.map(([label, value]) =>
        value ? (
          <div key={label}>
            <dt className="tw-font-medium tw-text-iron-400">
              {t(locale, label)}
            </dt>
            <dd
              dir="ltr"
              className="tw-m-0 tw-select-all tw-break-all tw-font-mono tw-text-iron-100"
            >
              {value}
            </dd>
          </div>
        ) : null
      )}
    </dl>
  );
}

function SignerRequirements({
  beforeRequest,
}: {
  readonly beforeRequest: boolean;
}) {
  const locale = useBrowserLocale();
  return (
    <>
      <p className="tw-m-0">
        {t(
          locale,
          beforeRequest ? "e2ee.pq.first.history" : "e2ee.pq.first.eligibility"
        )}
      </p>
      <p className="tw-m-0">{t(locale, "e2ee.pq.first.contract")}</p>
    </>
  );
}

function RequestSource({
  origin,
  notice,
  secondWallet,
  earlierRequest,
}: {
  readonly earlierRequest: boolean;
  readonly secondWallet: boolean;
  readonly origin: RequestOrigin;
  readonly notice: ApiE2eePqFirstNotice;
}) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const { devices } = useE2ee();
  if (origin === "here") {
    return (
      <p className="tw-m-0 tw-text-iron-50">
        {t(
          locale,
          secondWallet
            ? "e2ee.pq.first.secondWallet"
            : "e2ee.pq.first.startedHere"
        )}
      </p>
    );
  }
  if (origin !== "other") {
    return (
      <p role="alert" className="tw-m-0 tw-font-medium tw-text-rose-300">
        {t(
          locale,
          origin === "mismatch"
            ? "e2ee.pq.first.mismatch"
            : "e2ee.pq.first.unverified"
        )}
      </p>
    );
  }
  const requester = devices.find(
    (item) => item.deviceKey === notice.device_key
  );
  return (
    <div className="tw-text-iron-50">
      <p className="tw-m-0">
        {t(
          locale,
          earlierRequest
            ? "e2ee.pq.first.earlierRequest"
            : "e2ee.pq.first.startedElsewhere"
        )}
      </p>
      {requester ? (
        <p className="tw-m-0 tw-break-words">
          <bdi>{requester.label}</bdi>{" "}
          {t(locale, "e2ee.pq.first.added", {
            date: formatE2eeDateTime(locale, requester.createdAt, zone),
          })}
        </p>
      ) : (
        <p className="tw-m-0">{t(locale, "e2ee.pq.first.unknownDevice")}</p>
      )}
    </div>
  );
}

function RequestSummary({
  props,
  options,
  now,
}: {
  readonly props: ReviewProps;
  readonly options: ReturnType<typeof reviewActions>;
  readonly now: number;
}) {
  const locale = useBrowserLocale();
  const { open, origin, enabled, showSigningHelp, showRequest, secondWallet } =
    options;
  const { notice } = props;
  return (
    <>
      {open ? (
        <RequestSource
          origin={origin}
          notice={notice}
          secondWallet={secondWallet}
          earlierRequest={!!props.view.pq.firstLocalRequestId}
        />
      ) : null}
      {!open || showRequest ? (
        <p role="status" className="tw-m-0 tw-font-semibold tw-text-amber-200">
          {t(locale, statusKey(notice, now))}
        </p>
      ) : null}
      {showRequest ? (
        <>
          <p className="tw-m-0">{t(locale, "e2ee.pq.first.waiting")}</p>
          <SignerRequirements beforeRequest={false} />
        </>
      ) : null}
      {showRequest && !enabled ? (
        <p className="tw-m-0">{t(locale, "e2ee.pq.first.paused")}</p>
      ) : null}
      {showSigningHelp ? (
        <p className="tw-m-0">
          {t(
            locale,
            notice.acknowledged_by
              ? "e2ee.pq.first.receivedHelp"
              : "e2ee.pq.first.receiptHelp"
          )}
        </p>
      ) : null}
      {showRequest ? (
        <RequestDetails {...props} showCode={!secondWallet} />
      ) : null}
    </>
  );
}

function RequestReview(props: ReviewProps) {
  const { view, state, notice } = props;
  const { engine, pq } = view;
  const locale = useBrowserLocale();
  const now = useE2eeNow();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const refreshRequired = errorKey !== null;
  const inFlight = useRef(false);
  const { localDeviceKey } = useE2ee();
  const options = reviewActions(pq, state, notice, now, localDeviceKey);
  const { positive, action, cancel, secondWallet } = options;
  const displayError =
    secondWallet && errorKey === "e2ee.pq.first.requestChanged"
      ? "e2ee.pq.first.secondWalletChanged"
      : errorKey;

  const run = async (task: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setChecked(false);
    try {
      await task();
      setErrorKey(null);
    } catch (error) {
      setErrorKey(getPqFirstReviewError(error));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const sign = (choice: ReviewAction, actor: string) => {
    // The engine rechecks the exact server challenge and expiry before signing.
    if (
      engine.getPqState() !== pq ||
      engine.getLocalDeviceKey() !== localDeviceKey
    ) {
      setErrorKey("e2ee.pq.first.requestChanged");
      return;
    }
    void run(() =>
      engine.actOnPqFirstEnrolment({
        requestId: notice.request_id,
        action: choice,
        actor,
      })
    );
  };

  const button = (choice: ReviewAction, signer: ReviewSigner) => (
    <Button
      key={signer.actor}
      variant={choice === "cancel" ? "secondary" : "action"}
      size="sm"
      disabled={busy || (choice !== "cancel" && (!checked || refreshRequired))}
      onClick={() => sign(choice, signer.actor)}
    >
      {t(locale, LABELS[choice][signer.kind])}
    </Button>
  );

  return (
    <>
      <RequestSummary props={props} options={options} now={now} />
      {action && positive.length > 0 ? (
        <>
          {!secondWallet ? (
            <p className="tw-m-0">{t(locale, "e2ee.pq.first.review")}</p>
          ) : null}
          <label className="tw-flex tw-items-start tw-gap-2">
            <input
              type="checkbox"
              checked={checked}
              disabled={busy || refreshRequired}
              className="tw-mt-1 tw-size-4 tw-shrink-0 tw-accent-primary-500"
              onChange={(event) => setChecked(event.target.checked)}
            />
            {t(
              locale,
              secondWallet
                ? "e2ee.pq.first.secondWalletChecked"
                : "e2ee.pq.first.checked"
            )}
          </label>
          <div className="tw-flex tw-flex-wrap tw-gap-2">
            {positive.map((signer) => button(action, signer))}
          </div>
        </>
      ) : null}
      {displayError ? (
        <p role="alert" className="tw-m-0 tw-text-rose-300">
          {t(locale, displayError, { wallet: pq.firstWallet ?? "" })}
        </p>
      ) : null}
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        {cancel.map((signer) => button("cancel", signer))}
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => void run(() => engine.refreshPqFirstEnrolment())}
        >
          {t(locale, "e2ee.pq.first.refresh")}
        </Button>
      </div>
    </>
  );
}

function RequestPanel({ children }: { readonly children: ReactNode }) {
  const locale = useBrowserLocale();
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="tw-flex tw-min-w-0 tw-flex-col tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-4 tw-text-sm tw-leading-6 tw-text-iron-300"
    >
      <h2
        id={titleId}
        className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50"
      >
        {t(locale, "e2ee.pq.first.title")}
      </h2>
      {children}
    </section>
  );
}

function RequestStart({
  view,
  state,
  children,
}: {
  readonly view: E2eePqView;
  readonly state: ApiE2eePqFirstState;
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  if (view.pq.enrolmentEnabled !== true || !state.enabled) return null;
  if (!state.has_independent_proof || !state.primary_wallet) {
    return (
      <RequestPanel>
        <p className="tw-m-0">{t(locale, "e2ee.pq.first.noProof")}</p>
        <SignerRequirements beforeRequest />
      </RequestPanel>
    );
  }
  if (view.pq.firstWallet !== state.primary_wallet) {
    return (
      <RequestPanel>
        <p className="tw-m-0 tw-break-all">
          {t(locale, "e2ee.pq.first.primary", { wallet: state.primary_wallet })}
        </p>
      </RequestPanel>
    );
  }
  return view.pq.firstDeviceKey ? children : null;
}

/** Keep pending notices and cancellation visible during a rollout pause.
 * A server with only the old opt-in flag cannot open the request dialog. */
export function E2eePqFirstReview({
  view,
  children,
}: {
  readonly view: E2eePqView;
  readonly children: ReactNode;
}) {
  const { profileId, localDeviceKey } = useE2ee();
  const state = firstState(view.pq, profileId);
  if (view.pq.enrolled) return children;
  const unavailable =
    view.pq.enrolmentUnavailable === true ? <E2eePqUnavailable /> : null;
  if (!state) return unavailable;
  const notice = state.request;
  const start = (
    <RequestStart view={view} state={state}>
      {children}
    </RequestStart>
  );
  if (!notice) return unavailable ?? start;
  // A new request, receipt, signer or challenge needs a new explicit check.
  const reviewId = JSON.stringify([
    notice,
    view.pq.firstWallet,
    view.pq.firstDeviceKey,
    { recorded: view.pq.firstLocalRequestId },
    localDeviceKey,
    view.pq.enrolmentEnabled,
  ]);
  return (
    <>
      <RequestPanel>
        {view.pq.thisDevice.keyConflict ? <E2eePqKeyConflictWarning /> : null}
        <RequestReview
          key={reviewId}
          view={view}
          state={state}
          notice={notice}
        />
      </RequestPanel>
      {unavailable}
      {mayRestart(notice) && !unavailable ? start : null}
    </>
  );
}
