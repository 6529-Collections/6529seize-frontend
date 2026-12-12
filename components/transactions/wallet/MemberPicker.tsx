"use client";

import { CHAIN_LABEL_CLASS } from "@/components/chain-identity/chainIdentityUi";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { memberName } from "@/lib/chain-transactions/wallet/members";
import type { RuleMember } from "@/lib/chain-transactions/wallet/policyRules";

/**
 * Picks the members of a wallet's rules who sign, one checkbox each, named
 * by kind and short address. The picked addresses come back in the rules'
 * order. A member whose id is no address can't sign here, so its box is
 * off. `note` adds a few words to a member's row, such as when it
 * can lock alone again.
 */
export default function MemberPicker({
  locale,
  name,
  members,
  picked,
  onChange,
  note,
  describedBy,
}: {
  readonly locale: SupportedLocale;
  /** The checkboxes' name, unique on the page. */
  readonly name: string;
  readonly members: readonly RuleMember[];
  /** The picked members' addresses. */
  readonly picked: readonly string[];
  readonly onChange: (addresses: string[]) => void;
  readonly note?: ((member: RuleMember) => string | null) | undefined;
  readonly describedBy?: string | undefined;
}) {
  const chosen = new Set(picked.map((a) => a.toLowerCase()));
  const toggle = (address: string) => {
    const next = new Set(chosen);
    if (next.has(address)) {
      next.delete(address);
    } else {
      next.add(address);
    }
    onChange(
      members.flatMap((m) =>
        m.address !== null && next.has(m.address) ? [m.address] : []
      )
    );
  };
  return (
    <fieldset
      className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
      aria-describedby={describedBy}
    >
      <legend className={CHAIN_LABEL_CLASS}>
        {t(locale, "transactions.do.member.pick.label")}
      </legend>
      <ul className="tw-m-0 tw-mt-1 tw-grid tw-list-none tw-gap-2 tw-p-0">
        {members.map((member) => {
          const { address } = member;
          const checked = address !== null && chosen.has(address);
          const extra = note?.(member) ?? null;
          return (
            <li key={member.index}>
              <label
                className={`tw-flex tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-p-3 ${
                  address === null
                    ? "tw-cursor-not-allowed tw-border-white/[0.05] tw-opacity-60"
                    : "tw-cursor-pointer"
                } ${
                  checked
                    ? "tw-border-primary-400/60 tw-bg-primary-500/10"
                    : "tw-border-white/[0.07] tw-bg-iron-950/40"
                }`}
              >
                <input
                  type="checkbox"
                  name={name}
                  value={address ?? ""}
                  checked={checked}
                  disabled={address === null}
                  onChange={() => {
                    if (address !== null) {
                      toggle(address);
                    }
                  }}
                  className="tw-mt-1.5 tw-shrink-0"
                />
                <span className="tw-min-w-0">
                  <span className="tw-block tw-break-words tw-text-sm tw-font-medium tw-text-iron-100">
                    {memberName(locale, member)}
                  </span>
                  {extra !== null && (
                    <span className="tw-block tw-break-words tw-text-sm tw-leading-6 tw-text-iron-400">
                      {extra}
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
