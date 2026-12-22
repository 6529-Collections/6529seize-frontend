"use client";

import { useAuth } from "@/components/auth/Auth";
import { SeizeConnectContext } from "@/components/auth/seizeConnectContextValue";
import type { CompactMenuItem } from "@/components/compact-menu";
import { getDesktopWavePilot } from "@/helpers/desktop-shell";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-pilot-action";
import type { WavePilotRequest } from "@/types/desktop-shell";
import { LockClosedIcon } from "@heroicons/react/24/outline";
import {
  lazy,
  Suspense,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { isAddress } from "viem";

const Panel = lazy(() => import("./WavePilotPanel"));

// Desktop injects one fixed list before hydration.
const subscribe = () => () => {};
const serverSnapshot = () => null;

function Session({
  waveId,
  address,
  onClose,
}: {
  readonly waveId: string;
  readonly address: string;
  readonly onClose: () => void;
}) {
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const isActive = () => active.current;
  async function request(command: WavePilotRequest) {
    const pilot = getDesktopWavePilot(waveId);
    if (!isActive() || !pilot) {
      throw new Error("Peer chat unavailable");
    }
    const result = await pilot(waveId, address, command);
    if (!isActive() || getDesktopWavePilot(waveId) !== pilot) {
      throw new Error("Peer chat closed");
    }
    return result;
  }

  return (
    <Panel
      waveId={waveId}
      address={address}
      request={request}
      onClose={onClose}
    />
  );
}

export function useWavePilotAction(
  waveId: string | null,
  locale: SupportedLocale
) {
  const auth = useAuth();
  const wallet = useContext(SeizeConnectContext);
  const address = wallet?.address?.toLowerCase();
  const pilot = useSyncExternalStore(
    subscribe,
    () => (waveId ? getDesktopWavePilot(waveId) : null),
    serverSnapshot
  );
  const [openScope, setOpenScope] = useState<string | null>(null);
  const profileId = auth.connectedProfile?.id;
  // Only a direct, non-proxy profile can opt in on an allowlisted Desktop Wave.
  // Desktop independently verifies the active wallet for each request.
  const eligible = Boolean(
    pilot &&
    waveId &&
    address &&
    isAddress(address) &&
    wallet?.hasValidWalletAuth &&
    !wallet.isSigningOutAll &&
    profileId &&
    auth.isAuthenticated === true &&
    auth.isDirectProfileSession === true &&
    auth.activeProfileProxy === null &&
    !auth.fetchingProfile
  );
  const scope = eligible ? JSON.stringify([waveId, address, profileId]) : null;

  // Clear stale consent during render so switching back cannot reopen the panel.
  // The next render sees null and skips this reset.
  if (openScope !== null && openScope !== scope) {
    setOpenScope(null);
  }

  if (!scope || !waveId || !address) {
    return { items: [], panel: null };
  }

  const item: CompactMenuItem = {
    id: "wave-pilot",
    label: t(locale, "wavePilot.open"),
    icon: <LockClosedIcon className="tw-size-4" aria-hidden="true" />,
    deferUntilClosed: true,
    onSelect: () => setOpenScope(scope),
  };

  return {
    items: [item],
    panel:
      openScope === scope ? (
        <Suspense
          fallback={<span role="status">{t(locale, "wavePilot.loading")}</span>}
        >
          <Session
            key={scope}
            waveId={waveId}
            address={address}
            onClose={() => setOpenScope(null)}
          />
        </Suspense>
      ) : null,
  };
}
