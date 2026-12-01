"use client";

import IconButton from "@/components/utils/button/IconButton";

import Button from "@/components/utils/button/Button";
import { faSignature } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { isSignedMessagesEnabled } from "@/lib/device-signing/feature";
import {
  ExclamationTriangleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { useEffect, useId, useState } from "react";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { isEd25519Supported } from "@/lib/device-signing/ed25519";
import {
  deviceSecurityNoticeKey,
  useDeviceSecurityNotices,
} from "@/hooks/device-signing/useDeviceSecurityNotices";
import { useSignedMessagesAccount } from "@/hooks/device-signing/useSignedMessagesAccount";
import { DeviceSecurityNotice } from "./DeviceSecurityNotice";
import { useDeviceSecurityState } from "./DeviceSecurityStatus";
import { openDeviceSetup } from "./deviceSetup";
import SignedMessagesEnableStatus from "./SignedMessagesEnableStatus";
import {
  useSignedMessagesNotice,
  type SignedMessagesNoticeModel,
} from "./useSignedMessagesNotice";

interface NoticeCopy {
  readonly title: string;
  readonly body: string | null;
  readonly action: string;
}

/** Notices that mean this browser has no grant that can sign a post now. */
const isSetupNotice = (model: SignedMessagesNoticeModel): boolean =>
  model.kind === "enable" ||
  model.kind === "expired" ||
  model.kind === "restore";

/**
 * `withEncryption`: the action opens setup for signed posts and encrypted DMs
 * together, so the banner names both, as the setup dialog does.
 */
function getNoticeCopy(
  locale: SupportedLocale,
  model: SignedMessagesNoticeModel,
  withEncryption: boolean
): NoticeCopy {
  switch (model.kind) {
    case "new-device":
      return {
        title: t(locale, "signedMessages.notice.newDevice.message", {
          label: model.grant.device_label,
        }),
        body: null,
        action: t(locale, "signedMessages.notice.newDevice.revoke"),
      };
    case "renew":
      return {
        title: t(locale, "signedMessages.notice.renew.title", {
          date: formatDate(locale, model.expiresAt),
        }),
        body: t(locale, "signedMessages.notice.renew.body"),
        action: t(locale, "signedMessages.notice.renew.action"),
      };
    case "expired":
      return {
        title: t(locale, "signedMessages.notice.expired.title"),
        body: t(
          locale,
          withEncryption
            ? "signedMessages.notice.expired.bodyBoth"
            : "signedMessages.notice.expired.body"
        ),
        action: t(locale, "signedMessages.notice.renew.action"),
      };
    case "enable":
      return {
        title: t(
          locale,
          withEncryption
            ? "signedMessages.notice.enableBoth.title"
            : "signedMessages.notice.enable.title"
        ),
        body: t(
          locale,
          withEncryption
            ? "signedMessages.notice.enableBoth.body"
            : "signedMessages.notice.enable.body"
        ),
        action: t(locale, "signedMessages.notice.enable.action"),
      };
    case "restore":
      return {
        title: t(locale, "signedMessages.notice.restore.title"),
        body: t(locale, "signedMessages.notice.restore.body"),
        action: t(locale, "signedMessages.notice.restore.action"),
      };
  }
}

interface SignedMessagesNoticeProps {
  /** Enable and renewal prompts only show while the composer is empty. */
  readonly composerEmpty: boolean;
  readonly hideRenewal?: boolean;
  /**
   * The wave needs this device's signature (it moved): with no grant that
   * can sign, one line asks to sign in again, always and with no dismiss.
   */
  readonly signingRequired?: boolean | undefined;
}

function SignedMessagesNoticeContent({
  composerEmpty,
  hideRenewal,
  signingRequired = false,
}: SignedMessagesNoticeProps) {
  const locale = useBrowserLocale();
  const titleId = useId();
  const { canEnableEncryption } = useDeviceSecurityState();
  const address = useSignedMessagesAccount();
  const { notices, removeNotice } = useDeviceSecurityNotices(address !== null);
  const {
    model,
    canShowDeviceAlerts,
    localSigningKeys,
    localGrantIds,
    canEnable,
    enable,
    enableStatus,
    reconnect,
    isEnabling,
    dismiss,
    acknowledge,
    isAcknowledging,
    revoke,
    isRevoking,
  } = useSignedMessagesNotice({
    address,
    composerEmpty,
    legacyNewDeviceAlerts: notices === null,
    signingRequired,
  });

  const pending = canShowDeviceAlerts
    ? notices?.find(
        (notice) =>
          notice.signing_grant_id !== null &&
          notice.signing_device_key !== null &&
          !localSigningKeys.includes(notice.signing_device_key.toLowerCase()) &&
          localGrantIds?.includes(notice.signing_grant_id) !== true
      )
    : undefined;
  if (pending) {
    return (
      <div className="tw-mb-2">
        <DeviceSecurityNotice
          key={deviceSecurityNoticeKey(pending)}
          notice={pending}
          onHandled={removeNotice}
        />
      </div>
    );
  }

  if (!model || (hideRenewal && model.kind === "renew")) {
    return null;
  }
  const isAlert = model.kind === "new-device";
  if (!isAlert && !canEnable) {
    return null;
  }
  // Here the wave takes no unsigned post: one plain line, no dismiss.
  const required = signingRequired && isSetupNotice(model);
  const copy = required
    ? {
        title: t(locale, "signedMessages.setup.notice"),
        body: null,
        action: t(locale, "signedMessages.setup.action"),
      }
    : getNoticeCopy(locale, model, canEnableEncryption);
  const iconClass = "tw-col-start-1 tw-row-start-1 tw-size-5 tw-shrink-0";
  const onAction = () => {
    if (model.kind === "new-device") {
      void revoke(model.grant);
      return;
    }
    if (
      model.kind === "enable" ||
      model.kind === "expired" ||
      model.kind === "restore"
    ) {
      openDeviceSetup(canEnableEncryption ? "both" : "posts");
      return;
    }
    enable("renew");
  };

  return (
    <section
      aria-labelledby={titleId}
      data-testid="signed-messages-notice"
      className={`tw-mb-2 tw-grid tw-grid-cols-[1.25rem_minmax(0,1fr)_auto] tw-items-center tw-gap-x-2 tw-gap-y-1 tw-rounded-lg tw-border tw-border-solid tw-px-2 tw-py-2 sm:tw-px-2.5 ${
        isAlert
          ? "tw-border-amber-500/25 tw-bg-amber-500/5"
          : "tw-border-white/10 tw-bg-iron-950"
      }`}
    >
      {isAlert ? (
        <ExclamationTriangleIcon
          aria-hidden="true"
          className={`${iconClass} tw-text-amber-300`}
        />
      ) : (
        <FontAwesomeIcon
          icon={faSignature}
          aria-hidden="true"
          className={`${iconClass} tw-text-iron-400`}
        />
      )}
      <div className="tw-contents">
        <p
          id={titleId}
          className={`tw-col-start-2 tw-row-start-1 tw-m-0 tw-min-w-0 tw-break-words tw-text-sm tw-font-semibold tw-text-iron-100 ${
            isAlert ? "tw-col-span-2 sm:tw-col-span-1" : ""
          }`}
        >
          {copy.title}
        </p>
        {copy.body && (
          <p className="tw-col-span-3 tw-col-start-1 tw-row-start-2 tw-m-0 tw-text-pretty tw-text-xs tw-leading-5 tw-text-iron-400 sm:tw-col-span-2 sm:tw-col-start-2">
            {copy.body}
          </p>
        )}
        {!isAlert && (
          <SignedMessagesEnableStatus
            status={enableStatus}
            onReconnect={reconnect}
            className="tw-col-span-2 tw-col-start-2 tw-mt-1"
          />
        )}
      </div>
      <div
        className={`tw-items-center tw-gap-1 ${
          isAlert
            ? "tw-col-span-2 tw-col-start-2 tw-row-start-2 tw-grid tw-w-fit tw-max-w-full tw-grid-cols-2 sm:tw-col-span-1 sm:tw-col-start-3 sm:tw-row-start-1"
            : "tw-col-start-3 tw-row-start-1 tw-flex tw-flex-wrap"
        }`}
      >
        {model.kind === "new-device" && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void acknowledge(model.grant)}
            loading={isAcknowledging}
            disabled={isRevoking}
          >
            {t(locale, "signedMessages.notice.newDevice.acknowledge")}
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          onClick={onAction}
          loading={isAlert ? isRevoking : isEnabling}
          disabled={isAlert && isAcknowledging}
        >
          {copy.action}
        </Button>
        {!isAlert && !required && (
          <IconButton
            type="button"
            onClick={dismiss}
            aria-label={t(locale, "signedMessages.notice.dismiss")}
            size={32}
            variant="ghost"
            shape="circle"
          >
            <XMarkIcon aria-hidden="true" className="tw-size-5" />
          </IconButton>
        )}
      </div>
    </section>
  );
}

/**
 * Whether this browser can't sign posts at all (no WebCrypto Ed25519), for
 * the wallet's own signed-in session. False until known.
 */
function useBrowserCannotSign(): boolean {
  const { isAuthenticated, activeProfileProxy } = useAuth();
  const { address } = useSeizeConnectContext();
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    isEd25519Supported()
      .then((result) => {
        if (active) setSupported(result);
      })
      .catch(() => {
        if (active) setSupported(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    supported === false &&
    isAuthenticated === true &&
    !activeProfileProxy &&
    !!address
  );
}

/** In a wave that needs this device's signature, on a browser that can't sign. */
function BrowserCannotSignNotice() {
  const locale = useBrowserLocale();
  if (!useBrowserCannotSign()) {
    return null;
  }
  return (
    <p
      role="status"
      data-testid="signed-messages-browser-unsupported"
      className="tw-mb-2 tw-flex tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-px-2 tw-py-2 tw-text-sm tw-font-semibold tw-text-iron-100 sm:tw-px-2.5"
    >
      <ExclamationTriangleIcon
        aria-hidden="true"
        className="tw-size-5 tw-shrink-0 tw-text-iron-400"
      />
      <span className="tw-min-w-0">
        {t(locale, "signedMessages.browserUnsupported.notice")}
      </span>
    </p>
  );
}

/**
 * One non-modal signed-messages notice near the wave composer. Nothing (not
 * even its hooks) runs while the feature flag is off.
 */
export default function SignedMessagesNotice(props: SignedMessagesNoticeProps) {
  if (!isSignedMessagesEnabled()) {
    return null;
  }
  return (
    <>
      {props.signingRequired && <BrowserCannotSignNotice />}
      <SignedMessagesNoticeContent {...props} />
    </>
  );
}
