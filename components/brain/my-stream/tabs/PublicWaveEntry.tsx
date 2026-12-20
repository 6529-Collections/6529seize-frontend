"use client";
import dynamic from "next/dynamic";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { designatedWave } from "@/lib/wave-peer/public-assignment";

const DirectAction = dynamic(() => import("./PublicWaveAction"), {
  ssr: false,
});

export default function PublicWaveEntry({ wave }: { readonly wave: ApiWave }) {
  const release = designatedWave();
  if (
    !release ||
    release.waveUuid !== wave.id ||
    wave.wave?.type !== ApiWaveType.Chat ||
    wave.visibility?.scope?.group !== null ||
    wave.chat?.scope?.group !== null ||
    wave.chat.enabled !== true
  )
    return null;
  return <DirectAction wave={wave} />;
}
