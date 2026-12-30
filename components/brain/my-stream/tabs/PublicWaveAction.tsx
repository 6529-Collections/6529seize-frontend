"use client";

import "@/i18n/namespaces/wave-stream-controls";
import dynamic from "next/dynamic";
import { hashKey, QueryClientContext } from "@tanstack/react-query";
import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useAppGrantSigner } from "@/components/auth/useAppGrantSigner";
import { MyStreamWaveQueryContext } from "@/components/brain/my-stream/MyStreamWaveQueryContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { usePageVisible } from "@/hooks/usePageVisibility";
import { getWaveQueryKey } from "@/services/api/wave-query";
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

function canPostToChat(wave: Partial<ApiWave>) {
  return (
    wave.chat?.authenticated_user_eligible === true &&
    (wave.chat.next_drop_allowed ?? null) === null
  );
}

function useWavePermission(wave: ApiWave) {
  const cache = useContext(QueryClientContext)?.getQueryCache();
  const query = useContext(MyStreamWaveQueryContext);
  const activeWave = query?.data;
  const refetch = query?.refetch;
  const visible = usePageVisible();
  const queryHash = hashKey(getWaveQueryKey(wave.id));
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!cache) return () => undefined;
      return cache.subscribe((event) => {
        if (event.query.queryHash === queryHash) notify();
      });
    },
    [cache, queryHash]
  );
  const cached = useSyncExternalStore(
    subscribe,
    () => {
      const row = cache?.get<ApiWave>(queryHash)?.state.data;
      return row ? row.id === wave.id && canPostToChat(row) : undefined;
    },
    () => undefined
  );
  useEffect(() => {
    // Sign-in purges Wave queries. A mounted header can still have the
    // signed-out row, detached from subsequent Wave Join invalidations.
    if (
      visible &&
      cache &&
      activeWave?.id === wave.id &&
      refetch &&
      cached === undefined
    ) {
      void refetch({ cancelRefetch: false });
    }
  }, [visible, cache, activeWave?.id, wave.id, refetch, cached]);
  return (
    activeWave?.id === wave.id &&
    cached === true &&
    canPostToChat(activeWave) &&
    canPostToChat(wave)
  );
}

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
  const canPost = useWavePermission(wave);
  const sign = useAppGrantSigner();
  const [selection, setSelection] = useState<PeerInstallation | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const unavailableId = useId();
  const dismiss = useCallback(() => setSelection(null), []);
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
        aria-describedby={unavailable ? unavailableId : undefined}
        type="button"
        onClick={open}
        title={t(locale, "waves.streamControls.peer.title")}
        className={className}
      >
        {t(locale, "waves.streamControls.peer.action")}
      </button>
      {unavailable && (
        <span
          id={unavailableId}
          role="status"
          className="tw-text-xs tw-text-iron-300"
        >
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
