"use client";

import "@/i18n/namespaces/wave-stream-controls";
import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { designatedWave } from "@/lib/wave-peer/public-assignment";
import { deviceAudience } from "@/lib/wave-peer/public-account";
import { useDirectWaveViewer } from "./useDirectWaveViewer";

// Partial Wave queries and cache entries can omit the group or the whole scope.
type VisibleWave = {
  readonly wave?: { readonly type?: ApiWaveType };
  readonly chat?: {
    readonly enabled?: boolean;
    readonly scope?: { readonly group?: object | null };
  };
  readonly visibility?: { readonly scope?: { readonly group?: object | null } };
};

function isPublicChat(wave: VisibleWave) {
  return (
    wave.wave?.type === ApiWaveType.Chat &&
    wave.visibility?.scope?.group === null &&
    wave.chat?.scope?.group === null &&
    wave.chat.enabled === true
  );
}

const PublicWaveAction = dynamic(() => import("./PublicWaveAction"), {
  ssr: false,
});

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

// Keep the server snapshot empty. The browser audience is fixed for this page.
const subscribeNever = () => () => undefined;
const browserAudience = () => deviceAudience("6529.io");

function DirectAction({ wave }: { readonly wave: ApiWave }) {
  const audience = useSyncExternalStore(
    subscribeNever,
    browserAudience,
    () => null
  );
  const viewer = useDirectWaveViewer();
  if (!audience) return null;
  if (!viewer) return <SignInForPeerChat />;
  return (
    <PublicWaveAction
      key={[viewer.address, viewer.profileId, wave.id].join(":")}
      viewer={viewer}
      wave={wave}
      className={controlClass}
    />
  );
}

export default function PublicWaveEntry({ wave }: { readonly wave: ApiWave }) {
  const release = designatedWave();
  if (!wave.id || release?.waveUuid !== wave.id || !isPublicChat(wave))
    return null;
  return <DirectAction wave={wave} />;
}
