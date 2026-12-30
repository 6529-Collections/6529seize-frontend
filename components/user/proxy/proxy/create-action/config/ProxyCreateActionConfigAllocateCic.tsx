"use client";

import { LABEL, INPUT } from "@/components/user/proxy/proxyStyles";
import { useEffect, useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import type { CreateProxyAllocateCicAction } from "@/entities/IProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import CommonInput from "@/components/utils/input/CommonInput";
import { NUMBER_INPUT_WITHOUT_SPIN_BUTTONS } from "@/components/utils/input/number-input-styles";
import Button from "@/components/utils/button/Button";
import {
  PROXY_CREATE_CONFIG_BUTTON,
  PROXY_CREATE_CONFIG_BUTTONS,
  PROXY_CREATE_CONFIG_ROW,
} from "./proxyCreateConfigStyles";

export default function ProxyCreateActionConfigAllocateCic({
  endTime,
  submitting,
  onSubmit,
  onCancel,
}: {
  readonly endTime: number | null;
  readonly submitting: boolean;
  readonly onSubmit: (action: CreateProxyAllocateCicAction) => void;
  readonly onCancel: () => void;
}) {
  const locale = useBrowserLocale();
  const [creditAmount, setCreditAmount] = useState<number>(0);

  const handleSubmit = () =>
    onSubmit({
      action_type: ApiProfileProxyActionType.AllocateCic,
      end_time: endTime,
      credit_amount: creditAmount,
    });

  const [disabled, setDisabled] = useState(true);
  useEffect(() => setDisabled(creditAmount <= 0), [creditAmount]);

  return (
    <>
      <div className={`${PROXY_CREATE_CONFIG_ROW} tw-min-h-14 tw-py-2`}>
        <span className={`${LABEL} !tw-mb-0`}>
          {t(locale, "user.proxy.creditAmount")}
        </span>
        <div
          className={`tw-w-36 [&_input]:tw-text-right ${NUMBER_INPUT_WITHOUT_SPIN_BUTTONS}`}
        >
          <CommonInput
            className={INPUT}
            value={creditAmount.toString()}
            inputType="number"
            onChange={(newV) => setCreditAmount(parseInt(newV ?? "0"))}
            placeholder={t(locale, "user.proxy.creditAmount")}
            theme="dark"
          />
        </div>
      </div>
      <div className={PROXY_CREATE_CONFIG_BUTTONS}>
        <Button
          variant="secondary"
          size="md"
          onClick={onCancel}
          disabled={submitting}
          fullWidth
          className={PROXY_CREATE_CONFIG_BUTTON}
        >
          {t(locale, "user.proxy.cancel")}
        </Button>
        <Button
          variant="primary"
          size="md"
          disabled={disabled}
          loading={submitting}
          onClick={handleSubmit}
          fullWidth
          className={PROXY_CREATE_CONFIG_BUTTON}
        >
          {t(locale, "user.proxy.save")}
        </Button>
      </div>
    </>
  );
}
