"use client";

import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import type {
  AuthContextType,
  RequestAuthOptions,
} from "@/components/auth/authTypes";
import { getAuthJwt, getWalletAddress } from "@/services/auth/auth.utils";
import { getAuthStateFingerprint } from "@/services/auth/auth-token-fingerprint";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";

/** Keep an authentication wait from outliving its action UI or session. */
export function useProfileActionSession(
  auth: Parameters<typeof canReplyFromSession>[0] &
    Pick<AuthContextType, "requestAuth">
) {
  const hasProfileSession = canReplyFromSession(auth);
  const walletAddress = getWalletAddress()?.toLowerCase() ?? null;
  const profileId = auth.connectedProfile?.id;
  const profileHandle = auth.connectedProfile?.handle;
  const { requestAuth: authenticate } = auth;
  const session = useMemo(
    () => ({
      hasProfileSession,
      walletAddress,
      profileId,
      profileHandle,
    }),
    [hasProfileSession, walletAddress, profileId, profileHandle]
  );
  const currentSession = useRef<typeof session | null>(null);
  useLayoutEffect(() => {
    currentSession.current = session;
    return () => {
      currentSession.current = null;
    };
  }, [session]);
  const isSessionActive = useCallback(
    () =>
      session.hasProfileSession &&
      currentSession.current === session &&
      (getWalletAddress()?.toLowerCase() ?? null) === session.walletAddress,
    [session]
  );
  const requestAuth = useCallback(
    (options?: RequestAuthOptions) =>
      authenticate({
        expectedAuthStateFingerprint: getAuthStateFingerprint({
          walletAddress: getWalletAddress(),
          jwt: getAuthJwt(),
        }),
        ...options,
      }),
    [authenticate]
  );
  return { hasProfileSession, isSessionActive, requestAuth };
}
