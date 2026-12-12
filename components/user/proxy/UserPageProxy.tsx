"use client";

import { AuthContext } from "@/components/auth/Auth";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import CommonChangeAnimation from "@/components/utils/animation/CommonChangeAnimation";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import {
  groupProfileProxies,
  withoutRatingProxyActions,
} from "@/helpers/profile-proxy.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useIdentity } from "@/hooks/useIdentity";
import { useIdentityEditingPaused } from "@/hooks/useIdentityMovePhase";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import { commonApiFetch } from "@/services/api/common-api";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useContext, useEffect, useMemo, useState, type JSX } from "react";
import ProxyCreate from "./create/ProxyCreate";
import ProxyList from "./list/ProxyList";
export enum ProxyMode {
  LIST = "LIST",
  CREATE = "CREATE",
}

/**
 * The older proxies made on 6529.io, on your own identity's Proxy tab.
 * From the identity freeze, REP and NIC actions leave the list. With no
 * older proxies left from the freeze, the section hides where proxy TDH
 * shows above it (`hideWhenEmpty`), and otherwise says there are no
 * proxies, so the section never leaves the tab blank.
 */
export default function UserPageProxy({
  profile: initialProfile,
  hideWhenEmpty,
}: {
  readonly profile: ApiIdentity;
  readonly hideWhenEmpty: boolean;
}) {
  const locale = useBrowserLocale();
  const identityEditingPaused = useIdentityEditingPaused();
  const params = useParams();
  const user = (params?.["user"] as string)?.toLowerCase();
  const [mode, setMode] = useState<ProxyMode>(ProxyMode.LIST);
  const { connectedProfile, activeProfileProxy } = useContext(AuthContext);

  const { profile } = useIdentity({
    handleOrWallet: user,
    initialProfile: initialProfile,
  });

  useEffect(
    () => setMode(ProxyMode.LIST),
    [connectedProfile?.id, user, activeProfileProxy?.id, profile?.id]
  );

  const getIsSelf = () =>
    !!connectedProfile?.id &&
    !!profile?.id &&
    connectedProfile.id === profile.id &&
    !activeProfileProxy;

  const [isSelf, setIsSelf] = useState(getIsSelf());
  useEffect(
    () => setIsSelf(getIsSelf()),
    [connectedProfile?.id, profile?.id, activeProfileProxy?.id]
  );

  // The read waits for a handle, so an identity with no handle has none.
  const canRead = !!profile?.handle;
  const { data: profileProxies, isFetching } = useQuery<ApiProfileProxy[]>({
    queryKey: [
      QueryKey.PROFILE_PROFILE_PROXIES,
      { handleOrWallet: profile?.handle },
    ],
    queryFn: async () =>
      await commonApiFetch<ApiProfileProxy[]>({
        endpoint: `profiles/${profile?.query}/proxies/`,
      }),
    enabled: canRead,
    placeholderData: keepPreviousData,
  });

  // Before the freeze, Assign Proxy still makes REP and NIC actions, so
  // they stay listed until then.
  const olderProxies = useMemo(
    () =>
      identityEditingPaused
        ? withoutRatingProxyActions(profileProxies ?? [])
        : (profileProxies ?? []),
    [profileProxies, identityEditingPaused]
  );

  const profileProxiesFiltered = useMemo(
    () =>
      groupProfileProxies({
        profileProxies: olderProxies,
        onlyActive: !isSelf,
        profileId: profile?.id ?? null,
      }),
    [olderProxies, isSelf, profile?.id]
  );

  const components: Record<ProxyMode, JSX.Element> = {
    [ProxyMode.LIST]: (
      <ProxyList
        isSelf={isSelf}
        loading={isFetching}
        receivedProfileProxies={profileProxiesFiltered.received}
        grantedProfileProxies={profileProxiesFiltered.granted}
        profile={profile ?? initialProfile}
        onModeChange={setMode}
      />
    ),
    [ProxyMode.CREATE]: (
      <ProxyCreate
        onModeChange={setMode}
        profileProxies={profileProxies ?? []}
      />
    ),
  };

  const readNone =
    (!canRead || (profileProxies !== undefined && !isFetching)) &&
    profileProxiesFiltered.received.length === 0 &&
    profileProxiesFiltered.granted.length === 0;
  const showsNone =
    identityEditingPaused && mode === ProxyMode.LIST && readNone;
  if (showsNone && hideWhenEmpty) {
    return null;
  }

  return (
    <section
      aria-labelledby="older-proxies-heading"
      data-testid="older-proxies"
    >
      <h2
        id="older-proxies-heading"
        className="tw-m-0 tw-text-xl tw-font-semibold tw-text-iron-100"
      >
        {t(locale, "user.proxy.older.heading")}
      </h2>
      {showsNone ? (
        <p
          data-testid="older-proxies-none"
          className="tw-mb-0 tw-mt-1.5 tw-text-sm tw-leading-6 tw-text-iron-300"
        >
          {t(locale, "user.proxy.older.none")}
        </p>
      ) : (
        <>
          <p className="tw-mb-0 tw-mt-1.5 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, "user.proxy.older.intro")}
          </p>
          <div className="tailwind-scope">
            <CommonChangeAnimation>{components[mode]}</CommonChangeAnimation>
          </div>
        </>
      )}
    </section>
  );
}
