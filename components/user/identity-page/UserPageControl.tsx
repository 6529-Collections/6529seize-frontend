"use client";

import { selectCountKey } from "@/i18n/count-key";
import type { ReactElement, ReactNode } from "react";
import { useAuth } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type {
  IdentityControlRead,
  SigningRule,
} from "@/lib/identity-page/chainReads";
import type { SupportedLocale } from "@/i18n/locales";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import { ChainReadState, ComingRow, IdentitySection } from "./identityPageUi";
import { identityName } from "./identityName";
import { readsChain, useIdentityControl } from "./useIdentityChain";
import { OwnControlChanges } from "./OwnTabToolsLazy";

/** What the Control card says while the chain has no answer, else null. */
function controlState({
  summary,
  control,
  name,
  locale,
}: {
  readonly summary: ReturnType<typeof useIdentityChainSummary>;
  readonly control: ReturnType<typeof useIdentityControl>;
  readonly name: string;
  readonly locale: ReturnType<typeof useBrowserLocale>;
}): ReactElement | null {
  if (!readsChain()) {
    return <ChainReadState state="no-gateway" />;
  }
  if (!summary.ready) {
    return <ChainReadState state="reading" />;
  }
  if (summary.identity.isError || control.isError) {
    return (
      <ChainReadState
        state="error"
        onRetry={() => {
          void summary.identity.refetch();
          void control.refetch();
        }}
      />
    );
  }
  if (summary.identity.isPending) {
    return <ChainReadState state="reading" />;
  }
  if (!summary.chainIdentity) {
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "identityPage.common.notInIdentity", { name })}
      </p>
    );
  }
  return null;
}

/** Who must sign, in words: "2 of 3 wallets sign", and the like. */
function signingWords(locale: SupportedLocale, rule: SigningRule): string {
  if (rule.kind === "other") {
    return t(locale, "identityPage.control.rulesOther");
  }
  const count = formatInteger(locale, rule.n);
  if (rule.n === 1) return t(locale, "identityPage.control.rulesOne");
  if (rule.kind === "atLeast") {
    return t(locale, "identityPage.control.rulesAtLeast", {
      k: formatInteger(locale, rule.k),
      count,
    });
  }
  return t(
    locale,
    rule.kind === "all"
      ? "identityPage.control.rulesAll"
      : "identityPage.control.rulesAny",
    { count }
  );
}

function ControlFact({
  label,
  children,
  isSet,
  message = false,
}: {
  readonly label: string;
  readonly children: ReactNode;
  readonly isSet: boolean;
  readonly message?: boolean;
}) {
  const tone = isSet
    ? "tw-font-semibold tw-text-iron-50"
    : "tw-font-medium tw-text-iron-300";
  return (
    <div
      className={`tw-min-w-0 tw-border-0 tw-py-3.5 [overflow-wrap:anywhere] @2xl/tools:tw-block @2xl/tools:tw-py-0 ${message ? "" : "tw-flex tw-items-baseline tw-justify-between tw-gap-4"}`}
    >
      <dt className="tw-min-w-0 tw-max-w-[45%] tw-shrink-0 tw-text-sm tw-text-iron-400 @2xl/tools:tw-max-w-none">
        {label}
      </dt>
      <dd
        className={`tw-m-0 tw-text-sm tw-tabular-nums @2xl/tools:tw-mt-1.5 @2xl/tools:tw-max-w-none @2xl/tools:tw-text-left ${message ? "tw-mt-1.5" : "tw-min-w-0 tw-max-w-[75%] tw-text-right"} ${tone}`}
      >
        {children}
      </dd>
    </div>
  );
}

/** Your own signing rules, wallets, recovery code, devices and Auto-approve. */
function OwnControlFacts({ read }: { readonly read: IdentityControlRead }) {
  const locale = useBrowserLocale();
  // Seniority says who changes your wallets only while no policy is in
  // force; under a policy, the signing rules above say who signs.
  const seniors = read.control?.decides ? read.control.seniors : null;
  const walletCount = read.control?.wallets.length ?? null;
  // Without rules, where the next row says which wallets change your
  // wallets, this row says only that there are none.
  const noRulesKey =
    seniors !== null && walletCount !== null
      ? "identityPage.control.noRulesShort"
      : "identityPage.control.noRules";
  const autoApproveOn = selectCountKey(locale, read.devices, {
    one: "identityPage.control.autoApproveOn.one",
    other: "identityPage.control.autoApproveOn.other",
  });
  return (
    <>
      <ControlFact
        label={t(locale, "identityPage.control.signingRules")}
        isSet={read.rules !== null}
      >
        {read.rules
          ? signingWords(locale, read.rules.signing)
          : t(locale, noRulesKey)}
      </ControlFact>
      {seniors !== null && walletCount !== null ? (
        <ControlFact
          label={t(locale, "identityPage.control.wallets")}
          isSet={seniors > 0}
        >
          {t(locale, "identityPage.control.seniors", {
            count: formatInteger(locale, seniors),
            total: formatInteger(locale, walletCount),
          })}
        </ControlFact>
      ) : null}
      <ControlFact
        label={t(locale, "identityPage.control.recoveryCode")}
        isSet={read.rules?.recovery === true}
      >
        {read.rules?.recovery
          ? t(locale, "identityPage.control.recoverySet")
          : t(locale, "identityPage.control.recoveryNotSet")}
      </ControlFact>
      {read.devices === null || read.autoApprove === null ? (
        // The keys read failed on its own: one line for both rows.
        <ControlFact
          label={t(locale, "identityPage.control.devices")}
          message
          isSet={false}
        >
          {t(locale, "identityPage.control.devicesUnread")}
        </ControlFact>
      ) : (
        <>
          <ControlFact
            label={t(locale, "identityPage.control.devices")}
            isSet={read.devices > 0}
          >
            {t(
              locale,
              selectCountKey(locale, read.devices, {
                one: "identityPage.control.devicesCount.one",
                other: "identityPage.control.devicesCount.other",
                few: "identityPage.control.devicesCount.few",
              }),
              { count: formatInteger(locale, read.devices) }
            )}
          </ControlFact>
          <ControlFact
            label={t(locale, "identityPage.control.autoApprove")}
            isSet={read.autoApprove > 0}
          >
            {read.autoApprove > 0
              ? t(locale, autoApproveOn, {
                  count: formatInteger(locale, read.autoApprove),
                  total: formatInteger(locale, read.devices),
                })
              : t(locale, "identityPage.control.autoApproveOff")}
          </ControlFact>
        </>
      )}
      <ControlFact
        label={t(locale, "identityPage.control.waiting")}
        isSet={(read.control?.pending.length ?? 0) > 0}
      >
        {formatInteger(locale, read.control?.pending.length ?? 0)}
      </ControlFact>
    </>
  );
}

/**
 * The Control tab: whether the identity is merged into another and its
 * groups for everyone; on your own identity also its signing rules,
 * recovery, devices and Auto-approve, read-only here, and this browser's
 * key and the delegations link.
 */
export default function UserPageControl({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const { connectedProfile } = useAuth();
  const isOwn = isOwnIdentity(connectedProfile, profile);
  const name = identityName(profile);
  const summary = useIdentityChainSummary(profile);
  const chainIdentity = summary.chainIdentity;
  const control = useIdentityControl(
    isOwn ? (chainIdentity?.principalId ?? null) : null
  );

  const state = controlState({ summary, control, name, locale });

  const merged = chainIdentity?.mergedInto
    ? t(locale, "identityPage.control.mergedInto")
    : t(locale, "identityPage.control.notMerged");
  const read = control.data;

  return (
    <div
      className="tw-flex tw-flex-col tw-gap-6 tw-@container/tools md:tw-gap-8"
      data-identity-tab="control"
    >
      <IdentitySection
        id="identity-control"
        heading={t(locale, "identityPage.control.heading")}
        headingClassName="tw-min-h-11 tw-leading-7 tw-tracking-tight"
      >
        <div className="tw-rounded-xl tw-bg-iron-950 tw-px-4 tw-py-1 @2xl/tools:tw-py-7 sm:tw-px-7">
          {state ? (
            <div className="tw-py-3.5 @2xl/tools:tw-py-0">{state}</div>
          ) : (
            <dl className="tw-m-0 tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/[0.06] @2xl/tools:tw-grid @2xl/tools:tw-grid-cols-3 @2xl/tools:tw-gap-x-8 @2xl/tools:tw-gap-y-7 @2xl/tools:tw-divide-y-0 @4xl/tools:tw-grid-cols-[1.2fr_1fr_1.2fr_0.8fr]">
              <ControlFact
                label={t(locale, "identityPage.control.merged")}
                isSet={Boolean(chainIdentity?.mergedInto)}
              >
                {merged}
              </ControlFact>
              {isOwn && read ? <OwnControlFacts read={read} /> : null}
            </dl>
          )}
          {isOwn && !state && control.isPending ? (
            <div className="tw-py-3.5 @2xl/tools:tw-py-0">
              <ChainReadState state="reading" />
            </div>
          ) : null}
          {isOwn ? (
            <p className="tw-m-0 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-py-3.5 tw-text-meta tw-leading-5 tw-text-iron-400 @2xl/tools:tw-mt-7 @2xl/tools:tw-pb-0 @2xl/tools:tw-pt-5">
              {t(locale, "identityPage.control.readOnly")}
            </p>
          ) : null}
        </div>
      </IdentitySection>
      {isOwn && summary.ready ? <OwnControlChanges profile={profile} /> : null}
      <div className="tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/[0.06] tw-rounded-xl tw-bg-iron-950 tw-px-4 tw-py-1 sm:tw-px-7">
        <ComingRow label={t(locale, "identityPage.control.groups")} />
        {isOwn ? (
          <ComingRow
            label={t(locale, "identityPage.control.recoveryContacts")}
          />
        ) : null}
      </div>
    </div>
  );
}
