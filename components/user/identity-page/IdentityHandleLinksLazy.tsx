"use client";

import dynamic from "next/dynamic";
import { useAuth } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useHasHydrated } from "@/hooks/useHasHydrated";

const IdentityHandleLinks = dynamic(() => import("./IdentityHandleLinks"), {
  ssr: false,
});

/**
 * The handle links under the name, loaded after hydration and only on your
 * own identity: someone else's page downloads and reads none of it.
 */
export default function IdentityHandleLinksLazy({
  profile,
  compact = false,
}: {
  readonly compact?: boolean;
  readonly profile: ApiIdentity;
}) {
  const { connectedProfile } = useAuth();
  // The server knows no session: nothing until the page has hydrated.
  const hydrated = useHasHydrated();
  if (!hydrated || !isOwnIdentity(connectedProfile, profile)) {
    return null;
  }
  if (compact) return <IdentityHandleLinks profile={profile} compact />;
  return (
    <div className="tw-flow-root tw-min-h-7">
      <IdentityHandleLinks profile={profile} />
    </div>
  );
}
