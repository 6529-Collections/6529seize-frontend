import { selectCountKey } from "@/i18n/count-key";
import type { ApiActiveWaveVote } from "@/generated/models/ApiActiveWaveVote";
import { formatDate, formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  LOCAL_DISPLAY_TIME_ZONE,
  withDisplayTimeZone,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";

export function getActiveWaveVoteLabel(
  vote: ApiActiveWaveVote,
  locale: SupportedLocale,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE
): string {
  return getActiveWaveVoteStatus(vote, locale, zone).label;
}

// Keep the icon and the localized label tied to the same deadline.
export function getActiveWaveVoteStatus(
  vote: ApiActiveWaveVote,
  locale: SupportedLocale,
  zone: DisplayTimeZone
): { kind: "submissions" | "ends" | "decision" | "open"; label: string } {
  const {
    active_submission_count: count,
    voting_ends_at: end,
    next_decision_at: decision,
  } = vote;
  if (typeof count === "number") {
    const key = selectCountKey(locale, count, {
      one: "waves.discovery.activeSubmissions.one",
      other: "waves.discovery.activeSubmissions.other",
      few: "waves.discovery.activeSubmissions.few",
    });
    return {
      kind: "submissions",
      label: t(locale, key, { count: formatInteger(locale, count) }),
    };
  }
  const deadline =
    end !== null && (decision === null || end <= decision) ? end : decision;
  if (deadline === null) {
    return { kind: "open", label: t(locale, "waves.discovery.votingOpen") };
  }
  const ends = deadline === end;
  return {
    kind: ends ? "ends" : "decision",
    label: t(
      locale,
      ends ? "waves.discovery.votingEnds" : "waves.discovery.nextDecision",
      {
        date: formatDate(
          locale,
          deadline,
          withDisplayTimeZone(zone, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })
        ),
      }
    ),
  };
}
