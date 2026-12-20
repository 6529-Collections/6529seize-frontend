"use client";

import "@/i18n/namespaces/wave-stream-controls";
import dynamic from "next/dynamic";
import { useCallback, useLayoutEffect, useState } from "react";
import type { ApiWave } from "@/generated/models/ApiWave";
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

const PublicWaveDialog = dynamic(() => import("./PublicWaveDialog"));

export default function PublicWaveAction({
  wave,
  viewer,
  className,
}: {
  readonly wave: ApiWave;
  readonly viewer: PublicIdentity;
  readonly className: string;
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
        className={className}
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
