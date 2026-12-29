"use client";

import { selectCountKey } from "@/i18n/count-key";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ProfileHeaderMetaItem } from "@/components/user/user-page-header/name/UserPageHeaderName";
import { formatUserProfileHeaderValidatorSince } from "@/components/user/user-page-header/user-page-header.messages";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import Link from "next/link";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { toProfileIdentitySegment } from "@/helpers/profile-identity-segment";
import { shortWallet } from "./shortWallet";
import {
  primaryWalletOf,
  readsChain,
  useChainIdentityOf,
  useChainSince,
  useIdentityValidators,
  walletsOf,
} from "./useIdentityChain";

/**
 * The identity as the 6529 chain holds it: its wallets, the wallet that
 * stands for it and its validators. 6529.io's wallets fill in until the
 * chain answers, and where the identity has none on the chain.
 *
 * The server draws the page without the chain's answers, so they are used
 * only once the browser has hydrated it ("ready"): an answer another part
 * of the page already fetched would otherwise change what hydrates.
 */
export function useIdentityChainSummary(profile: ApiIdentity) {
  const ready = useHasHydrated();
  const identity = useChainIdentityOf(profile);
  const chainIdentity = ready ? (identity.data ?? null) : null;
  const wallets =
    chainIdentity && chainIdentity.wallets.length > 0
      ? chainIdentity.wallets.map((wallet) => wallet.toLowerCase())
      : walletsOf(profile);
  const canRead = ready && (!identity.isPending || !wallets.length);
  const validators = useIdentityValidators(
    chainIdentity,
    canRead ? profile.chain_id : null
  );
  const validatorRead =
    canRead && !validators.isError ? validators.data : undefined;
  const primary =
    chainIdentity?.primary.toLowerCase() ?? primaryWalletOf(profile);
  const count = validatorRead?.validators.length ?? 0;
  return {
    ready,
    identity,
    chainIdentity,
    validators,
    wallets,
    primary,
    standsFor: validatorRead?.standsFor ?? null,
    validatorCount: count,
    runsValidator: count > 0,
  };
}

// Reserve the date's footprint while the creation block is loading.
const DATE_WIDTH = "tw-w-[19em] tw-max-w-full";

export function ChainSinceLine({ profile }: { readonly profile: ApiIdentity }) {
  const locale = useBrowserLocale();
  const { ready, identity, chainIdentity } = useIdentityChainSummary(profile);
  const since = useChainSince(chainIdentity);
  if (typeof since.data === "number") {
    return (
      // The wrapper draws no box, so the item sits in the row as the others do.
      <div className="tw-contents" data-chain-since="">
        <ProfileHeaderMetaItem>
          <span className={`tw-inline-block ${DATE_WIDTH}`}>
            {t(locale, "identityPage.header.onChainSince", {
              date: formatUserProfileHeaderValidatorSince(locale, since.data),
            })}
          </span>
        </ProfileHeaderMetaItem>
      </div>
    );
  }
  const mayAnswer =
    readsChain() &&
    walletsOf(profile).length > 0 &&
    (!ready ||
      identity.isLoading ||
      (chainIdentity !== null && since.isLoading));
  if (!mayAnswer) {
    return null;
  }
  return (
    <div
      className="tw-contents"
      aria-hidden="true"
      data-chain-since-placeholder=""
    >
      <ProfileHeaderMetaItem hiddenFromScreenReaders>
        {/* A bar inside one text line's height, as wide as the line. */}
        <span
          className={`tw-my-0.5 tw-block tw-h-3 tw-rounded tw-bg-iron-800 motion-safe:tw-animate-pulse ${DATE_WIDTH}`}
        />
      </ProfileHeaderMetaItem>
    </div>
  );
}

/** A count links to the full list, including wallets beyond the first eight. */
export function IdentityNetworkLinks({
  profile,
  handle,
  compact = false,
}: {
  readonly profile: ApiIdentity;
  readonly handle: string;
  readonly compact?: boolean;
}) {
  const locale = useBrowserLocale();
  const { ready, identity, validators, wallets, validatorCount, standsFor } =
    useIdentityChainSummary(profile);
  const segment = toProfileIdentitySegment(handle);
  if (!segment || (!wallets.length && !validatorCount)) return null;
  const loadingValidators =
    readsChain() && (!ready || identity.isLoading || validators.isLoading);
  const reserveSpace =
    compact && wallets.length > 0 && (loadingValidators || validatorCount > 0);
  const linkStyle = compact
    ? "tw-text-iron-300 tw-no-underline hover:tw-text-iron-50 hover:tw-underline"
    : "tw-text-iron-400 tw-no-underline desktop-hover:hover:tw-text-iron-200 hover:tw-underline";
  const walletsLabel = t(
    locale,
    selectCountKey(locale, wallets.length, {
      one: "identityPage.ring.wallets.one",
      other: "identityPage.ring.wallets.other",
      few: "identityPage.ring.wallets.few",
    }),
    { count: formatInteger(locale, wallets.length) }
  );
  const count = formatInteger(locale, validatorCount);
  const validatorsLabel = t(
    locale,
    selectCountKey(locale, validatorCount, {
      one: "identityPage.ring.validators.one",
      other: "identityPage.ring.validators.other",
      few: "identityPage.ring.validators.few",
    }),
    { count }
  );
  const runnerLabel = selectCountKey(locale, validatorCount, {
    one: "identityPage.ring.runner.one",
    other: "identityPage.ring.runner.other",
    few: "identityPage.ring.runner.few",
  });
  const runner = standsFor
    ? t(locale, runnerLabel, { wallet: shortWallet(standsFor), count })
    : undefined;
  return (
    <div
      data-network-links=""
      className={`tw-flex tw-flex-wrap tw-gap-x-4 ${compact ? "tw-text-[13px] tw-font-medium tw-leading-[21px]" : "tw-text-sm tw-font-normal tw-tabular-nums tw-leading-6"} ${reserveSpace ? "tw-min-w-[min(11rem,100%)]" : "tw-min-w-0"}`}
    >
      {wallets.length > 0 && (
        <Link className={linkStyle} href={`/${segment}/wallets`}>
          {walletsLabel}
          <span aria-hidden="true"> ›</span>
        </Link>
      )}
      {/* Measure the localized label while loading without announcing a count. */}
      {!compact && loadingValidators && validatorCount === 0 && (
        <span
          aria-hidden="true"
          className="tw-invisible [&::before]:tw-static [&::before]:[content:attr(data-word)]"
          data-word={`${validatorsLabel} ›`}
        />
      )}
      {validatorCount > 0 && (
        <Link
          className={linkStyle}
          title={runner}
          aria-description={runner}
          href={`/${segment}/validators`}
        >
          {validatorsLabel}
          <span aria-hidden="true"> ›</span>
        </Link>
      )}
    </div>
  );
}
