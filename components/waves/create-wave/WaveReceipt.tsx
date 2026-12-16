"use client";

import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";

// A receipt is public metadata only. Only a successful site lookup may open
// the Wave or reveal its contents. Reread on each replacement block.
export default function WaveReceipt({ waveId }: { readonly waveId: Hex }) {
  const locale = useBrowserLocale();
  const read = useQuery({
    queryKey: [QueryKey.DROP, "chain-wave-receipt", waveId],
    queryFn: ({ signal }) => wavesGateway.getWave(waveId, signal),
    retry: false,
  });
  const wave = read.data;
  if (read.isError || wave === null || (wave && wave.waveId !== waveId))
    return <>{t(locale, "chainIdentity.waves.create.receipt.checking")}</>;
  return (
    <>
      {t(locale, "chainIdentity.waves.create.receipt.waiting")}{" "}
      <bdi className="tw-break-all tw-font-mono">{waveId}</bdi>
      {wave && Number.isSafeInteger(wave.version) && (
        <>
          {" "}
          ·{" "}
          {t(locale, "chainIdentity.waves.create.receipt.version", {
            version: wave.version.toLocaleString(locale),
          })}
        </>
      )}
    </>
  );
}
