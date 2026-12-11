"use client";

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

const SINCE_FORMAT = {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
} satisfies Intl.DateTimeFormatOptions;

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
  const { identity, validators } = summary;

  let body;
  if (!readsChain()) {
    body = <ChainReadState state="no-gateway" />;
  } else if (identity.isError || validators.isError) {
    body = (
      <ChainReadState
        state="error"
        onRetry={() => {
          void identity.refetch();
          void validators.refetch();
        }}
      />
    );
  } else if (identity.isPending) {
    body = <ChainReadState state="reading" />;
  } else if (!summary.chainIdentity) {
    body = (
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "identityPage.common.notInIdentity", { name })}
      </p>
    );
  } else if (validators.isPending) {
    body = <ChainReadState state="reading" />;
  } else {
    const list = validators.data?.validators ?? [];
    const count = list.length;
    body = (
      <div className="tw-space-y-4">
        <p
          className="tw-m-0 tw-text-base tw-text-iron-200"
          data-validator-count={count}
        >
          {count === 0
            ? t(locale, "identityPage.validators.none", { name })
            : t(
                locale,
                count === 1
                  ? "identityPage.validators.count.one"
                  : "identityPage.validators.count.other",
                { name, count: formatInteger(locale, count) }
              )}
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
