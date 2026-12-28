"use client";

import GuidanceButton from "@/components/utils/tooltip/GuidanceButton";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-identity-statements";

export default function UserPageIdentityStatementsGuidance() {
  const locale = useBrowserLocale();
  return (
    <GuidanceButton label={t(locale, "user.profile.identity.statements.help")}>
      <div className="tw-max-h-[calc(100dvh-3rem)] tw-overflow-y-auto tw-py-1 tw-font-normal tw-text-iron-300">
        <p className="tw-m-0 tw-mb-2">
          {t(locale, "user.profile.identity.statements.sources")}
        </p>
        <ul className="tw-m-0 tw-list-disc tw-space-y-1 tw-pl-4">
          <li>{t(locale, "user.profile.identity.statements.optional")}</li>
          <li>
            {t(locale, "user.profile.identity.statements.permanentlyPublic")}
          </li>
          <li>
            {t(
              locale,
              "user.profile.identity.statements.socialAccountsDisclaimer"
            )}
          </li>
          <li>
            {t(locale, "user.profile.identity.statements.communityRates")}
          </li>
        </ul>
      </div>
    </GuidanceButton>
  );
}
