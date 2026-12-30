import { ChainStageDetail } from "@/components/chain-waves/ChainStageDetail";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";
import { chainEntryStageLabel } from "./useChainEntrySender";
import { chainPollPreparing } from "./useChainPollSender";

/**
 * Where an entry, and a poll, on their way to the 6529 Network are, under
 * the composer.
 */
export function ChainEntryStageLine({
  stage,
  pollStage = null,
}: {
  readonly stage: ChainEntryStage | null;
  readonly pollStage?: ChainEntryStage | null | undefined;
}) {
  return (
    <>
      <StageLine stage={stage} />
      <StageLine stage={pollStage} poll />
    </>
  );
}

/** One write's line. `preparing` is a poll's own first line. */
function StageLine({
  stage,
  poll = false,
}: {
  readonly stage: ChainEntryStage | null;
  readonly poll?: boolean;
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
        {chainEntryStageLabel(
          locale,
          stage,
          poll ? chainPollPreparing(locale) : undefined
        )}
      </ChainStageDetail>
    </p>
  );
}
