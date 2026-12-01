"use client";

import { useAuth } from "@/components/auth/Auth";
import Button from "@/components/utils/button/Button";
import { useEnableSignedMessages } from "@/hooks/device-signing/useEnableSignedMessages";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  resolveSetupRequests,
  resolveSigningDecision,
  type PendingSigningDecision,
  type SigningFailureReason,
} from "@/lib/device-signing/signing-decision";
import {
  Description,
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useCallback, useRef } from "react";
import SignedMessagesEnableStatus from "./SignedMessagesEnableStatus";

const SETUP_REQUIRED: SigningFailureReason = "setup-required";

/** A write its wave needs signed by this device, with nothing to sign it yet. */
export const isSetupReason = (reason: SigningFailureReason): boolean =>
  reason === SETUP_REQUIRED || reason === "browser-unsupported";

const getCopy = (
  locale: SupportedLocale,
  request: PendingSigningDecision,
  compact: boolean
): { readonly title: string; readonly body: string } =>
  request.reason === SETUP_REQUIRED
    ? {
        title: t(locale, "signedMessages.setup.title"),
        body: t(
          locale,
          compact
            ? "signedMessages.setup.bodyShort"
            : "signedMessages.setup.body"
        ),
      }
    : {
        title: t(locale, "signedMessages.browserUnsupported.title"),
        body: t(locale, "signedMessages.browserUnsupported.body"),
      };

/**
 * "Sign in again on this device", for a write its wave needs signed. It runs
 * the same flow as the composer notice, which connects or reconnects the
 * wallet and switches network when needed; once signed in, every write
 * waiting on this prompt is signed. The prompt steps aside while a wallet
 * dialog on this device is open, and stays while a phone wallet is asked.
 * "Not now", Escape or the backdrop leave the write unsent and say plainly
 * what posting here takes. A browser without Ed25519 is told so and can
 * only close the prompt.
 */
export default function SigningSetupPrompt({
  locale,
  request,
}: {
  readonly locale: SupportedLocale;
  readonly request: PendingSigningDecision;
}) {
  const { setToast } = useAuth();
  const onEnabled = useCallback(() => resolveSetupRequests("retry"), []);
  const { canEnable, enable, isEnabling, reconnect, status } =
    useEnableSignedMessages({ onEnabled });
  const unsupported = request.reason !== SETUP_REQUIRED;
  const compact = request.action === "delete" || request.action === "react";
  const copy = getCopy(locale, request, compact);
  const dialogRef = useRef<HTMLDivElement>(null);
  // A browser wallet, the connect dialog and a network switch ask in their
  // own windows, so the prompt steps aside. A wallet app on a phone asks
  // there: the prompt stays to say so, with Reconnect if it stops answering.
  const remoteWalletAsked =
    status?.kind === "stalled" ||
    ((status?.kind === "waiting" || status?.kind === "slow") && status.remote);
  const open = !isEnabling || remoteWalletAsked;
  const decline = () => {
    resolveSigningDecision(request.id, "cancel");
    if (unsupported) {
      return;
    }
    setToast({
      type: "info",
      message: t(
        locale,
        request.action === "post"
          ? "signedMessages.setup.declined.post"
          : "signedMessages.setup.declined.other"
      ),
    });
  };
  useAndroidBackLayer(open, dialogRef, decline);
  const size = compact ? "sm" : "md";
  return (
    <Dialog
      ref={dialogRef}
      open={open}
      role="alertdialog"
      onClose={decline}
      // Above every dialog a signed write can start from, as the other
      // signing prompts.
      className="tailwind-scope tw-relative tw-z-[1000002]"
    >
      <DialogBackdrop
        className={`tw-fixed tw-inset-0 ${compact ? "tw-bg-iron-950/40" : "tw-bg-iron-950/80"}`}
      />
      <div className="tw-fixed tw-inset-0 tw-overflow-y-auto tw-p-4">
        <div
          className={`tw-flex tw-min-h-full tw-justify-center ${compact ? "tw-items-end" : "tw-items-end sm:tw-items-center"}`}
        >
          <DialogPanel
            className={`tw-w-full tw-rounded-xl tw-border tw-border-solid tw-shadow-2xl ${
              compact
                ? "tw-max-w-sm tw-border-iron-700 tw-bg-iron-900 tw-p-4"
                : "tw-max-w-md tw-border-iron-800 tw-bg-iron-950 tw-p-5 sm:tw-p-6"
            }`}
          >
            <DialogTitle
              className={`tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-semibold tw-text-iron-50 ${compact ? "tw-text-sm" : "tw-text-lg"}`}
            >
              <ExclamationTriangleIcon
                aria-hidden="true"
                className={`tw-flex-shrink-0 tw-text-iron-300 ${compact ? "tw-size-4" : "tw-size-5"}`}
              />
              <span>{copy.title}</span>
            </DialogTitle>
            <Description
              className={`tw-mb-0 tw-text-sm tw-text-iron-300 ${compact ? "tw-mt-1" : "tw-mt-2"}`}
            >
              {copy.body}
            </Description>
            {!unsupported && (
              <SignedMessagesEnableStatus
                status={status}
                onReconnect={reconnect}
                className="tw-mt-2"
              />
            )}
            <div
              className={`tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-2 ${compact ? "tw-mt-3" : "tw-mt-5"}`}
            >
              {unsupported ? (
                <Button
                  size={size}
                  variant="primary"
                  data-autofocus
                  onClick={decline}
                >
                  {t(locale, "signedMessages.browserUnsupported.close")}
                </Button>
              ) : (
                <>
                  <Button
                    size={size}
                    variant="secondary"
                    data-autofocus={canEnable ? undefined : true}
                    onClick={decline}
                  >
                    {t(locale, "signedMessages.setup.notNow")}
                  </Button>
                  {canEnable && (
                    <Button
                      size={size}
                      variant="primary"
                      data-autofocus
                      loading={isEnabling}
                      onClick={() => enable("signing-setup")}
                    >
                      {t(locale, "signedMessages.setup.action")}
                    </Button>
                  )}
                </>
              )}
            </div>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
