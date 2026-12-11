"use client";

import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ProfileHeaderMetaItem } from "@/components/user/user-page-header/name/UserPageHeaderName";
import { formatUserProfileHeaderValidatorSince } from "@/components/user/user-page-header/user-page-header.messages";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import IdentityRing from "./IdentityRing";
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
  const validators = useIdentityValidators(chainIdentity);
  const validatorRead = ready ? validators.data : undefined;
  const wallets =
    chainIdentity && chainIdentity.wallets.length > 0
      ? chainIdentity.wallets.map((wallet) => wallet.toLowerCase())
      : walletsOf(profile);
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

/**
 * "On the chain since {date}", once the chain says when: an item of the
 * header's meta row, between the 6529.io date and "Validator since", dated
 * the way "Validator since" is, as a UTC day.
 *
 * The chain answers after the page is drawn. Until then, where it can still
 * answer, a placeholder of about the line's size holds its place, so
 * "Validator since" doesn't move down a line on a phone when the date
 * comes, and moves along the row by a few pixels at most. The placeholder
 * has no words: only its dot and a plain bar show, and screen readers skip
 * it. For an identity the chain doesn't hold, it goes once the read says
 * so, and the row closes up.
 */
export function ChainSinceLine({ profile }: { readonly profile: ApiIdentity }) {
  const { ready, identity, chainIdentity } = useIdentityChainSummary(profile);
  const since = useChainSince(chainIdentity);
  if (typeof since.data === "number") {
    return (
      // The wrapper draws no box, so the item sits in the row as the others do.
      <div className="tw-contents" data-chain-since="">
        <ProfileHeaderMetaItem>
          {t(DEFAULT_LOCALE, "identityPage.header.onChainSince", {
            date: formatUserProfileHeaderValidatorSince(since.data),
          })}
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
        {/*
         * A bar inside one text line's height. Its width, 18.75em, is the
         * middle of the line's width for November and December 2026 dates:
         * 18.4em for "November 1, 2026" to 19.3em for "December 30, 2026",
         * in the header's 13px Montserrat. That range comes from the font's
         * own letter widths, matched to the line as measured in a 1440px
         * render of the page.
         */}
        <span className="tw-my-0.5 tw-block tw-h-3 tw-w-[18.75em] tw-max-w-full tw-rounded tw-bg-iron-800 motion-safe:tw-animate-pulse" />
      </ProfileHeaderMetaItem>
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
