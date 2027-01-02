"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { textDirection } from "@/i18n/direction";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { useChainRuleVersion } from "./chainRuleVersion";
import { useChainClock } from "./useChainClock";

// Only the announcement expires. Eligibility always comes from the Network.
const ESTIMATE_END = Date.UTC(2027, 0, 1);

/** Keep the hyphen on the right of T without introducing hidden characters into copied names. */
export function handleText(locale: string, text: string) {
  if (textDirection(locale) !== "rtl") return text;
  const match = /T-(?:riverboat)?/u.exec(text);
  if (!match) return text;
  return (
    <>
      {text.slice(0, match.index)}
      <bdi dir="ltr">{match[0]}</bdi>
      {text.slice(match.index + match[0].length)}
    </>
  );
}

export default function HandleGuidance({
  tdhId,
}: { readonly tdhId?: string } = {}) {
  const version = useChainRuleVersion();
  const now = useChainClock();
  const locale = useBrowserLocale();
  if (version === null || version < 19) return null;
  return (
    <div className="tw-mt-3 tw-space-y-2 tw-break-words tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm tw-leading-5 tw-text-iron-200">
      {version >= 21 ? (
        <p className="tw-m-0">
          {handleText(locale, t(locale, "chainIdentity.onboarding.active"))}
        </p>
      ) : (
        <>
          <p id={tdhId} className="tw-m-0">
            {t(locale, "chainIdentity.onboarding.now")}
          </p>
          <p className="tw-mb-0 tw-font-semibold tw-text-iron-50">
            {t(
              locale,
              now < ESTIMATE_END
                ? "chainIdentity.onboarding.soon"
                : "chainIdentity.onboarding.planned"
            )}
          </p>
          <p className="tw-mb-0">
            {handleText(locale, t(locale, "chainIdentity.onboarding.next"))}
          </p>
        </>
      )}
    </div>
  );
}
