"use client";

import ValidatorMark from "@/components/user/validator/ValidatorMark";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import IdentityRing from "./IdentityRing";
import {
  primaryWalletOf,
  useChainIdentityOf,
  useChainSince,
  useIdentityValidators,
  walletsOf,
} from "./useIdentityChain";

const DAY_FORMAT = {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
} satisfies Intl.DateTimeFormatOptions;

/**
 * The identity as the 6529 chain holds it: its wallets, the wallet that
 * stands for it and its validators. 6529.io's wallets fill in until the
 * chain answers, and where the identity has none on the chain.
 */
export function useIdentityChainSummary(profile: ApiIdentity) {
  const identity = useChainIdentityOf(profile);
  const chainIdentity = identity.data ?? null;
  const validators = useIdentityValidators(chainIdentity);
  const wallets =
    chainIdentity && chainIdentity.wallets.length > 0
      ? chainIdentity.wallets.map((wallet) => wallet.toLowerCase())
      : walletsOf(profile);
  const primary =
    chainIdentity?.primary.toLowerCase() ?? primaryWalletOf(profile);
  const count = validators.data?.validators.length ?? 0;
  return {
    identity,
    chainIdentity,
    validators,
    wallets,
    primary,
    standsFor: validators.data?.standsFor ?? null,
    validatorCount: count,
    runsValidator: count > 0,
  };
}

/** "· On the chain since {date}", once the chain says when. */
export function ChainSinceLine({ profile }: { readonly profile: ApiIdentity }) {
  const locale = useBrowserLocale();
  const { chainIdentity } = useIdentityChainSummary(profile);
  const since = useChainSince(chainIdentity);
  if (typeof since.data !== "number") {
    return null;
  }
  return (
    // On a phone it takes its own line, without the dot that would start it.
    <div
      className="tw-flex tw-flex-shrink-0 tw-basis-full tw-items-center tw-gap-2 sm:tw-basis-auto"
      data-chain-since=""
    >
      <span
        aria-hidden="true"
        className="tw-hidden tw-size-1 tw-flex-none tw-rounded-full tw-bg-iron-400 sm:tw-block"
      />
      <p className="tw-m-0 tw-whitespace-nowrap tw-text-[13px] tw-font-normal tw-leading-4 tw-text-iron-400">
        {t(locale, "identityPage.header.onChainSince", {
          date: formatDate(locale, since.data, DAY_FORMAT),
        })}
      </p>
    </div>
  );
}

/** The identity ring for the header, with its caption. */
export function IdentityHeaderRing({
  profile,
  name,
}: {
  readonly profile: ApiIdentity;
  readonly name: string;
}) {
  const summary = useIdentityChainSummary(profile);
  if (!summary.wallets.length) {
    return null;
  }
  return (
    <IdentityRing
      name={name}
      level={summary.chainIdentity?.level?.level ?? profile.level}
      wallets={summary.wallets}
      primary={summary.primary}
      standsFor={summary.standsFor}
      validators={summary.validatorCount}
    />
  );
}

/** The validator mark on the header's picture, for an identity that runs one. */
export function HeaderValidatorMark({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const { runsValidator } = useIdentityChainSummary(profile);
  if (!runsValidator) {
    return null;
  }
  return (
    <span className="tw-absolute tw-bottom-1 tw-right-1 tw-z-10 tw-flex">
      <ValidatorMark size="lg" />
    </span>
  );
}
