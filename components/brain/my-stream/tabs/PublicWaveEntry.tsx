"use client";
import dynamic from "next/dynamic";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { designatedWave } from "@/lib/wave-peer/public-assignment";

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

const DirectAction = dynamic(() => import("./PublicWaveAction"), {
  ssr: false,
});

export default function PublicWaveEntry({ wave }: { readonly wave: ApiWave }) {
  const release = designatedWave();
  if (!wave.id || release?.waveUuid !== wave.id || !isPublicChat(wave))
    return null;
  return <DirectAction wave={wave} />;
}
