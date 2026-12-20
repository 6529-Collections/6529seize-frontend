"use client";

import { useContext, useState } from "react";
import CommonInput from "@/components/utils/input/CommonInput";
import { NUMBER_INPUT_WITHOUT_SPIN_BUTTONS } from "@/components/utils/input/number-input-styles";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMutation } from "@tanstack/react-query";
import { commonApiPut } from "@/services/api/common-api";
import { getToastErrorDetails } from "@/helpers/toast.helpers";

import Button from "@/components/utils/button/Button";
import type { ApiUpdateProxyActionRequest } from "@/generated/models/ApiUpdateProxyActionRequest";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";

export default function ProfileProxyCreditEdit({
  profileProxy,
  profileProxyAction,
  setViewMode,
  sheet,
}: {
  readonly profileProxy: ApiProfileProxy;
  readonly profileProxyAction: ApiProfileProxyAction;
  readonly setViewMode: () => void;
  readonly sheet?:
    | {
        readonly isOpen: boolean;
        readonly onAfterLeave: () => void;
      }
    | undefined;
}) {
  const { requestAuth, setToast } = useContext(AuthContext);
  const locale = useBrowserLocale();
  const { onProfileProxyModify } = useContext(ReactQueryWrapperContext);
  const [creditAmount, setCreditAmount] = useState<number>(
    profileProxyAction.credit_amount ?? 0
  );

  const isChangedAndValid =
    profileProxyAction.credit_amount !== creditAmount && creditAmount > 0;

  const [submitting, setSubmitting] = useState(false);
  const profileProxyActionCreditMutation = useMutation({
    mutationFn: async (body: ApiUpdateProxyActionRequest) => {
      return await commonApiPut<
        ApiUpdateProxyActionRequest,
        ApiProfileProxyAction
      >({
        endpoint: `proxies/${profileProxy.id}/actions/${profileProxyAction.id}`,
        body,
      });
    },
    onSuccess: () => {
      onProfileProxyModify({
        profileProxyId: profileProxy.id,
      });
      setToast({
        message: t(locale, "profileProxy.creditUpdated"),
        type: "success",
      });
      setViewMode();
    },
    onError: (error) => {
      setToast({
        type: "error",
        title: t(locale, "profileProxy.updateCreditFailed"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    },
  });

  const onSubmit = async () => {
    setSubmitting(true);
    try {
      const { success } = await requestAuth();
      if (!success) return;
      await profileProxyActionCreditMutation.mutateAsync({
        credit_amount: creditAmount,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const actionName = t(
    locale,
    `user.proxy.action.${profileProxyAction.action_type}`
  );
  const creditAmountLabel = t(locale, "user.proxy.creditAmount");
  const input = (
    <CommonInput
      value={creditAmount.toString()}
      inputType="number"
      onChange={(newV) => setCreditAmount(parseInt(newV ?? "0"))}
      placeholder={creditAmountLabel}
      theme={sheet ? "dark" : "light"}
      size={sheet ? "md" : "sm"}
    />
  );
  const buttonClassName = sheet
    ? "tw-h-11 tw-w-full"
    : "tw-w-full sm:tw-w-auto";
  const buttons = (
    <div
      className={
        sheet
          ? "tw-mt-4 tw-grid tw-grid-cols-2 tw-gap-3"
          : "tw-mt-4 tw-grid tw-grid-cols-2 tw-gap-3 sm:tw-mt-0 sm:tw-flex sm:tw-justify-start"
      }
    >
      <Button
        variant="secondary"
        size={sheet ? "md" : "sm"}
        onClick={setViewMode}
        disabled={submitting}
        className={buttonClassName}
      >
        {t(locale, "user.proxy.cancel")}
      </Button>
      <Button
        variant="primary"
        size={sheet ? "md" : "sm"}
        onClick={onSubmit}
        disabled={submitting || !isChangedAndValid}
        loading={submitting}
        className={buttonClassName}
      >
        {t(locale, "user.proxy.update")}
      </Button>
    </div>
  );

  if (sheet) {
    return (
      <MobileWrapperDialog
        isOpen={sheet.isOpen}
        title={actionName}
        onClose={setViewMode}
        onAfterLeave={sheet.onAfterLeave}
        showCloseButton={false}
        showHeaderDivider={false}
        headerClassName="tw-flex tw-min-h-10 tw-flex-col tw-justify-center"
        busy={submitting}
      >
        <div className="tw-px-4 supports-[-webkit-touch-callout:none]:[[data-mobile-dialog-keyboard-visible=true]_&]:tw-pb-14">
          <div className="tw-flex tw-min-h-[52px] tw-items-center tw-justify-between tw-gap-4">
            <span className="tw-text-[15px] tw-font-medium tw-text-iron-100">
              {creditAmountLabel}
            </span>
            <div
              className={`tw-w-36 [&_input]:tw-text-right ${NUMBER_INPUT_WITHOUT_SPIN_BUTTONS}`}
            >
              {input}
            </div>
          </div>
          {buttons}
        </div>
      </MobileWrapperDialog>
    );
  }

  return (
    <div className="tw-mx-4 tw-my-3 tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-ring-1 tw-ring-inset tw-ring-white/[0.08] md:tw-mx-5 md:tw-px-4 md:tw-py-3.5">
      <p className="tw-m-0 tw-mb-3 tw-text-[15px] tw-font-medium tw-leading-[22px] tw-text-iron-50">
        {actionName}
      </p>
      <div className="tw-items-center tw-gap-x-3 tw-px-0 lg:tw-flex">
        <div className="tw-flex tw-w-full tw-flex-col tw-justify-between tw-gap-x-3 sm:tw-flex-row sm:tw-items-center">
          <div
            className={`tw-w-full sm:tw-w-40 ${NUMBER_INPUT_WITHOUT_SPIN_BUTTONS}`}
          >
            {input}
          </div>
          {buttons}
        </div>
      </div>
    </div>
  );
}
