"use client";

import "@/i18n/namespaces/provenance-wizard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { Address, Hex } from "viem";
import { formatInteger } from "@/i18n/format";
import { REGISTRY_RELEASE } from "@/lib/provenance-deploy/build";
import type { CostEstimate } from "@/lib/provenance-deploy/checks";
import { formatCoin } from "@/lib/provenance-deploy/format";
import { explorerLink, presetFor } from "@/lib/provenance-site/networks";
import { BUTTON, LINK, PRIMARY } from "@/app/provenance/_components/ui";
import type { ChosenNetwork } from "./model";
import {
  Message,
  StepCard,
  ValueRow,
  type Async,
  type StepState,
} from "./parts";

export type SendState =
  | { readonly phase: "idle" }
  | { readonly phase: "checking" }
  | { readonly phase: "confirming" }
  | { readonly phase: "sent"; readonly hash: Hex }
  | {
      readonly phase: "mined";
      readonly hash: Hex;
      readonly block: bigint;
      readonly gasUsed: bigint;
    }
  | { readonly phase: "reverted"; readonly hash: Hex }
  | { readonly phase: "timeout"; readonly hash: Hex }
  /** Sent, then the wait for the receipt failed for another reason than time. */
  | { readonly phase: "lost"; readonly hash: Hex; readonly reason: string }
  | { readonly phase: "failed"; readonly message: string };

export const RECEIPT_TIMEOUT_MINUTES = 15;

function TxLink({
  network,
  hash,
}: Readonly<{ network: ChosenNetwork; hash: Hex }>) {
  const locale = useBrowserLocale();
  const href = explorerLink(network.chainId, "tx", hash);
  const explorer = presetFor(network.chainId)?.explorerName;
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <dl className="tw-m-0">
        <ValueRow
          label={t(locale, "provenance.wizard.deploy.txHash")}
          value={hash}
        />
      </dl>
      {href === null || explorer === undefined ? null : (
        <p className="tw-m-0 tw-text-sm">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            {t(locale, "provenance.wizard.deploy.viewTx", { explorer })}
          </a>
        </p>
      )}
    </div>
  );
}

function SendStatus({
  send,
  network,
}: Readonly<{ send: SendState; network: ChosenNetwork }>) {
  const locale = useBrowserLocale();
  switch (send.phase) {
    case "idle":
      return null;
    case "checking":
      return (
        <Message tone="notice">
          {t(locale, "provenance.wizard.deploy.rechecking")}
        </Message>
      );
    case "confirming":
      return (
        <Message tone="notice">
          {t(locale, "provenance.wizard.deploy.confirm")}
        </Message>
      );
    case "sent":
      return (
        <>
          <Message tone="notice">
            {t(locale, "provenance.wizard.deploy.sent", {
              network: network.name,
            })}
          </Message>
          <TxLink network={network} hash={send.hash} />
        </>
      );
    case "mined":
      return (
        <>
          <Message tone="success">
            {t(locale, "provenance.wizard.deploy.mined", {
              network: network.name,
              block: formatInteger(locale, Number(send.block)),
            })}
          </Message>
          <TxLink network={network} hash={send.hash} />
        </>
      );
    case "reverted":
      return (
        <>
          <Message tone="stop">
            {t(locale, "provenance.wizard.deploy.reverted")}
          </Message>
          <TxLink network={network} hash={send.hash} />
        </>
      );
    case "timeout":
      return (
        <>
          <Message tone="caution">
            {t(locale, "provenance.wizard.deploy.timeout", {
              minutes: RECEIPT_TIMEOUT_MINUTES,
            })}
          </Message>
          <TxLink network={network} hash={send.hash} />
        </>
      );
    case "lost":
      return (
        <>
          <Message tone="caution">
            {t(locale, "provenance.wizard.deploy.lost", {
              reason: send.reason,
            })}
          </Message>
          <TxLink network={network} hash={send.hash} />
        </>
      );
    case "failed":
      return <Message tone="stop">{send.message}</Message>;
  }
}

function CostSummary({
  cost,
  network,
}: Readonly<{ cost: CostEstimate; network: ChosenNetwork }>) {
  const locale = useBrowserLocale();
  const maxCost = formatCoin(locale, cost.maxCost, "up");
  const balance = formatCoin(locale, cost.balance, "down");
  const currency = network.currency;
  return (
    <>
      <Message tone="notice">
        {t(locale, "provenance.wizard.deploy.gas", {
          gas: formatInteger(locale, Number(cost.gas)),
          maxCost,
          currency,
        })}
      </Message>
      {cost.enough ? (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "provenance.wizard.deploy.balance", { balance, currency })}
        </p>
      ) : (
        <Message tone="stop">
          {t(locale, "provenance.wizard.deploy.short", {
            balance,
            maxCost,
            currency,
          })}
        </Message>
      )}
    </>
  );
}

export default function DeployStep({
  state,
  network,
  owner,
  predicted,
  alreadyDeployed,
  cost,
  send,
  onEstimate,
  onDeploy,
}: Readonly<{
  state: StepState;
  network: ChosenNetwork | null;
  owner: Address | null;
  predicted: Address | null;
  alreadyDeployed: boolean;
  cost: Async<CostEstimate>;
  send: SendState;
  onEstimate: () => void;
  onDeploy: () => void;
}>) {
  const locale = useBrowserLocale();
  const busy =
    send.phase === "checking" ||
    send.phase === "confirming" ||
    send.phase === "sent";
  const sentOnce =
    send.phase === "sent" ||
    send.phase === "mined" ||
    send.phase === "timeout" ||
    send.phase === "lost";
  return (
    <StepCard
      id="deploy"
      number={6}
      heading={t(locale, "provenance.wizard.deploy.heading")}
      state={state}
    >
      {alreadyDeployed ? (
        <Message tone="success">
          {t(locale, "provenance.wizard.name.deployed")}
        </Message>
      ) : null}
      {alreadyDeployed || network === null ? null : (
        <>
          <div>
            <button
              type="button"
              className={BUTTON}
              disabled={cost.status === "busy" || busy || sentOnce}
              onClick={onEstimate}
            >
              {t(locale, "provenance.wizard.deploy.estimate")}
            </button>
          </div>
          <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-3">
            {cost.status === "busy" ? (
              <Message tone="notice">
                {t(locale, "provenance.wizard.checking")}
              </Message>
            ) : null}
            {cost.status === "error" ? (
              <Message tone="stop">{cost.message}</Message>
            ) : null}
            {cost.status === "done" ? (
              <CostSummary cost={cost.value} network={network} />
            ) : null}
          </div>
          {cost.status === "done" &&
          cost.value.enough &&
          owner !== null &&
          predicted !== null ? (
            <>
              <Message tone="caution">
                {t(locale, "provenance.wizard.deploy.summary", {
                  tag: REGISTRY_RELEASE.tag,
                  network: network.name,
                  address: predicted,
                  owner,
                })}
              </Message>
              <div>
                <button
                  type="button"
                  className={PRIMARY}
                  disabled={busy || sentOnce}
                  onClick={onDeploy}
                >
                  {t(locale, "provenance.wizard.deploy.send", {
                    network: network.name,
                    maxCost: formatCoin(locale, cost.value.maxCost, "up"),
                    currency: network.currency,
                  })}
                </button>
              </div>
            </>
          ) : null}
          <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-3">
            <SendStatus send={send} network={network} />
          </div>
        </>
      )}
    </StepCard>
  );
}
