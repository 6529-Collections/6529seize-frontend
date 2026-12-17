"use client";

import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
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
  const checking =
    read.isError || wave === null || (wave && wave.waveId !== waveId);
  return (
    <>
      <output className="tw-block">
        {checking
          ? t(locale, "chainIdentity.waves.create.receipt.checking")
          : t(locale, "chainIdentity.waves.create.receipt.waiting")}
        {!checking && wave && Number.isSafeInteger(wave.version) && (
          <span className="tw-ms-2 tw-inline-block">
            {t(locale, "chainIdentity.waves.create.receipt.version", {
              version: formatInteger(locale, wave.version),
            })}
          </span>
        )}
      </output>
      {!checking && <bdi className="tw-break-all tw-font-mono">{waveId}</bdi>}
    </>
  );
}
