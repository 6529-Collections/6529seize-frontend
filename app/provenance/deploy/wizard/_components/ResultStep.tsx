"use client";

import "@/i18n/namespaces/provenance-wizard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import Link from "next/link";
import type { Address } from "viem";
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
  ValueRow,
  type Async,
  type StepState,
} from "./parts";

export interface ResultValue {
  readonly rpc: DeploymentCheck;
  /** The same reads through the wallet; null when the wallet could not read that block. */
  readonly wallet: DeploymentCheck | null;
}

function verdict(locale: SupportedLocale, ok: boolean) {
  return {
    ok,
    text: t(
      locale,
      ok ? "provenance.wizard.result.pass" : "provenance.wizard.result.fail"
    ),
  };
}

function Readings({ check }: Readonly<{ check: DeploymentCheck }>) {
  const locale = useBrowserLocale();
  const none = t(locale, "provenance.wizard.result.none");
  return (
    <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-2">
      <ValueRow
        label={t(locale, "provenance.wizard.result.code")}
        value={check.codeHash ?? none}
        verdict={verdict(locale, check.codeMatches)}
      />
      <ValueRow
        label={t(locale, "provenance.wizard.result.owner")}
        value={check.owner ?? none}
        verdict={verdict(locale, check.ownerMatches)}
      />
      <ValueRow
        label={t(locale, "provenance.wizard.result.pending")}
        value={
          check.noPendingOwner || check.pendingOwner === null
            ? none
            : check.pendingOwner
        }
        verdict={verdict(locale, check.noPendingOwner)}
      />
      <ValueRow
        label={t(locale, "provenance.wizard.result.interface")}
        value="ERC-165"
        verdict={verdict(locale, check.interfacesMatch)}
      />
    </dl>
  );
}

function Outcome({
  result,
  predicted,
  agree,
}: Readonly<{ result: ResultValue; predicted: Address; agree: boolean }>) {
  const locale = useBrowserLocale();
  if (!result.rpc.ok)
    return (
      <Message tone="stop">
        {t(locale, "provenance.wizard.result.mismatch", { address: predicted })}
      </Message>
    );
  if (result.wallet === null)
    return (
      <Message tone="caution">
        {t(locale, "provenance.wizard.result.walletUnread")}
      </Message>
    );
  if (!agree)
    return (
      <Message tone="stop">
        {t(locale, "provenance.wizard.result.disagree")}
      </Message>
    );
  return (
    <Message tone="success">{t(locale, "provenance.wizard.result.ok")}</Message>
  );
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
  const locale = useBrowserLocale();
  return (
    <StepCard
      id="result"
      number={7}
      heading={t(locale, "provenance.wizard.result.heading")}
      state={state}
    >
      <p className={SMALL}>{t(locale, "provenance.wizard.result.body")}</p>
      <div>
        <button
          type="button"
          className={result.status === "done" ? BUTTON : PRIMARY}
          disabled={predicted === null || result.status === "busy"}
          onClick={onCheck}
        >
          {result.status === "done"
            ? t(locale, "provenance.wizard.retry")
            : t(locale, "provenance.wizard.result.check")}
        </button>
      </div>
      <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-3">
        {result.status === "busy" ? (
          <Message tone="notice">
            {t(locale, "provenance.wizard.checking")}
          </Message>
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
              {t(locale, "provenance.wizard.result.readBlock", {
                block: formatInteger(
                  locale,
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
              {t(locale, "provenance.wizard.result.record")}
            </button>
          </div>
          <p className={HINT}>
            {t(locale, "provenance.wizard.result.recordHint")}
          </p>
        </div>
      ) : null}
    </StepCard>
  );
}

export function NextSteps({
  network,
  registry,
}: Readonly<{ network: ChosenNetwork; registry: Address }>) {
  const locale = useBrowserLocale();
  const query = registryQuery(network.chainId, registry, network.rpcUrl);
  const items = [
    {
      // The governance page reads only the networks it names; elsewhere the guide's step applies.
      href:
        network.preset === undefined
          ? "/provenance/deploy#register"
          : `/provenance/governance?${query}`,
      label: t(locale, "provenance.wizard.next.register"),
      body: t(
        locale,
        network.preset === undefined
          ? "provenance.wizard.next.registerBodyOther"
          : "provenance.wizard.next.registerBody"
      ),
    },
    {
      href: "/provenance/deploy#publish",
      label: t(locale, "provenance.wizard.next.publish"),
      body: t(locale, "provenance.wizard.next.publishBody"),
    },
    {
      href: `/provenance/explore?${query}`,
      label: t(locale, "provenance.wizard.next.explore"),
      body: t(locale, "provenance.wizard.next.exploreBody"),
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
        {t(locale, "provenance.wizard.next.heading")}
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
