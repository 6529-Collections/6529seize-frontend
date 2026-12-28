"use client";

import { useContext, type ReactNode } from "react";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import UserPageIdentityStatementsAddButton from "../add/UserPageIdentityStatementsAddButton";
import IdentityStatementHeading from "./IdentityStatementHeading";
import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import UserPageIdentityStatementsGuidance from "./UserPageIdentityStatementsGuidance";

export default function UserPageIdentityAddStatementsHeader({
  profile,
  headerAction,
}: {
  readonly profile: ApiIdentity;
  readonly headerAction?: ReactNode;
}) {
  const locale = useBrowserLocale();
  const hasHydrated = useHasHydrated();
  const account = useSeizeConnectContext();
  const { activeProfileProxy } = useContext(AuthContext);
  const normalizedAddress = account.address?.toLowerCase();
  const isMyProfile =
    !!normalizedAddress &&
    (profile.wallets ?? []).some(
      (wallet) => wallet.wallet.toLowerCase() === normalizedAddress
    );
  const canEdit =
    hasHydrated && isMyProfile && !activeProfileProxy && !!profile.handle;

  return (
    <div className="tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-3">
      <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-1">
        <IdentityStatementHeading
          as="h3"
          className="tw-m-0 tw-min-w-0 tw-break-words tw-text-lg tw-font-semibold tw-text-iron-100"
          kind="statements"
          locale={locale}
          handle={profile.handle}
        />
        <UserPageIdentityStatementsGuidance />
      </div>
      {headerAction ??
        (canEdit && (
          <UserPageIdentityStatementsAddButton profile={profile} size="xs" />
        ))}
    </div>
  );
}
