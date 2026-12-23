import "@/i18n/namespaces/wave-drop-controls";
import { waveCountKey } from "@/components/waves/utils/waveCountKey";
import type { ApiDropReaction } from "@/generated/models/ApiDropReaction";
import { formatInteger } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import Link from "next/link";
import type { MouseEvent } from "react";

function ReactionProfiles({
  profiles,
  locale,
  hasMore,
}: {
  readonly profiles: ApiDropReaction["profiles"];
  readonly locale: MessageLocale;
  readonly hasMore: boolean;
}) {
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));
  const parts = new Intl.ListFormat(locale, {
    type: hasMore ? "unit" : "conjunction",
  }).formatToParts(byId.keys());

  return parts.map(({ type, value }) => {
    if (type === "literal") return value;
    const handle = byId.get(value)?.handle;
    if (!handle) return <span key={value}>{value}</span>;

    return (
      <Link
        key={value}
        href={`/${handle}`}
        prefetch={false}
        className="tw-text-primary-300 tw-underline hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
        onClick={(e) => e.stopPropagation()}
      >
        {handle}
      </Link>
    );
  });
}

export function ReactionTooltipContent({
  locale,
  displayProfiles,
  isDetailsLoading,
  moreCount,
  onMoreClick,
  total,
  formattedTotal,
}: {
  readonly locale: MessageLocale;
  readonly displayProfiles: ApiDropReaction["profiles"];
  readonly isDetailsLoading: boolean;
  readonly moreCount: number;
  readonly onMoreClick: (e: MouseEvent) => void;
  readonly total: number;
  readonly formattedTotal: string;
}) {
  if (displayProfiles.length === 0) {
    const key = isDetailsLoading
      ? "waves.dropControls.dropReactions.loadingReactionsStatus"
      : waveCountKey(locale, "waveDropControls.reactions.total", total);
    if (!isDetailsLoading && getMessageLocale(locale, key) === "en-US") {
      const titleKey = "waves.dropControls.dropReactions.reactionsTitle";
      return (
        <span lang={getMessageLocale(locale, titleKey)}>
          {t(locale, titleKey)} · {formatInteger(locale, total)}
        </span>
      );
    }
    return (
      <span lang={getMessageLocale(locale, key)}>
        {t(locale, key, { count: formattedTotal })}
      </span>
    );
  }

  const key =
    moreCount > 0
      ? "waveDropControls.reactions.profilesWithMore"
      : "waveDropControls.reactions.profiles";
  const pluralKey = waveCountKey(
    locale,
    "waveDropControls.reactions.more",
    moreCount
  );
  const moreKey =
    getMessageLocale(locale, pluralKey) === "en-US"
      ? "notifications.inbox.moreReactions"
      : pluralKey;
  return (
    <span lang={getMessageLocale(locale, key)}>
      {tRich(locale, key, {
        profiles: (
          <ReactionProfiles
            key="profiles"
            locale={locale}
            profiles={displayProfiles}
            hasMore={moreCount > 0}
          />
        ),
        more: (
          <button
            key="more"
            type="button"
            lang={getMessageLocale(locale, moreKey)}
            aria-haspopup="dialog"
            onClick={onMoreClick}
            className="tw-min-h-6 tw-cursor-pointer tw-border-0 tw-bg-transparent tw-p-0 tw-text-primary-300 tw-underline hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
          >
            {t(locale, moreKey, { count: formatInteger(locale, moreCount) })}
          </button>
        ),
      })}
    </span>
  );
}
