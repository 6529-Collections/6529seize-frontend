"use client";

import {
  ArchiveBoxXMarkIcon,
  EyeSlashIcon,
  FingerPrintIcon,
  LockClosedIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useAuth } from "@/components/auth/Auth";
import type {
  RequestSignedMessagesGrant,
  SignedMessagesGrantFailure,
} from "@/components/auth/authSignedMessagesGrant";
import SignedMessagesEnableStatus from "@/components/device-signing/SignedMessagesEnableStatus";
import { useEnableSignedMessages } from "@/hooks/device-signing/useEnableSignedMessages";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import {
  getDeviceSetupTitleKey,
  type DeviceSetupScope,
} from "@/components/device-signing/deviceSetup";
import { faSignature } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import useCapacitor from "@/hooks/useCapacitor";
import Button from "@/components/utils/button/Button";
import { isWalletConnectSessionError } from "@/helpers/wallet-error.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
import { t, type MessageKey } from "@/i18n/messages";
import type { E2eeEngine, E2eeEngineStatus } from "@/lib/e2ee/types";
import {
  E2EE_REVOCATION_UNVERIFIED,
  E2EE_SIGNATURE_REJECTED,
  getE2eeErrorCode,
  isE2eeSignatureRejection,
} from "../e2eeErrors";
import { tCount } from "../e2eeFormat";
import { isSafariBrowser } from "../e2eePlatform";
import { useE2eeUpgradeCount } from "../useE2eeUpgrade";
import { turnOnWithCombinedSignIn } from "./e2eeCombinedTurnOn";
import { E2eeRemoveLocalData } from "./E2eeRemoveLocalData";

const POINTS: readonly {
  readonly key: MessageKey;
  readonly Icon: typeof ShieldCheckIcon;
}[] = [
  { key: "e2ee.enroll.point.signature", Icon: FingerPrintIcon },
  { key: "e2ee.enroll.point.privacy", Icon: EyeSlashIcon },
  { key: "e2ee.enroll.point.noBackup", Icon: ArchiveBoxXMarkIcon },
];

const SIGN_LABEL = {
  both: "e2ee.enroll.signBoth",
  posts: "e2ee.enroll.signPosts",
  dms: "e2ee.enroll.signDms",
} as const;

function getPermissionPointKey(
  key: MessageKey,
  scope: DeviceSetupScope,
  isNative: boolean
): MessageKey {
  if (key === "e2ee.enroll.point.signature" && scope === "both")
    return "e2ee.enroll.encryptionCombined";
  if (key === "e2ee.enroll.point.noBackup" && isNative)
    return "e2ee.enroll.point.noBackupApp";
  return key;
}

const ENROLL_REJECTED_KEY: MessageKey = "e2ee.enroll.rejected";
const REVOCATION_UNVERIFIED_KEY: MessageKey =
  "e2ee.enroll.revocationUnverified";

/**
 * Choose enrollment feedback. The shared wallet flow handles session failures
 * so it can offer reconnect only for a remote wallet.
 */
function getEnrollmentFailure(
  error: unknown,
  upgrading: boolean
): { reason: SignedMessagesGrantFailure; errorKey: MessageKey | null } {
  if (isE2eeSignatureRejection(error)) {
    return { reason: "rejected", errorKey: ENROLL_REJECTED_KEY };
  }
  if (
    getE2eeErrorCode(error) === "E2EE_SIGNATURE_FAILED" &&
    isWalletConnectSessionError(error)
  ) {
    // The shared wallet flow chooses recovery or signing-error copy.
    return { reason: "walletconnect-session", errorKey: null };
  }
  return {
    reason: "signature-failed",
    errorKey: upgrading ? "e2ee.upgrade.failed" : "e2ee.enroll.failed",
  };
}

/**
 * Feedback for a failed turn-on. Still listed as revoked: a neutral notice
 * says what to do instead of a failure alert.
 */
function getEnrollmentFeedback(
  error: unknown,
  upgrading: boolean
): {
  reason: SignedMessagesGrantFailure;
  errorKey: MessageKey | null;
  noticeKey: MessageKey | null;
} {
  const failure = getEnrollmentFailure(error, upgrading);
  if (getE2eeErrorCode(error) === E2EE_REVOCATION_UNVERIFIED) {
    return {
      reason: failure.reason,
      errorKey: null,
      noticeKey: REVOCATION_UNVERIFIED_KEY,
    };
  }
  return { ...failure, noticeKey: null };
}

const subscribeNever = () => () => undefined;

/** Upgrade copy (D172) replaces first-time copy for encrypted DMs alone. */
const getSignLabelKey = (
  scope: DeviceSetupScope,
  upgrading: boolean
): MessageKey =>
  upgrading && scope === "dms" ? "e2ee.upgrade.sign" : SIGN_LABEL[scope];

function EncryptionIntro({
  upgradeCount,
  phoneSetup,
}: {
  readonly upgradeCount: number | null;
  readonly phoneSetup: boolean;
}) {
  const locale = useBrowserLocale();
  const introClassName = clsx(
    "tw-mb-0 tw-mt-2 tw-leading-5",
    phoneSetup ? "tw-text-[15px]" : "tw-text-sm"
  );
  if (upgradeCount === null) {
    return (
      <p className={clsx(introClassName, "tw-text-iron-300")}>
        {t(locale, "e2ee.enroll.intro")}
      </p>
    );
  }
  return (
    <>
      <p className={clsx(introClassName, "tw-text-iron-200")}>
        {t(locale, "e2ee.upgrade.intro")}
      </p>
      {upgradeCount > 0 ? (
        <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-leading-5 tw-text-iron-300">
          {tCount(
            locale,
            { one: "e2ee.upgrade.kept.one", other: "e2ee.upgrade.kept.other" },
            upgradeCount
          )}
        </p>
      ) : null}
    </>
  );
}

function SetupPermissionCopy({
  scope,
  isNative,
  upgradeCount,
  phoneSetup,
}: {
  readonly scope: DeviceSetupScope;
  readonly isNative: boolean;
  readonly upgradeCount: number | null;
  readonly phoneSetup: boolean;
}) {
  const locale = useBrowserLocale();
  const includesSigning = scope !== "dms";
  const includesEncryption = scope !== "posts";
  const signingCopy = isNative
    ? "e2ee.enroll.signingApp"
    : "signedMessages.notice.enable.body";
  return (
    <>
      {scope === "both" && (
        <p
          className={clsx(
            "tw-mb-3 tw-mt-0 tw-text-iron-300",
            phoneSetup ? "tw-text-[15px]" : "tw-text-sm"
          )}
        >
          {t(locale, "e2ee.enroll.oneSignatureBoth")}
        </p>
      )}
      {includesSigning && (
        <>
          <h3 className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50">
            {t(locale, "e2ee.enroll.signingSection")}
          </h3>
          <p className="tw-mt-2 tw-flex tw-items-start tw-gap-3 tw-text-sm tw-leading-5 tw-text-iron-200">
            <FontAwesomeIcon
              icon={faSignature}
              aria-hidden="true"
              className="tw-mt-0.5 tw-size-5 tw-shrink-0 tw-text-iron-400"
            />
            {t(
              locale,
              scope === "both" ? "e2ee.enroll.signingCombined" : signingCopy
            )}
          </p>
        </>
      )}
      {includesEncryption && (
        <>
          {includesSigning && (
            <h3 className="tw-m-0 tw-mt-3 tw-text-sm tw-font-semibold tw-text-iron-50">
              {t(locale, "e2ee.enroll.encryptionSection")}
            </h3>
          )}
          <EncryptionIntro
            upgradeCount={upgradeCount}
            phoneSetup={phoneSetup}
          />
          <ul
            className={clsx(
              "tw-m-0 tw-mt-3 tw-flex tw-list-none tw-flex-col tw-p-0",
              phoneSetup ? "tw-gap-4" : "tw-gap-3"
            )}
          >
            {POINTS.map(({ key, Icon }) => (
              <li key={key} className="tw-flex tw-items-start tw-gap-3">
                <Icon
                  aria-hidden="true"
                  className="tw-mt-0.5 tw-size-5 tw-flex-shrink-0 tw-text-iron-400"
                />
                <span className="tw-text-sm tw-leading-5 tw-text-iron-200">
                  {t(locale, getPermissionPointKey(key, scope, isNative))}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p
        className={clsx(
          "tw-mb-0 tw-flex tw-items-start tw-gap-3 tw-text-sm tw-leading-5 tw-text-iron-200",
          phoneSetup ? "tw-mt-4" : "tw-mt-3"
        )}
      >
        <ShieldCheckIcon
          aria-hidden="true"
          className="tw-mt-0.5 tw-size-5 tw-shrink-0 tw-text-iron-400"
        />
        {t(locale, "e2ee.enroll.point.noFunds")}
      </p>
    </>
  );
}

interface E2eeEnrollmentCardProps {
  readonly scope?: DeviceSetupScope;
  readonly onScopeChange?: (scope: DeviceSetupScope) => void;
  readonly onClose?: () => void;
  /** Cancel, when it shouldn't share onClose with a finished setup. */
  readonly onCancel?: (() => void) | undefined;
  readonly engine: E2eeEngine | null;
  readonly enrolling: boolean;
  readonly encryptionLoading?: boolean;
  readonly engineError: string | null;
  readonly phoneSetup?: boolean | undefined;
  /** Extra context under the points (who signs, where to turn it off). */
  readonly details?: ReactNode | undefined;
}

/**
 * First use: explains, in plain words, the single wallet signature, what
 * 6529 can and cannot see, and how to back up encrypted history.
 */
export function E2eeEnrollmentCard({
  scope = "dms",
  onClose,
  onCancel,
  onScopeChange,
  engine,
  enrolling,
  encryptionLoading = false,
  engineError,
  details,
  phoneSetup = false,
}: E2eeEnrollmentCardProps) {
  const locale = useBrowserLocale();
  const { isCapacitor } = useCapacitor();
  const [alternateScope, setAlternateScope] = useState<DeviceSetupScope | null>(
    null
  );
  const selectedScope = alternateScope ?? scope;
  const [offerSeparateSetup, setOfferSeparateSetup] = useState(false);
  const includesEncryption = selectedScope !== "posts";
  const upgradeCount = useE2eeUpgradeCount(engine);
  const upgrading = includesEncryption && upgradeCount !== null;
  const headingId = useId();
  const { requestSignedMessagesGrant } = useAuth();
  const { address } = useSeizeConnectContext();
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [noticeKey, setNoticeKey] = useState<MessageKey | null>(null);
  // Unsubscribes the engine watch while encryption is still finishing.
  const finishingWatch = useRef<(() => void) | null>(null);
  // A "pending" success hands closing to that watch, not to onEnabled.
  const closeOnEnabled = useRef(true);
  const closed = useRef(false);
  useEffect(() => () => finishingWatch.current?.(), []);
  /** Closes the dialog at most once per attempt. */
  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    onClose?.();
  }, [onClose]);
  // The wallet step is over: a neutral status replaces its prompts.
  const finishingKey: MessageKey = onClose
    ? "e2ee.enroll.combinedFinishingDialog"
    : "e2ee.enroll.combinedFinishing";
  const showPartial = useCallback(() => {
    setAlternateScope("dms");
    onScopeChange?.("dms");
    setErrorKey("e2ee.enroll.combinedPartial");
  }, [onScopeChange]);
  /**
   * Signed posts are on and encryption is still registering in the
   * background: say so, then act once on the first settled status. It
   * closes when encryption is on and explains a failure only if
   * registration actually fails. One-shot by design: once settled, later or
   * re-entrant store notifications do nothing, and the "pending" success
   * never also closes through onEnabled, so the card closes exactly once.
   */
  const watchFinishing = useCallback(
    (target: E2eeEngine) => {
      finishingWatch.current?.();
      let settled = false;
      let unsubscribe: (() => void) | null = null;
      const stop = () => {
        unsubscribe?.();
        unsubscribe = null;
        if (finishingWatch.current === stop) finishingWatch.current = null;
      };
      const settle = (status: E2eeEngineStatus) => {
        if (settled || status === "enrolling") return;
        settled = true;
        stop();
        setNoticeKey(null);
        if (status === "ready" || status === "device-limit") {
          close();
          return;
        }
        showPartial();
      };
      finishingWatch.current = stop;
      setNoticeKey(finishingKey);
      const current = target.getStatus();
      if (current !== "enrolling") {
        settle(current);
        return;
      }
      unsubscribe = target.subscribe(() => settle(target.getStatus()));
    },
    [close, finishingKey, showPartial]
  );
  const isSafari = useSyncExternalStore(
    subscribeNever,
    isSafariBrowser,
    () => false
  );
  const requestEnrollment = useCallback<RequestSignedMessagesGrant>(
    async (options) => {
      if (selectedScope === "posts") {
        return (
          requestSignedMessagesGrant?.(options) ?? {
            success: false,
            reason: "unavailable",
          }
        );
      }
      if (!engine) return { success: false, reason: "unavailable" };
      setPending(true);
      setErrorKey(null);
      setNoticeKey(null);
      finishingWatch.current?.();
      closeOnEnabled.current = true;
      closed.current = false;
      try {
        if (selectedScope === "dms") {
          await engine.enroll(() => setNoticeKey("e2ee.enroll.finishing"));
          return { success: true };
        }
        const outcome = await turnOnWithCombinedSignIn({
          engine,
          address,
          requestGrant: requestSignedMessagesGrant
            ? (input) =>
                requestSignedMessagesGrant({
                  ...input,
                  onSignatureRequested: options?.onSignatureRequested,
                })
            : undefined,
          onRegistering: () => setNoticeKey("e2ee.enroll.finishing"),
        });
        if (outcome !== "pending") setNoticeKey(null);
        switch (outcome) {
          case "declined":
            setErrorKey(ENROLL_REJECTED_KEY);
            return { success: false, reason: "rejected" };
          case "stopped":
            return { success: false, reason: "context-changed" };
          case "pending":
            // The signing grant is saved; encryption is not refused.
            closeOnEnabled.current = false;
            watchFinishing(engine);
            return { success: true };
          case "partial":
            showPartial();
            return { success: false, reason: "unavailable" };
          case "fallback":
            setOfferSeparateSetup(true);
            setErrorKey("e2ee.enroll.combinedUnavailable");
            return { success: false, reason: "unavailable" };
          case "done":
            return { success: true };
        }
      } catch (error) {
        const feedback = getEnrollmentFeedback(error, upgrading);
        setNoticeKey(feedback.noticeKey);
        setErrorKey(feedback.errorKey);
        return { success: false, reason: feedback.reason };
      } finally {
        setPending(false);
      }
    },
    [
      address,
      engine,
      requestSignedMessagesGrant,
      selectedScope,
      showPartial,
      upgrading,
      watchFinishing,
    ]
  );
  const onEnabled = useCallback(() => {
    // After a "pending" success the finishing watch closes the card.
    if (closeOnEnabled.current) close();
  }, [close]);
  const flow = useEnableSignedMessages({
    requestGrant: requestEnrollment,
    onEnabled,
  });
  const waiting = pending || enrolling || flow.isEnabling;
  const canSign = includesEncryption
    ? engine?.getStatus() === "needs-enrollment"
    : requestSignedMessagesGrant !== undefined;
  const cardSectionClassName = onClose
    ? "tw-flex tw-min-h-0 tw-flex-1 tw-flex-col"
    : "tw-mx-auto tw-flex tw-w-full tw-max-w-xl tw-flex-col tw-gap-4 tw-px-4 tw-py-8";
  const dialogScrollClassName = onClose
    ? "tw-min-h-0 tw-overflow-y-auto tw-overscroll-contain tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500"
    : undefined;

  return (
    <section
      aria-labelledby={onClose ? undefined : headingId}
      className={
        phoneSetup
          ? "tw-flex tw-h-full tw-min-h-0 tw-flex-col"
          : cardSectionClassName
      }
    >
      <div
        className={
          onClose || phoneSetup
            ? "tw-flex tw-min-h-0 tw-flex-1 tw-flex-col"
            : "tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-5"
        }
      >
        <div
          className={
            phoneSetup
              ? "tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-overscroll-contain tw-px-4 tw-pb-4 tw-pt-5"
              : dialogScrollClassName
          }
        >
          {phoneSetup && (
            <span
              aria-hidden="true"
              className="tw-mb-3 tw-flex tw-size-12 tw-items-center tw-justify-center tw-rounded-full tw-bg-emerald-500/10 tw-text-emerald-300 tw-ring-1 tw-ring-inset tw-ring-emerald-400/20"
            >
              <LockClosedIcon className="tw-size-6" />
            </span>
          )}
          {!onClose && (
            <h2
              id={headingId}
              className={clsx(
                "tw-m-0 tw-font-semibold tw-text-iron-50",
                phoneSetup
                  ? "tw-mb-3 tw-text-[22px] tw-leading-7"
                  : "tw-text-lg"
              )}
            >
              {t(locale, getDeviceSetupTitleKey(selectedScope, upgrading))}
            </h2>
          )}
          <SetupPermissionCopy
            scope={selectedScope}
            isNative={isCapacitor}
            upgradeCount={upgrading ? upgradeCount : null}
            phoneSetup={phoneSetup}
          />
          {details}
          {isSafari && includesEncryption ? (
            <p className="tw-mb-0 tw-mt-3 tw-rounded-lg tw-bg-amber-500/10 tw-p-3 tw-text-sm tw-leading-5 tw-text-amber-100">
              {t(locale, "e2ee.enroll.safari")}
            </p>
          ) : null}
        </div>
        <div
          className={clsx(
            "tw-flex tw-shrink-0 tw-flex-col tw-gap-2",
            phoneSetup
              ? "tw-bg-black tw-px-4 tw-pb-[max(0.75rem,env(safe-area-inset-bottom))] tw-pt-2"
              : "tw-mt-4"
          )}
        >
          <div
            className={
              onClose
                ? "tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row-reverse sm:tw-justify-start"
                : "tw-grid"
            }
          >
            <Button
              variant="action"
              size="lg"
              onClick={() => flow.enable("encrypted-messages")}
              loading={waiting}
              disabled={!canSign}
              aria-busy={waiting || encryptionLoading}
              className="!tw-whitespace-normal tw-text-center"
            >
              {t(locale, getSignLabelKey(selectedScope, upgrading))}
            </Button>
            {onClose && (
              <Button
                variant="secondary"
                size="lg"
                disabled={waiting}
                onClick={onCancel ?? onClose}
              >
                {t(locale, "e2ee.action.cancel")}
              </Button>
            )}
          </div>
          {offerSeparateSetup && selectedScope === "both" && !waiting && (
            <div className="tw-flex tw-flex-wrap tw-gap-2">
              {(["posts", "dms"] as const).map((permission) => (
                <Button
                  key={permission}
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAlternateScope(permission);
                    onScopeChange?.(permission);
                    setErrorKey(null);
                  }}
                >
                  {t(
                    locale,
                    permission === "posts"
                      ? "e2ee.deviceStatus.enableProof"
                      : "e2ee.deviceStatus.enableEncryption"
                  )}
                </Button>
              ))}
            </div>
          )}
          {includesEncryption && !canSign && !waiting && (
            <output className="tw-m-0 tw-text-sm tw-text-iron-300">
              {t(
                locale,
                encryptionLoading ? "e2ee.loading" : "e2ee.enroll.unavailable"
              )}
            </output>
          )}
          <EnrollmentFeedback
            errorKey={errorKey}
            noticeKey={noticeKey}
            engineError={engineError}
            waiting={waiting}
            flow={flow}
          />
        </div>
      </div>
    </section>
  );
}

function EnrollmentFeedback({
  errorKey,
  noticeKey,
  engineError,
  waiting,
  flow,
}: {
  readonly errorKey: MessageKey | null;
  /** A neutral status, such as encryption still finishing setup. */
  readonly noticeKey: MessageKey | null;
  readonly engineError: string | null;
  readonly waiting: boolean;
  readonly flow: Pick<
    ReturnType<typeof useEnableSignedMessages>,
    "status" | "reconnect"
  >;
}) {
  const locale = useBrowserLocale();
  const visibleErrorKey =
    errorKey ??
    (!waiting && engineError === E2EE_SIGNATURE_REJECTED
      ? ENROLL_REJECTED_KEY
      : null);
  const declined = visibleErrorKey === ENROLL_REJECTED_KEY;
  const failureKey = declined ? null : visibleErrorKey;
  let statusKey: MessageKey | null = null;
  if (declined) statusKey = ENROLL_REJECTED_KEY;
  else if (noticeKey) statusKey = noticeKey;
  else if (waiting && flow.status === null) statusKey = "e2ee.enroll.waiting";
  else if (engineError === E2EE_REVOCATION_UNVERIFIED)
    statusKey = REVOCATION_UNVERIFIED_KEY;

  return (
    <>
      {/* Once the wallet has signed, its prompts (and Reconnect) are over. */}
      {!visibleErrorKey && !noticeKey ? (
        <SignedMessagesEnableStatus
          status={flow.status}
          onReconnect={flow.reconnect}
        />
      ) : null}
      {/* One polite region for waiting and for declining (a choice). */}
      <output
        className={`tw-block tw-text-center tw-text-sm tw-text-iron-300 ${
          statusKey ? "" : "tw-sr-only"
        }`}
      >
        {statusKey ? t(locale, statusKey) : null}
      </output>
      {engineError === E2EE_REVOCATION_UNVERIFIED ? (
        <E2eeRemoveLocalData />
      ) : null}
      {failureKey ? (
        <p
          role="alert"
          className="tw-m-0 tw-text-center tw-text-sm tw-text-rose-300"
        >
          {t(locale, failureKey)}
        </p>
      ) : null}
    </>
  );
}
