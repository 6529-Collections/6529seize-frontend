import type { CicStatement } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import UserPageIdentityStatementsStatementsList from "../utils/UserPageIdentityStatementsStatementsList";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-identity-statements";

export default function UserPageIdentityStatementsSocialMediaVerificationPosts({
  statements,
  profile,
  loading,
}: {
  readonly statements: CicStatement[];
  readonly profile: ApiIdentity;
  readonly loading: boolean;
}) {
  const locale = useBrowserLocale();

  return (
    <div>
      <span className="tw-text-[11px]/4 tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500">
        {t(locale, "user.profile.identity.statements.verificationPosts")}
      </span>
      <UserPageIdentityStatementsStatementsList
        statements={statements}
        profile={profile}
        noItemsMessage={t(
          locale,
          "user.profile.identity.statements.noVerificationPosts"
        )}
        loading={loading}
      />
    </div>
  );
}
