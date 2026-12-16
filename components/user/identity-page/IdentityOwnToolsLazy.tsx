"use client";

import dynamic from "next/dynamic";
import { useAuth } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useHasHydrated } from "@/hooks/useHasHydrated";

const IdentityOwnTools = dynamic(() => import("./IdentityOwnTools"), {
  ssr: false,
});

/**
 * Your identity's own changes on its Identity tab, loaded after hydration
 * and only on your own identity: someone else's page downloads and reads
 * none of it.
 */
export default function IdentityOwnToolsLazy({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const { connectedProfile } = useAuth();
  // The server knows no session: nothing until the page has hydrated.
  const hydrated = useHasHydrated();
  if (!hydrated || !isOwnIdentity(connectedProfile, profile)) {
    return null;
  }
  return <IdentityOwnTools profile={profile} />;
}
