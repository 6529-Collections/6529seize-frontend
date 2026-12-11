"use client";

import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useChainCatchingUp } from "@/components/chain-identity/chainRuleVersion";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";

/**
 * Says that the 6529 Network connection is catching up, in a wave whose
 * writes go to the 6529 Network, while the gateway says it isn't ready.
 * Votes, entries and the other wave writes are refused then
 * (assertGatewayReady in lib/chain-waves/signing.ts); chat goes to 6529.io
 * and runs on. It has no close button and goes away within a minute of the
 * gateway being ready. Its status region stays mounted, empty, while the
 * wave's writes go to the 6529 Network, so a screen reader announces the
 * notice when it appears.
 */
export default function ChainCatchingUpNotice({
  className = "",
}: {
  readonly className?: string | undefined;
}) {
  const locale = useBrowserLocale();
  const chainWaves = useChainWavesActive();
  const catchingUp = useChainCatchingUp(chainWaves);
  if (!chainWaves) {
    return null;
  }
  return (
    <div
      role="status"
      aria-label={t(locale, "chainIdentity.waves.catchingUp.label")}
      data-testid="chain-catching-up-region"
    >
      {catchingUp ? (
        <section
          data-testid="chain-catching-up-notice"
          className={`tailwind-scope tw-flex tw-items-start tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-amber-500/30 tw-bg-amber-500/5 tw-px-4 tw-py-3 ${className}`.trim()}
        >
          <ExclamationTriangleIcon
            aria-hidden="true"
            className="tw-mt-0.5 tw-size-5 tw-shrink-0 tw-text-amber-300"
          />
          <p className="tw-m-0 tw-flex-1 tw-text-sm tw-leading-6 tw-text-iron-200">
            {t(locale, "chainIdentity.waves.catchingUp.notice")}
          </p>
        </section>
      ) : null}
    </div>
  );
}
