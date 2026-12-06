"use client";

import "@/i18n/namespaces/provenance-wizard";
import Link from "next/link";
import type { Address } from "viem";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { formatInteger } from "@/i18n/format";
import type { DeploymentCheck } from "@/lib/provenance-deploy/checks";
import {
  BUTTON,
  H3,
  HINT,
  LINK,
  PRIMARY,
  SMALL,
} from "@/app/provenance/_components/ui";
import { registryQuery, type ChosenNetwork } from "./model";
import {
  Message,
  StepCard,
  tr,
  ValueRow,
  type Async,
  type StepState,
} from "./parts";

export interface ResultValue {
  readonly rpc: DeploymentCheck;
  /** The same reads through the wallet; null when the wallet could not read that block. */
  readonly wallet: DeploymentCheck | null;
}

function verdict(ok: boolean) {
  return {
    ok,
    text: tr(
      ok ? "provenance.wizard.result.pass" : "provenance.wizard.result.fail"
    ),
  };
}

function Readings({ check }: Readonly<{ check: DeploymentCheck }>) {
  const none = tr("provenance.wizard.result.none");
  return (
    <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-2">
      <ValueRow
        label={tr("provenance.wizard.result.code")}
        value={check.codeHash ?? none}
        verdict={verdict(check.codeMatches)}
      />
      <ValueRow
        label={tr("provenance.wizard.result.owner")}
        value={check.owner ?? none}
        verdict={verdict(check.ownerMatches)}
      />
      <ValueRow
        label={tr("provenance.wizard.result.pending")}
        value={
          check.noPendingOwner || check.pendingOwner === null
            ? none
            : check.pendingOwner
        }
        verdict={verdict(check.noPendingOwner)}
      />
      <ValueRow
        label={tr("provenance.wizard.result.interface")}
        value="ERC-165"
        verdict={verdict(check.interfacesMatch)}
      />
    </dl>
  );
}

function Outcome({
  result,
  predicted,
  agree,
}: Readonly<{ result: ResultValue; predicted: Address; agree: boolean }>) {
  if (!result.rpc.ok)
    return (
      <Message tone="stop">
        {tr("provenance.wizard.result.mismatch", { address: predicted })}
      </Message>
    );
  if (result.wallet === null)
    return (
      <Message tone="caution">
        {tr("provenance.wizard.result.walletUnread")}
      </Message>
    );
  if (!agree)
    return (
      <Message tone="stop">{tr("provenance.wizard.result.disagree")}</Message>
    );
  return <Message tone="success">{tr("provenance.wizard.result.ok")}</Message>;
}

export default function ResultStep({
  state,
  predicted,
  result,
  agree,
  onCheck,
  onDownload,
}: Readonly<{
  state: StepState;
  predicted: Address | null;
  result: Async<ResultValue>;
  agree: boolean;
  onCheck: () => void;
  onDownload: () => void;
}>) {
  return (
    <StepCard
      id="result"
      number={7}
      heading={tr("provenance.wizard.result.heading")}
      state={state}
    >
      <p className={SMALL}>{tr("provenance.wizard.result.body")}</p>
      <div>
        <button
          type="button"
          className={result.status === "done" ? BUTTON : PRIMARY}
          disabled={predicted === null || result.status === "busy"}
          onClick={onCheck}
        >
          {result.status === "done"
            ? tr("provenance.wizard.retry")
            : tr("provenance.wizard.result.check")}
        </button>
      </div>
      <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-3">
        {result.status === "busy" ? (
          <Message tone="notice">{tr("provenance.wizard.checking")}</Message>
        ) : null}
        {result.status === "error" ? (
          <Message tone="stop">{result.message}</Message>
        ) : null}
        {result.status === "done" && predicted !== null ? (
          <>
            <Outcome
              result={result.value}
              predicted={predicted}
              agree={agree}
            />
            <p className={HINT}>
              {tr("provenance.wizard.result.readBlock", {
                block: formatInteger(
                  DEFAULT_LOCALE,
                  Number(result.value.rpc.blockNumber)
                ),
              })}
            </p>
            <Readings check={result.value.rpc} />
          </>
        ) : null}
      </div>
      {result.status === "done" && result.value.rpc.ok ? (
        <div className="tw-flex tw-flex-col tw-gap-2">
          <div>
            <button type="button" className={BUTTON} onClick={onDownload}>
              {tr("provenance.wizard.result.record")}
            </button>
          </div>
          <p className={HINT}>{tr("provenance.wizard.result.recordHint")}</p>
        </div>
      ) : null}
    </StepCard>
  );
}

export function NextSteps({
  network,
  registry,
}: Readonly<{ network: ChosenNetwork; registry: Address }>) {
  const query = registryQuery(network.chainId, registry, network.rpcUrl);
  const items = [
    {
      // The governance page reads only the networks it names; elsewhere the guide's step applies.
      href:
        network.preset === undefined
          ? "/provenance/deploy#register"
          : `/provenance/governance?${query}`,
      label: tr("provenance.wizard.next.register"),
      body: tr(
        network.preset === undefined
          ? "provenance.wizard.next.registerBodyOther"
          : "provenance.wizard.next.registerBody"
      ),
    },
    {
      href: "/provenance/deploy#publish",
      label: tr("provenance.wizard.next.publish"),
      body: tr("provenance.wizard.next.publishBody"),
    },
    {
      href: `/provenance/explore?${query}`,
      label: tr("provenance.wizard.next.explore"),
      body: tr("provenance.wizard.next.exploreBody"),
    },
  ];
  return (
    <section
      aria-labelledby="next-steps-heading"
      className="tw-flex tw-flex-col tw-gap-4"
    >
      <h2
        id="next-steps-heading"
        className="tw-m-0 tw-text-xl tw-font-semibold tw-text-iron-50"
      >
        {tr("provenance.wizard.next.heading")}
      </h2>
      <ol className="tw-m-0 tw-flex tw-list-decimal tw-flex-col tw-gap-4 tw-pl-5">
        {items.map((item) => (
          <li key={item.href} className="tw-text-iron-200">
            <h3 className={H3}>
              <Link href={item.href} className={LINK}>
                {item.label}
              </Link>
            </h3>
            <p className={`${SMALL} tw-mt-1`}>{item.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
