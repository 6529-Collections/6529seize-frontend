"use client";

import type { ReactElement } from "react";
import ValidatorMark from "@/components/user/validator/ValidatorMark";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatInteger, formatNumber } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import { shortWallet } from "./IdentityRing";
import {
  ChainReadState,
  ComingRow,
  IDENTITY_CARD_CLASS,
  IdentityFact,
  IdentitySection,
} from "./identityPageUi";
import { identityName } from "./identityName";
import { readsChain } from "./useIdentityChain";

type IdentityChainSummary = ReturnType<typeof useIdentityChainSummary>;

const SINCE_FORMAT = {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
} satisfies Intl.DateTimeFormatOptions;

/** What the Validators card says while the chain has no answer, else null. */
function validatorsState({
  summary,
  name,
  locale,
}: {
  readonly summary: IdentityChainSummary;
  readonly name: string;
  readonly locale: ReturnType<typeof useBrowserLocale>;
}): ReactElement | null {
  const { identity, validators } = summary;
  if (!readsChain()) {
    return <ChainReadState state="no-gateway" />;
  }
  if (!summary.ready) {
    return <ChainReadState state="reading" />;
  }
  if (identity.isError || validators.isError) {
    return (
      <ChainReadState
        state="error"
        onRetry={() => {
          void identity.refetch();
          void validators.refetch();
        }}
      />
    );
  }
  if (identity.isPending) {
    return <ChainReadState state="reading" />;
  }
  if (!summary.chainIdentity) {
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "identityPage.common.notInIdentity", { name })}
      </p>
    );
  }
  if (validators.isPending) {
    return <ChainReadState state="reading" />;
  }
  return null;
}

/** The count, the wallet that stands for the identity, and each validator. */
function ValidatorList({
  summary,
  name,
}: {
  readonly summary: IdentityChainSummary;
  readonly name: string;
}) {
  const locale = useBrowserLocale();
  const { validators } = summary;
  const list = validators.data?.validators ?? [];
  const count = list.length;
  const countKey =
    count === 1
      ? "identityPage.validators.count.one"
      : "identityPage.validators.count.other";
  return (
    <div className="tw-space-y-4">
      <p
        className="tw-m-0 tw-text-base tw-text-iron-200"
        data-validator-count={count}
      >
        {count === 0
          ? t(locale, "identityPage.validators.none", { name })
          : t(locale, countKey, { name, count: formatInteger(locale, count) })}
      </p>
      {count > 0 ? (
        <>
          <dl className="tw-m-0">
            <IdentityFact
              label={t(locale, "identityPage.validators.standsFor", { name })}
            >
              <span className="tw-font-mono">
                {summary.standsFor
                  ? shortWallet(summary.standsFor)
                  : t(locale, "identityPage.validators.noneStandsFor", {
                      name,
                    })}
              </span>
            </IdentityFact>
          </dl>
          <table className="tw-w-full tw-border-collapse tw-text-left">
            <caption className="tw-sr-only">
              {t(locale, "identityPage.validators.listLabel", { name })}
            </caption>
            <thead>
              <tr className="tw-text-[13px] tw-text-iron-400">
                <th scope="col" className="tw-py-2 tw-pr-3 tw-font-normal">
                  {t(locale, "identityPage.validators.code")}
                </th>
                <th scope="col" className="tw-py-2 tw-pr-3 tw-font-normal">
                  {t(locale, "identityPage.validators.share")}
                </th>
                <th scope="col" className="tw-py-2 tw-font-normal">
                  {t(locale, "identityPage.validators.since")}
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((validator) => (
                <tr
                  key={`${validator.wallet}-${validator.code}`}
                  className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-text-sm tw-text-iron-100"
                >
                  <td className="tw-py-3 tw-pr-3 tw-font-mono">
                    {validator.code}
                  </td>
                  <td className="tw-py-3 tw-pr-3">
                    {formatNumber(locale, validator.sharePercent / 100, {
                      style: "percent",
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="tw-py-3">
                    {validator.sinceMs === null
                      ? "—"
                      : formatDate(locale, validator.sinceMs, SINCE_FORMAT)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </div>
  );
}

/**
 * The Validators tab, on every identity's page: how many validators the
 * identity runs, the wallet that stands for it on the 6529 chain, and each
 * validator's code, share and first day.
 */
export default function UserPageValidators({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const name = identityName(profile);
  const summary = useIdentityChainSummary(profile);

  const body = validatorsState({ summary, name, locale }) ?? (
    <ValidatorList summary={summary} name={name} />
  );

  return (
    <div className="tw-space-y-6" data-identity-tab="validators">
      <IdentitySection
        id="identity-validators"
        heading={
          <>
            <span>{t(locale, "identityPage.validators.heading")}</span>
            {summary.runsValidator ? <ValidatorMark size="lg" /> : null}
          </>
        }
      >
        <div className={IDENTITY_CARD_CLASS}>{body}</div>
      </IdentitySection>
      <div className={IDENTITY_CARD_CLASS}>
        <ComingRow
          label={t(locale, "identityPage.validators.validatingToday")}
        />
        <ComingRow label={t(locale, "identityPage.validators.awards")} />
        <ComingRow label={t(locale, "identityPage.validators.days")} />
      </div>
    </div>
  );
}
