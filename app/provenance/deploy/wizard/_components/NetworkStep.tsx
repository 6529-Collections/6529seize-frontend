"use client";

import "@/i18n/namespaces/provenance-wizard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useId } from "react";
import type { NetworkCheck } from "@/lib/provenance-deploy/checks";
import { CREATE2_DEPLOYER } from "@/lib/provenance-deploy/create2";
import { NETWORK_PRESETS } from "@/lib/provenance-site/networks";
import {
  HINT,
  INPUT,
  LABEL,
  PRIMARY,
  SMALL,
} from "@/app/provenance/_components/ui";
import type { ChosenNetwork, NetworkChoice, Resolved } from "./model";
import { Message, StepCard, type Async, type StepState } from "./parts";

const TEST = NETWORK_PRESETS.filter((preset) => preset.testnet);
const REAL = NETWORK_PRESETS.filter((preset) => !preset.testnet);

function Choice({
  name,
  value,
  checked,
  label,
  detail,
  onPick,
}: Readonly<{
  name: string;
  value: string;
  checked: boolean;
  label: string;
  detail?: string | undefined;
  onPick: () => void;
}>) {
  return (
    <label className="tw-flex tw-min-h-10 tw-cursor-pointer tw-items-start tw-gap-3 tw-rounded-lg tw-px-2 tw-py-2 hover:tw-bg-iron-900">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onPick}
        className="tw-mt-1 tw-size-4"
      />
      <span className="tw-flex tw-flex-col">
        <span className="tw-text-sm tw-font-medium tw-text-iron-50">
          {label}
        </span>
        {detail === undefined ? null : (
          <span className="tw-text-xs tw-text-iron-400">{detail}</span>
        )}
      </span>
    </label>
  );
}

function CheckResult({
  check,
  network,
}: Readonly<{ check: Async<NetworkCheck>; network: ChosenNetwork | null }>) {
  const locale = useBrowserLocale();
  if (check.status === "busy")
    return (
      <Message tone="notice">{t(locale, "provenance.wizard.checking")}</Message>
    );
  if (check.status === "error")
    return <Message tone="stop">{check.message}</Message>;
  if (check.status !== "done" || network === null) return null;
  return check.value.deployerReady ? (
    <Message tone="success">
      {t(locale, "provenance.wizard.network.ok", { network: network.name })}
    </Message>
  ) : (
    <Message tone="stop">
      {t(locale, "provenance.wizard.network.noDeployer", {
        network: network.name,
        address: CREATE2_DEPLOYER,
      })}
    </Message>
  );
}

export default function NetworkStep({
  state,
  choice,
  rpcText,
  chainText,
  coinText,
  resolved,
  check,
  practiced,
  onChoice,
  onRpc,
  onChain,
  onCoin,
  onCheck,
  onPracticed,
}: Readonly<{
  state: StepState;
  choice: NetworkChoice;
  rpcText: string;
  chainText: string;
  coinText: string;
  resolved: Resolved;
  check: Async<NetworkCheck>;
  practiced: boolean;
  onChoice: (choice: NetworkChoice) => void;
  onRpc: (text: string) => void;
  onChain: (text: string) => void;
  onCoin: (text: string) => void;
  onCheck: () => void;
  onPracticed: (value: boolean) => void;
}>) {
  const locale = useBrowserLocale();
  const id = useId();
  const network = resolved.ok ? resolved.network : null;
  const realMoney =
    network !== null && !network.testnet && check.status === "done"
      ? network
      : null;
  return (
    <StepCard
      id="network"
      number={1}
      heading={t(locale, "provenance.wizard.network.heading")}
      state={state}
    >
      <p className={SMALL}>{t(locale, "provenance.wizard.network.body")}</p>
      <fieldset className="tw-m-0 tw-flex tw-flex-col tw-gap-1 tw-border-0 tw-p-0">
        <legend className="tw-mb-1 tw-p-0 tw-text-sm tw-font-semibold tw-text-iron-100">
          {t(locale, "provenance.wizard.network.test")}
        </legend>
        {TEST.map((preset) => (
          <Choice
            key={preset.chainId}
            name={`${id}-network`}
            value={String(preset.chainId)}
            checked={choice === preset.chainId}
            label={preset.name}
            detail={t(locale, "provenance.wizard.network.chainIdDetail", {
              chainId: preset.chainId,
            })}
            onPick={() => onChoice(preset.chainId)}
          />
        ))}
      </fieldset>
      <fieldset className="tw-m-0 tw-flex tw-flex-col tw-gap-1 tw-border-0 tw-p-0">
        <legend className="tw-mb-1 tw-p-0 tw-text-sm tw-font-semibold tw-text-iron-100">
          {t(locale, "provenance.wizard.network.real")}
        </legend>
        <p className={HINT}>
          {t(locale, "provenance.wizard.network.realHint")}
        </p>
        {REAL.map((preset) => (
          <Choice
            key={preset.chainId}
            name={`${id}-network`}
            value={String(preset.chainId)}
            checked={choice === preset.chainId}
            label={preset.name}
            detail={t(locale, "provenance.wizard.network.chainIdDetail", {
              chainId: preset.chainId,
            })}
            onPick={() => onChoice(preset.chainId)}
          />
        ))}
        <Choice
          name={`${id}-network`}
          value="other"
          checked={choice === "other"}
          label={t(locale, "provenance.wizard.network.other")}
          detail={t(locale, "provenance.wizard.network.otherHint")}
          onPick={() => onChoice("other")}
        />
      </fieldset>
      {choice === "other" ? (
        <div className="tw-grid tw-gap-3 sm:tw-grid-cols-2">
          <div className="tw-flex tw-flex-col tw-gap-1">
            <label htmlFor={`${id}-chain`} className={LABEL}>
              {t(locale, "provenance.wizard.network.chainId")}
            </label>
            <input
              id={`${id}-chain`}
              className={INPUT}
              inputMode="numeric"
              autoComplete="off"
              value={chainText}
              onChange={(event) => onChain(event.target.value)}
              aria-describedby={`${id}-chain-hint`}
            />
            <p id={`${id}-chain-hint`} className={HINT}>
              {t(locale, "provenance.wizard.network.chainIdHint")}
            </p>
          </div>
          <div className="tw-flex tw-flex-col tw-gap-1">
            <label htmlFor={`${id}-coin`} className={LABEL}>
              {t(locale, "provenance.wizard.currency.custom")}
            </label>
            <input
              id={`${id}-coin`}
              className={INPUT}
              autoComplete="off"
              maxLength={12}
              value={coinText}
              onChange={(event) => onCoin(event.target.value)}
              aria-describedby={`${id}-coin-hint`}
            />
            <p id={`${id}-coin-hint`} className={HINT}>
              {t(locale, "provenance.wizard.currency.customHint")}
            </p>
          </div>
        </div>
      ) : null}
      <div className="tw-flex tw-flex-col tw-gap-1">
        <label htmlFor={`${id}-rpc`} className={LABEL}>
          {t(locale, "provenance.wizard.network.rpc")}
        </label>
        <input
          id={`${id}-rpc`}
          className={`${INPUT} tw-font-mono`}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={rpcText}
          onChange={(event) => onRpc(event.target.value)}
          aria-describedby={`${id}-rpc-hint`}
        />
        <p id={`${id}-rpc-hint`} className={HINT}>
          {t(locale, "provenance.wizard.network.rpcHint")}
        </p>
      </div>
      {resolved.ok ? null : (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, resolved.error)}
        </p>
      )}
      <div>
        <button
          type="button"
          className={PRIMARY}
          disabled={!resolved.ok || check.status === "busy"}
          onClick={onCheck}
        >
          {t(locale, "provenance.wizard.network.check")}
        </button>
      </div>
      <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-3">
        <CheckResult check={check} network={network} />
        {realMoney === null ? null : (
          <>
            <Message tone="caution">
              {t(locale, "provenance.wizard.network.realMoney", {
                network: realMoney.name,
              })}
            </Message>
            <label className="tw-flex tw-items-start tw-gap-3 tw-text-sm tw-text-iron-100">
              <input
                type="checkbox"
                className="tw-mt-1 tw-size-4"
                checked={practiced}
                onChange={(event) => onPracticed(event.target.checked)}
              />
              {t(locale, "provenance.wizard.network.practiced")}
            </label>
          </>
        )}
      </div>
    </StepCard>
  );
}
