import "@/i18n/namespaces/controls-feedback";
import { useId, useState, type ReactNode, type RefCallback } from "react";
import {
  BoltIcon,
  ChevronRightIcon,
  WalletIcon,
} from "@heroicons/react/24/outline";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { Tooltip } from "react-tooltip";
import DesktopWalletTransactionGate from "@/components/desktop/DesktopWalletTransactionGate";
import Button from "@/components/utils/button/Button";
import {
  SUBSCRIPTIONS_ADDRESS,
  SUBSCRIPTIONS_ADDRESS_ENS,
} from "@/constants/constants";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";
import { formatSubscriptionEth } from "./coverage/subscriptionCoverage.helpers";

interface SubscriptionTopUpActionProps {
  readonly actionRef: RefCallback<HTMLButtonElement>;
  readonly isConnected: boolean;
  readonly isSending: boolean;
  readonly selectedAmount: string | null;
  readonly onSubmit: () => void;
}

export default function SubscriptionTopUpAction({
  actionRef,
  isConnected,
  isSending,
  selectedAmount,
  onSubmit,
}: SubscriptionTopUpActionProps) {
  const locale = useBrowserLocale();
  const submitLabel = (
    <span
      lang={getMessageLocale(
        locale,
        selectedAmount === null
          ? "subscriptions.topUp.chooseAmount"
          : "subscriptions.topUp.submit"
      )}
    >
      {selectedAmount === null
        ? t(locale, "subscriptions.topUp.chooseAmount")
        : t(locale, "subscriptions.topUp.submit", {
            amount: formatSubscriptionEth(locale, selectedAmount),
          })}
    </span>
  );

  if (!isConnected) {
    return <ConnectForTopUp actionRef={actionRef} nextStep={submitLabel} />;
  }

  return (
    <>
      <DesktopWalletTransactionGate className="tw-mt-5" forwardable>
        <Button
          type="button"
          variant="primary"
          size="lg"
          ref={actionRef}
          loading={isSending}
          disabled={selectedAmount === null}
          onClick={onSubmit}
          fullWidth
          className="!tw-text-[15px] md:!tw-text-sm"
        >
          <BoltIcon className="tw-size-4" aria-hidden="true" />
          {submitLabel}
        </Button>
      </DesktopWalletTransactionGate>
      <div className="tw-mb-0 tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-1 tw-text-meta tw-font-normal tw-leading-5 tw-text-iron-500">
        {t(locale, "subscriptions.topUp.sendingTo")}{" "}
        <span className="tw-font-semibold tw-text-iron-300">
          {SUBSCRIPTIONS_ADDRESS_ENS}
        </span>
        <button
          type="button"
          data-tooltip-id="subscription-address"
          aria-describedby="subscription-address"
          className="tw-min-h-8 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-1 tw-text-meta tw-font-normal tw-text-iron-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
        >
          {formatAddress(SUBSCRIPTIONS_ADDRESS)}
        </button>
        <Tooltip
          id="subscription-address"
          openEvents={{ mouseover: true, focus: true, click: true }}
        >
          <span className="tw-text-meta tw-font-normal">
            {SUBSCRIPTIONS_ADDRESS}
          </span>
        </Tooltip>
      </div>
    </>
  );
}

// Keep launch state here so late results cannot affect a new wallet session.
function ConnectForTopUp({
  actionRef,
  nextStep,
}: {
  readonly actionRef: RefCallback<HTMLButtonElement>;
  readonly nextStep: ReactNode;
}) {
  const locale = useBrowserLocale();
  const nextStepId = useId();
  const { seizeConnectFresh, isWalletConnectionPending } =
    useSeizeConnectContext();
  const [launch, setLaunch] = useState<"idle" | "opening" | "failed">("idle");
  const connecting = launch === "opening" || isWalletConnectionPending;
  const connectKey = connecting
    ? "appSidebar.openingAccountConnection"
    : "appSidebar.connectWallet";

  async function connectWallet() {
    setLaunch("opening");
    try {
      await seizeConnectFresh();
      setLaunch("idle");
    } catch {
      setLaunch("failed");
    }
  }

  return (
    <DesktopWalletTransactionGate className="tw-mt-5" forwardable>
      <Button
        type="button"
        variant="primary"
        size="lg"
        ref={actionRef}
        aria-busy={connecting}
        aria-disabled={connecting}
        onClick={connecting ? undefined : () => void connectWallet()}
        aria-haspopup="dialog"
        aria-describedby={nextStepId}
        fullWidth
        className="!tw-text-[15px] aria-disabled:!tw-cursor-wait md:!tw-text-sm"
      >
        {!connecting && (
          <WalletIcon className="tw-size-4 tw-shrink-0" aria-hidden="true" />
        )}
        <span
          className="tw-min-w-0 tw-whitespace-normal [overflow-wrap:anywhere]"
          lang={getMessageLocale(locale, connectKey)}
        >
          {t(locale, connectKey)}
        </span>
      </Button>
      {launch === "failed" && (
        <p
          role="alert"
          lang={getMessageLocale(
            locale,
            "home.mintSubscriptions.connectFailed"
          )}
          className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-red"
        >
          {t(locale, "home.mintSubscriptions.connectFailed")}
        </p>
      )}
      <p
        id={nextStepId}
        className="tw-mb-0 tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-2 tw-text-center tw-text-sm tw-leading-5 tw-text-iron-400 [overflow-wrap:anywhere]"
      >
        <span lang={getMessageLocale(locale, "common.nextStep")}>
          {t(locale, "common.nextStep")}
        </span>
        <ChevronRightIcon
          aria-hidden="true"
          className="tw-size-3 tw-shrink-0 rtl:tw-rotate-180"
        />
        <span className="tw-tabular-nums tw-text-iron-300">{nextStep}</span>
      </p>
    </DesktopWalletTransactionGate>
  );
}
