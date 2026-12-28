import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import IdentityStatementHeading from "../identity/statements/header/IdentityStatementHeading";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import UserPageIdentityStatementsAddButton from "../identity/statements/add/UserPageIdentityStatementsAddButton";
import UserPageIdentityStatements from "../identity/statements/UserPageIdentityStatements";

export default function MobileStatementsTabContent({
  profile,
  canEditStatements,
}: {
  readonly profile: ApiIdentity;
  readonly canEditStatements: boolean;
}) {
  const locale = useBrowserLocale();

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
