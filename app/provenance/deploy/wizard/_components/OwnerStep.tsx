"use client";

import "@/i18n/namespaces/provenance-wizard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useId } from "react";
import type { Address } from "viem";
import type { OwnerCheck } from "@/lib/provenance-deploy/checks";
import {
  BUTTON,
  HINT,
  INPUT,
  LABEL,
  LINK,
  MONO,
  PRIMARY,
  SMALL,
} from "@/app/provenance/_components/ui";
import type { ChosenNetwork } from "./model";
import { Message, StepCard, type Async, type StepState } from "./parts";

const SAFE_APP_URL = "https://app.safe.global/new-safe/create";

function OwnerResult({
  check,
  network,
  contractAck,
  onContractAck,
}: Readonly<{
  check: Async<OwnerCheck>;
  network: ChosenNetwork;
  contractAck: boolean;
  onContractAck: (value: boolean) => void;
}>) {
  const locale = useBrowserLocale();
  if (check.status === "busy")
    return (
      <Message tone="notice">{t(locale, "provenance.wizard.checking")}</Message>
    );
  if (check.status === "error")
    return <Message tone="stop">{check.message}</Message>;
  if (check.status !== "done") return null;
  const owner = check.value;
  if (owner.kind === "safe") {
    return (
      <>
        <Message tone="success">
          {t(locale, "provenance.wizard.owner.isSafe", {
            network: network.name,
            threshold: owner.threshold,
            count: owner.owners.length,
          })}
        </Message>
        <div className="tw-flex tw-flex-col tw-gap-1">
          <span className={LABEL}>
            {t(locale, "provenance.wizard.owner.signers")}
          </span>
          <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0">
            {owner.owners.map((signer) => (
              <li key={signer} className={MONO}>
                {signer}
              </li>
            ))}
          </ul>
        </div>
        {owner.threshold === 1 ? (
          <Message tone="caution">
            {t(locale, "provenance.wizard.owner.singleSigner")}
          </Message>
        ) : null}
      </>
    );
  }
  if (owner.kind === "wallet") {
    return network.testnet ? (
      <Message tone="caution">
        {t(locale, "provenance.wizard.owner.walletTest")}
      </Message>
    ) : (
      <Message tone="stop">
        {t(locale, "provenance.wizard.owner.walletReal", {
          network: network.name,
        })}
      </Message>
    );
  }
  return (
    <>
      <Message tone="caution">
        {t(locale, "provenance.wizard.owner.contract")}
      </Message>
      <label className="tw-flex tw-items-start tw-gap-3 tw-text-sm tw-text-iron-100">
        <input
          type="checkbox"
          className="tw-mt-1 tw-size-4"
          checked={contractAck}
          onChange={(event) => onContractAck(event.target.checked)}
        />
        {t(locale, "provenance.wizard.owner.contractAck")}
      </label>
    </>
  );
}

export default function OwnerStep({
  state,
  network,
  wallet,
  ownerText,
  inputError,
  check,
  contractAck,
  onOwner,
  onUseWallet,
  onCheck,
  onContractAck,
}: Readonly<{
  state: StepState;
  network: ChosenNetwork | null;
  wallet: Address | undefined;
  ownerText: string;
  inputError: string | null;
  check: Async<OwnerCheck>;
  contractAck: boolean;
  onOwner: (text: string) => void;
  onUseWallet: () => void;
  onCheck: () => void;
  onContractAck: (value: boolean) => void;
}>) {
  const locale = useBrowserLocale();
  const id = useId();
  return (
    <StepCard
      id="owner"
      number={3}
      heading={t(locale, "provenance.wizard.owner.heading")}
      state={state}
    >
      <p className={SMALL}>{t(locale, "provenance.wizard.owner.body")}</p>
      <p className={SMALL}>
        {t(locale, "provenance.wizard.owner.safe")}{" "}
        <a
          href={SAFE_APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          {t(locale, "provenance.wizard.owner.createSafe")}
        </a>
      </p>
      <div className="tw-flex tw-flex-col tw-gap-1">
        <label htmlFor={`${id}-owner`} className={LABEL}>
          {t(locale, "provenance.wizard.owner.address")}
        </label>
        <input
          id={`${id}-owner`}
          className={`${INPUT} tw-font-mono`}
          autoComplete="off"
          spellCheck={false}
          placeholder="0x…"
          value={ownerText}
          onChange={(event) => onOwner(event.target.value)}
          aria-describedby={`${id}-owner-hint`}
          aria-invalid={inputError === null ? undefined : true}
        />
        <p id={`${id}-owner-hint`} className={HINT}>
          {inputError ??
            t(locale, "provenance.wizard.owner.addressHint", {
              network: network?.name ?? "",
            })}
        </p>
      </div>
      <div className="tw-flex tw-flex-wrap tw-gap-3">
        <button
          type="button"
          className={PRIMARY}
          disabled={
            ownerText.trim() === "" ||
            inputError !== null ||
            check.status === "busy"
          }
          onClick={onCheck}
        >
          {t(locale, "provenance.wizard.owner.check")}
        </button>
        {network?.testnet === true && wallet !== undefined ? (
          <button type="button" className={BUTTON} onClick={onUseWallet}>
            {t(locale, "provenance.wizard.owner.useWallet")}
          </button>
        ) : null}
      </div>
      <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-3">
        {network === null ? null : (
          <OwnerResult
            check={check}
            network={network}
            contractAck={contractAck}
            onContractAck={onContractAck}
          />
        )}
      </div>
    </StepCard>
  );
}
