"use client";

import "@/i18n/namespaces/provenance-wizard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { Address } from "viem";
import {
  BUTTON,
  LABEL,
  MONO,
  PRIMARY,
  SMALL,
} from "@/app/provenance/_components/ui";
import type { ChosenNetwork } from "./model";
import { Message, StepCard, type Async, type StepState } from "./parts";

export default function WalletStep({
  state,
  network,
  address,
  walletChain,
  onConnect,
  onSwitch,
  onCheck,
}: Readonly<{
  state: StepState;
  network: ChosenNetwork | null;
  address: Address | undefined;
  walletChain: Async<number>;
  onConnect: () => void;
  onSwitch: () => void;
  onCheck: () => void;
}>) {
  const locale = useBrowserLocale();
  const name = network?.name ?? "";
  const onChain =
    walletChain.status === "done" && walletChain.value === network?.chainId;
  return (
    <StepCard
      id="wallet"
      number={2}
      heading={t(locale, "provenance.wizard.wallet.heading")}
      state={state}
    >
      <p className={SMALL}>{t(locale, "provenance.wizard.wallet.body")}</p>
      {address === undefined ? (
        <div>
          <button type="button" className={PRIMARY} onClick={onConnect}>
            {t(locale, "provenance.wizard.wallet.connect")}
          </button>
        </div>
      ) : (
        <div className="tw-flex tw-flex-col tw-gap-1">
          <span className={LABEL}>
            {t(locale, "provenance.wizard.wallet.connected")}
          </span>
          <span className={MONO}>{address}</span>
        </div>
      )}
      {address === undefined || network === null ? null : (
        <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-3">
          {walletChain.status === "busy" ? (
            <Message tone="notice">
              {t(locale, "provenance.wizard.checking")}
            </Message>
          ) : null}
          {walletChain.status === "error" ? (
            <Message tone="stop">{walletChain.message}</Message>
          ) : null}
          {walletChain.status === "done" && onChain ? (
            <Message tone="success">
              {t(locale, "provenance.wizard.wallet.onChain", { network: name })}
            </Message>
          ) : null}
          {walletChain.status === "done" && !onChain ? (
            <Message tone="caution">
              {t(locale, "provenance.wizard.wallet.offChain", {
                actual: walletChain.value,
                network: name,
              })}
            </Message>
          ) : null}
          {onChain ? null : (
            <div className="tw-flex tw-flex-wrap tw-gap-3">
              <button
                type="button"
                className={PRIMARY}
                disabled={walletChain.status === "busy"}
                onClick={onSwitch}
              >
                {t(locale, "provenance.wizard.wallet.switch", {
                  network: name,
                })}
              </button>
              <button
                type="button"
                className={BUTTON}
                disabled={walletChain.status === "busy"}
                onClick={onCheck}
              >
                {t(locale, "provenance.wizard.retry")}
              </button>
            </div>
          )}
        </div>
      )}
    </StepCard>
  );
}
