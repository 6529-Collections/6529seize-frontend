import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import IdentityStatementHeading from "../identity/statements/header/IdentityStatementHeading";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import UserPageIdentityStatementsAddButton from "../identity/statements/add/UserPageIdentityStatementsAddButton";
import ProfileIdentityCard from "./ProfileIdentityCard";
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
      <ProfileIdentityCard>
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
      </ProfileIdentityCard>
    </section>
  );
}
