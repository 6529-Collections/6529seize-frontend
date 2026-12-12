import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import { MEMBER_KIND, memberOf } from "./policyRules";
import type { RuleMember } from "./policyRules";

/** An address shortened as 6529.io's chain pages show one. */
export const shortAddress = (address: string): string =>
  `${address.slice(0, 8)}…${address.slice(-6)}`;

const isHelper = (kind: number | undefined): boolean =>
  kind === MEMBER_KIND.HELPER || kind === MEMBER_KIND.HELPER_ACCOUNT;

/**
 * A member in a sentence's first words: a wallet or a recovery contact by
 * its short address, or by its place in the rules when its id is no
 * address.
 */
export function memberName(
  locale: SupportedLocale,
  member: RuleMember
): string {
  if (member.address === null) {
    return t(locale, "transactions.do.member.other", {
      number: member.index + 1,
    });
  }
  return t(
    locale,
    isHelper(member.kind)
      ? "transactions.do.member.helper"
      : "transactions.do.member.wallet",
    { wallet: shortAddress(member.address) }
  );
}

/**
 * The member a key address signs as, named; a wallet by its address when
 * it is no longer a member: a lock made under earlier rules can name one.
 */
export function signerName(
  locale: SupportedLocale,
  members: readonly RuleMember[],
  address: string
): string {
  const member = memberOf(members, address);
  return member === null
    ? t(locale, "transactions.do.member.wallet", {
        wallet: shortAddress(address.toLowerCase()),
      })
    : memberName(locale, member);
}
