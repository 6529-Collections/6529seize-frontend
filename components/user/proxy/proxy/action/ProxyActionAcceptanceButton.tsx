"use client";

import { createPortal } from "react-dom";
import { FocusTrap } from "focus-trap-react";
import { useContext, useRef, useState } from "react";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMutation } from "@tanstack/react-query";
import type { AcceptActionRequest } from "@/generated/models/AcceptActionRequest";
import { AcceptActionRequestActionEnum } from "@/generated/models/AcceptActionRequest";
import { commonApiPost } from "@/services/api/common-api";
import Button from "@/components/utils/button/Button";
import {
  haveSeenProfileProxyActionAcceptanceModal,
  setSeenProfileProxyActionAcceptanceModal,
} from "@/helpers/profile-proxy.helpers";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import HeaderProxyNewModal from "@/components/header/proxy/HeaderProxyNewModal";
import CommonAnimationWrapper from "@/components/utils/animation/CommonAnimationWrapper";
import CommonAnimationOpacity from "@/components/utils/animation/CommonAnimationOpacity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";

const SOFT_ROSE_ACTION_CLASSES =
  "[&]:tw-border-transparent [&]:tw-bg-red/[0.14] desktop-hover:hover:[&]:tw-border-transparent desktop-hover:hover:[&]:tw-bg-red/20 active:[&]:tw-border-transparent active:[&]:tw-bg-red/20";

export default function ProxyActionAcceptanceButton({
  action,
  profile,
  profileProxy,
}: {
  readonly action: ApiProfileProxyAction;
  readonly profile: ApiIdentity;
  readonly profileProxy: ApiProfileProxy;
}) {
  const { setToast, connectedProfile, requestAuth } = useContext(AuthContext);
  const locale = useBrowserLocale();
  const { onProfileProxyModify } = useContext(ReactQueryWrapperContext);
  const getPossibleActions = (): AcceptActionRequestActionEnum[] => {
    if (!connectedProfile?.id) {
      return [];
    }

    if (connectedProfile.id !== profile.id) {
      return [];
    }

    if (connectedProfile.id === profileProxy.created_by.id) {
      if (action.revoked_at) {
        return [AcceptActionRequestActionEnum.Restore];
      }
      return [AcceptActionRequestActionEnum.Revoke];
    }

    if (connectedProfile.id === profileProxy.granted_to.id) {
      if (!action.accepted_at && !action.rejected_at) {
        return [
          AcceptActionRequestActionEnum.Accept,
          AcceptActionRequestActionEnum.Reject,
        ];
      } else if (action.accepted_at) {
        return [AcceptActionRequestActionEnum.Reject];
      } else if (action.rejected_at) {
        return [AcceptActionRequestActionEnum.Accept];
      }
    }
    return [];
  };

  const possibleActions = getPossibleActions();

  const acceptButton = useRef<HTMLButtonElement>(null);
  const rejectButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showAcceptanceModal, setShowAcceptanceModal] = useState(false);

  const onAcceptanceModalClose = (setAsDontShowAgain: boolean) => {
    setShowAcceptanceModal(false);
    if (setAsDontShowAgain && connectedProfile?.id) {
      setSeenProfileProxyActionAcceptanceModal({
        profileId: connectedProfile.id,
      });
    }
  };

  const onSuccessFullProxyAcceptance = () => {
    if (!connectedProfile?.id) {
      return;
    }
    const haveSeenModal = haveSeenProfileProxyActionAcceptanceModal({
      profileId: connectedProfile.id,
    });
    if (haveSeenModal) {
      return;
    }
    setShowAcceptanceModal(true);
  };

  const profileProxyAcceptanceMutation = useMutation({
    mutationFn: async (body: AcceptActionRequest) => {
      return await commonApiPost<AcceptActionRequest, ApiProfileProxyAction>({
        endpoint: `proxies/${profileProxy.id}/actions/${action.id}/acceptance`,
        body,
      });
    },
    onSuccess: (_, variables) => {
      onProfileProxyModify({
        profileProxyId: profileProxy.id,
      });
      setToast({
        message: t(locale, "profileProxy.statusUpdated"),
        type: "success",
      });
      if (variables.action === AcceptActionRequestActionEnum.Accept) {
        onSuccessFullProxyAcceptance();
      }
    },
    onError: (error) => {
      setToast({
        type: "error",
        title: t(locale, "profileProxy.updateActionFailed"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    },
    onSettled: () => {
      setSubmitting(false);
    },
  });

  const onSubmit = async (actionType: AcceptActionRequestActionEnum) => {
    setSubmitting(true);
    const { success } = await requestAuth();
    if (!success) {
      setSubmitting(false);
      return;
    }

    await profileProxyAcceptanceMutation.mutateAsync({ action: actionType });
  };

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 @2xl/proxy:tw-justify-end">
        {possibleActions.includes(AcceptActionRequestActionEnum.Reject) && (
          <Button
            variant="destructiveOutline"
            size="sm"
            className={SOFT_ROSE_ACTION_CLASSES}
            ref={rejectButton}
            onClick={() => onSubmit(AcceptActionRequestActionEnum.Reject)}
            loading={submitting}
          >
            {t(locale, "user.proxy.reject")}
          </Button>
        )}
        {possibleActions.includes(AcceptActionRequestActionEnum.Revoke) && (
          <Button
            variant="destructiveOutline"
            size="sm"
            className={SOFT_ROSE_ACTION_CLASSES}
            onClick={() => onSubmit(AcceptActionRequestActionEnum.Revoke)}
            loading={submitting}
          >
            {t(locale, "user.proxy.revoke")}
          </Button>
        )}
        {possibleActions.includes(AcceptActionRequestActionEnum.Restore) && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onSubmit(AcceptActionRequestActionEnum.Restore)}
            loading={submitting}
          >
            {t(locale, "user.proxy.restore")}
          </Button>
        )}
        {possibleActions.includes(AcceptActionRequestActionEnum.Accept) && (
          <Button
            ref={acceptButton}
            variant="success"
            size="sm"
            onClick={() => onSubmit(AcceptActionRequestActionEnum.Accept)}
            loading={submitting}
          >
            {t(locale, "user.proxy.accept")}
          </Button>
        )}
      </div>
      {typeof document !== "undefined" &&
        createPortal(
          <CommonAnimationWrapper mode="sync" initial={true}>
            {showAcceptanceModal && !!connectedProfile && (
              <CommonAnimationOpacity
                key="modal"
                elementClasses="tailwind-scope tw-fixed tw-inset-0 tw-z-[1050]"
                onClicked={(e) => e.stopPropagation()}
              >
                <FocusTrap
                  focusTrapOptions={{
                    escapeDeactivates: false,
                    isolateSubtrees: true,
                    fallbackFocus: () => dialog.current!,
                    // A refreshed action can replace Accept with Reject.
                    setReturnFocus: () =>
                      acceptButton.current ?? rejectButton.current ?? false,
                  }}
                >
                  <div
                    ref={dialog}
                    role="dialog"
                    aria-modal="true"
                    aria-label={t(
                      locale,
                      "profileProxy.congratulationsMessage"
                    )}
                    className="tw-absolute tw-inset-0"
                    tabIndex={-1}
                  >
                    <HeaderProxyNewModal
                      onClose={onAcceptanceModalClose}
                      connectedProfile={connectedProfile}
                      proxyGrantor={profileProxy.created_by}
                    />
                  </div>
                </FocusTrap>
              </CommonAnimationOpacity>
            )}
          </CommonAnimationWrapper>,
          document.body
        )}
    </>
  );
}
