"use client";

import "@/i18n/namespaces/wave-stream-controls";
import dynamic from "next/dynamic";
import { useCallback, useLayoutEffect, useState } from "react";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useAppGrantSigner } from "@/components/auth/useAppGrantSigner";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { peerLogin } from "@/lib/wave-peer/public-identity";
import {
  deviceAudience,
  openPeerAccount,
} from "@/lib/wave-peer/public-account";
import {
  installedPeerWave,
  type PeerInstallation,
} from "@/lib/wave-peer/public-installation";
import type { PublicIdentity } from "@/lib/wave-peer/public-scope";
import { useDirectWaveViewer } from "./useDirectWaveViewer";

const PublicWaveDialog = dynamic(() => import("./PublicWaveDialog"));
const controlClass =
  "tw-min-h-9 tw-shrink-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-400 tw-bg-iron-900 tw-px-3 tw-text-sm tw-font-semibold tw-text-iron-100 tw-transition-colors hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";

function SignInForPeerChat() {
  const locale = useBrowserLocale();
  const {
    connectionState,
    hasActiveWalletAddress,
    seizeConnect,
    seizeConnectOpen,
    isSigningOutAll,
  } = useSeizeConnectContext();
  if (
    connectionState !== "disconnected" ||
    hasActiveWalletAddress ||
    isSigningOutAll
  )
    return null;
  return (
    <button
      type="button"
      className={controlClass}
      aria-haspopup="dialog"
      disabled={seizeConnectOpen}
      aria-busy={seizeConnectOpen || undefined}
      onClick={() => seizeConnect()}
    >
      {t(locale, "waves.streamControls.peer.signIn")}
    </button>
  );
}

function PublicWaveAction({
  wave,
  viewer,
}: {
  readonly wave: ApiWave;
  readonly viewer: PublicIdentity;
}) {
  const locale = useBrowserLocale();
  const sign = useAppGrantSigner();
  const [selection, setSelection] = useState<PeerInstallation | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const dismiss = useCallback(() => setSelection(null), []);
  const canPost = wave.chat.authenticated_user_eligible === true;
  const { address, profileId } = viewer;
  useLayoutEffect(() => {
    // Capture the first eligible binding, even if the dialog is opened later.
    // This reads no network data and never registers the device.
    const origin = deviceAudience("6529.io");
    if (!origin) return;
    const site = installedPeerWave(wave.id, origin);
    if (!site) return;
    const owner = openPeerAccount(
      site.route,
      Object.freeze({ address, profileId })
    );
    if (!owner) return;
    try {
      peerLogin(owner, site);
    } finally {
      owner.close();
    }
  }, [address, profileId, wave.id]);
  function open() {
    const origin = deviceAudience("6529.io");
    const site = origin ? installedPeerWave(wave.id, origin) : null;
    setUnavailable(!site);
    setSelection(site);
  }
  return (
    <>
      <button
        aria-haspopup="dialog"
        type="button"
        onClick={open}
        title={t(locale, "waves.streamControls.peer.title")}
        className={controlClass}
      >
        {t(locale, "waves.streamControls.peer.action")}
      </button>
      {unavailable && (
        <span role="status" className="tw-text-xs tw-text-iron-300">
          {t(locale, "waves.streamControls.peer.offline")}
        </span>
      )}
      {selection && (
        <PublicWaveDialog
          viewer={viewer}
          installation={selection}
          onClose={dismiss}
          canPost={canPost}
          sign={sign}
        />
      )}
    </>
  );
}

export default function DirectAction({ wave }: { readonly wave: ApiWave }) {
  const viewer = useDirectWaveViewer();
  if (!deviceAudience("6529.io")) return null;
  if (!viewer) return <SignInForPeerChat />;
  return (
    <PublicWaveAction
      key={[viewer.address, viewer.profileId, wave.id].join(":")}
      viewer={viewer}
      wave={wave}
    />
  );
}
