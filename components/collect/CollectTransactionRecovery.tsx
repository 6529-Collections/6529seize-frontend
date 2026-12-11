"use client";

import CommonInput from "@/components/utils/input/CommonInput";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/collect-forwarding";
import { t } from "@/i18n/messages";
import { useId, useRef, useState } from "react";
import type { ForwardedSendCheck } from "./market-forwarded-send";

const CHECK_MESSAGES = {
  tooEarly: "collectForwarding.checkNothingSent.tooEarly",
  sent: "collectForwarding.checkNothingSent.sent",
  unavailable: "collectForwarding.checkNothingSent.unavailable",
  lateUnmatched: "collectForwarding.checkNothingSent.lateUnmatched",
  none: "collectForwarding.checkNothingSent.none",
} as const;

export default function CollectTransactionRecovery({
  disabled,
  onRecover,
  onCheckNothingSent,
}: {
  readonly disabled: boolean;
  readonly onRecover: (hash: string) => Promise<void>;
  /** 6529 Desktop's browser forwarding: check whether the wallet sent nothing. */
  readonly onCheckNothingSent?: (() => Promise<ForwardedSendCheck>) | undefined;
}) {
  const locale = useBrowserLocale();
  const id = useId();
  const [hash, setHash] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [walletIsClear, setWalletIsClear] = useState(false);
  const [checkResult, setCheckResult] = useState<
    keyof typeof CHECK_MESSAGES | null
  >(null);
  const inFlight = useRef(false);
  const checkNothingSent = async () => {
    if (!onCheckNothingSent || disabled || !walletIsClear || inFlight.current)
      return;
    inFlight.current = true;
    setChecking(true);
    setCheckResult(null);
    try {
      const result = await onCheckNothingSent();
      setCheckResult(result === "released" ? null : result);
    } finally {
      inFlight.current = false;
      setChecking(false);
    }
  };
  const recover = async () => {
    if (disabled || inFlight.current) return;
    const value = hash.trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(value)) {
      setInvalid(true);
      return;
    }
    inFlight.current = true;
    setPending(true);
    setFailed(false);
    try {
      await onRecover(value);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };
  return (
    <form
      className="tw-space-y-3 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void recover();
      }}
    >
      <p
        id={`${id}-description`}
        className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300"
      >
        {t(locale, "collect.trade.broadcastUnknown")}
      </p>
      <div className="tw-min-w-0 tw-space-y-2">
        <label
          htmlFor={`${id}-hash`}
          className="tw-block tw-text-sm tw-text-iron-200"
        >
          {t(locale, "collect.trade.recoveryHash")}
        </label>
        <CommonInput
          id={`${id}-hash`}
          inputType="text"
          theme="dark"
          size="md"
          autoComplete="off"
          spellCheck={false}
          maxLength={66}
          disabled={disabled || pending}
          value={hash}
          onChange={(value) => {
            setHash(value ?? "");
            setInvalid(false);
          }}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : `${id}-description`}
          className="tw-font-mono"
        />
      </div>
      {invalid && (
        <p
          id={`${id}-error`}
          role="alert"
          className="tw-m-0 tw-text-sm tw-text-iron-300"
        >
          {t(locale, "collect.trade.recoveryHashInvalid")}
        </p>
      )}
      {failed && (
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "collect.trade.recoveryCheckFailed")}
        </p>
      )}
      <Button
        type="submit"
        variant="secondary"
        fullWidth
        disabled={disabled}
        loading={pending}
      >
        {t(locale, "collect.trade.recoverHash")}
      </Button>
      {onCheckNothingSent && (
        <>
          <label
            htmlFor={`${id}-clear`}
            className="tw-flex tw-min-h-11 tw-items-center tw-gap-2 tw-text-sm tw-text-iron-200"
          >
            <input
              id={`${id}-clear`}
              type="checkbox"
              checked={walletIsClear}
              onChange={(event) => setWalletIsClear(event.target.checked)}
              className="tw-size-5"
            />
            {t(locale, "collectForwarding.checkNothingSent.confirm")}
          </label>
          <Button
            type="button"
            variant="secondary"
            fullWidth
            disabled={disabled || pending || !walletIsClear}
            loading={checking}
            onClick={() => {
              void checkNothingSent();
            }}
          >
            {t(locale, "collectForwarding.checkNothingSent")}
          </Button>
          {checkResult !== null && (
            <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
              {t(locale, CHECK_MESSAGES[checkResult])}
            </p>
          )}
        </>
      )}
    </form>
  );
}
