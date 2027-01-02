import type { CommunityMemberMinimal } from "@/entities/IProfile";
import { formatInteger, formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/transfer";
import { t } from "@/i18n/messages";
import TransferModalPfp from "./TransferModalPfp";

export default function TransferIdentity({
  profile,
  locale,
}: {
  readonly profile: CommunityMemberMinimal;
  readonly locale: SupportedLocale;
}) {
  return (
    <span className="tw-flex tw-min-w-0 tw-items-center tw-gap-4">
      <span className="tw-shrink-0">
        <TransferModalPfp src={profile.pfp} alt="" level={profile.level} />
      </span>
      <span className="tw-min-w-0 tw-text-start">
        <bdi className="tw-block tw-text-sm tw-font-bold tw-text-white [overflow-wrap:anywhere]">
          {[profile.handle, profile.display, profile.wallet].find(Boolean)}
        </bdi>
        <span className="tw-mt-0.5 tw-block tw-text-xs tw-font-medium tw-text-iron-300">
          {t(locale, "recipientSelector.profileStats", {
            level: formatInteger(locale, profile.level),
            tdh: formatNumber(locale, profile.tdh),
          })}
        </span>
      </span>
    </span>
  );
}
