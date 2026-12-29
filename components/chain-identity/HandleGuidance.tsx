"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { useChainRuleVersion } from "./chainRuleVersion";
import { useChainClock } from "./useChainClock";

// Only the announcement expires. Eligibility always comes from the Network.
const ESTIMATE_END = Date.UTC(2027, 0, 1);

export default function HandleGuidance() {
  const version = useChainRuleVersion();
  const now = useChainClock();
  const locale = useBrowserLocale();
  if (version === null || version < 19) return null;
  return (
    <div className="tw-mt-3 tw-space-y-2 tw-break-words tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm tw-leading-5 tw-text-iron-200">
      {version >= 21 ? (
        <p className="tw-m-0">{t(locale, "chainIdentity.onboarding.active")}</p>
      ) : (
        <>
          <p className="tw-m-0">{t(locale, "chainIdentity.onboarding.now")}</p>
          <p className="tw-mb-0 tw-font-semibold tw-text-iron-50">
            {t(
              locale,
              now < ESTIMATE_END
                ? "chainIdentity.onboarding.soon"
                : "chainIdentity.onboarding.planned"
            )}
          </p>
          <p className="tw-mb-0">
            {t(locale, "chainIdentity.onboarding.next")}
          </p>
        </>
      )}
    </div>
  );
}
