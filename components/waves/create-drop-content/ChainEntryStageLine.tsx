import { ChainStageDetail } from "@/components/chain-waves/ChainStageDetail";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";
import { chainEntryStageLabel } from "./useChainEntrySender";

/** Where an entry on its way to the 6529 Network is, under the composer. */
export function ChainEntryStageLine({
  stage,
}: {
  readonly stage: ChainEntryStage | null;
}) {
  const locale = useBrowserLocale();
  if (stage === null) {
    return null;
  }
  return (
    <p
      role="status"
      className="tw-mb-0 tw-mt-1 tw-px-1 tw-text-xs tw-leading-5 tw-text-iron-400"
    >
      <ChainStageDetail
        detail={
          stage === "in_block" ? inBlockWords(locale).detailInBlock : null
        }
      >
        {chainEntryStageLabel(locale, stage)}
      </ChainStageDetail>
    </p>
  );
}
