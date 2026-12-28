import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import IdentityStatementHeading from "../identity/statements/header/IdentityStatementHeading";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import UserPageIdentityStatementsAddButton from "../identity/statements/add/UserPageIdentityStatementsAddButton";
import UserPageIdentityStatements from "../identity/statements/UserPageIdentityStatements";

export default function MobileStatementsTabContent({
  profile,
  canEditStatements,
  statementCount,
}: {
  readonly profile: ApiIdentity;
  readonly canEditStatements: boolean;
  readonly statementCount: number | null;
}) {
  const locale = useBrowserLocale();
  const countKey = statementCount === 1 ? "one" : "other";
  const countLabel =
    statementCount === null
      ? "—"
      : t(
          locale,
          `user.profile.identity.mobileTabs.statementCount.${countKey}`,
          { count: formatInteger(locale, statementCount) }
        );

  return (
    <section className="tw-mt-4" aria-labelledby="mobile-id-statements-title">
      <IdentityStatementHeading
        as="h2"
        id="mobile-id-statements-title"
        className="tw-sr-only"
        kind="statements"
        locale={locale}
        handle={profile.handle}
      />
      <div className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/[0.06]">
        <p className="tw-mb-0 tw-mt-4 tw-text-xs tw-text-iron-400">
          {countLabel}
        </p>
        <UserPageIdentityStatements
          profile={profile}
          headerAction={
            canEditStatements ? (
              <UserPageIdentityStatementsAddButton
                profile={profile}
                size="xs"
              />
            ) : undefined
          }
        />
      </div>
    </section>
  );
}
