"use client";

import { selectCountKey } from "@/i18n/count-key";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { formatInteger } from "@/i18n/format";
import { useIdentityActivity } from "@/hooks/useIdentityActivity";
import type { ReactNode } from "react";
import { buildUserPageBrainActivityViewModel } from "./userPageBrainActivity.helpers";
import {
  UserPageBrainActivityHeatmap,
  UserPageBrainActivityHeatmapLoading,
} from "./UserPageBrainActivityHeatmap";
import { getProfileWaveIdentity } from "./userPageBrainSidebar.helpers";

function ActivityCardFrame({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <section
      className="tw-relative tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/15 tw-bg-black tw-py-3 tw-shadow-2xl"
      aria-labelledby="brain-activity-heading"
      data-testid="brain-activity-card"
    >
      {children}
    </section>
  );
}

function ActivityCardHeader({
  periodLabel,
  totalDrops,
}: Readonly<{
  periodLabel?: string | undefined;
  totalDrops?: number | undefined;
}>) {
  const locale = useBrowserLocale();

  return (
    <div className="tw-mb-2 tw-flex tw-flex-col tw-gap-y-2 tw-px-4 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between md:tw-px-5 gap-x-4">
      <div className="tw-min-w-0">
        <h3
          id="brain-activity-heading"
          className="tw-m-0 tw-text-[15px]/5 tw-font-semibold tw-tracking-wide tw-text-iron-100"
        >
          {t(locale, "profileDisplay.controls.activityHeading")}
        </h3>
      </div>
      {periodLabel && totalDrops !== undefined && (
        <div className="tw-text-meta/4 tw-font-normal tw-tabular-nums tw-text-iron-500 sm:tw-max-w-none sm:tw-text-right">
          {t(
            locale,
            selectCountKey(locale, totalDrops, {
              one: "profileDisplay.activity.singleSummary",
              other: "profileDisplay.activity.summary",
            }),
            { count: formatInteger(locale, totalDrops) }
          )}
        </div>
      )}
    </div>
  );
}

export default function UserPageBrainActivity({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const identity = getProfileWaveIdentity(profile);
  const activityQuery = useIdentityActivity({
    identity,
    enabled: identity.length > 0,
  });

  if (!identity) {
    return null;
  }

  const activity = activityQuery.data
    ? buildUserPageBrainActivityViewModel(activityQuery.data, locale)
    : null;
  const periodLabel = activity?.periodLabel;
  const totalDrops = activity?.totalDrops;

  let content: ReactNode;

  if (activityQuery.status === "pending") {
    content = <UserPageBrainActivityHeatmapLoading />;
  } else if (activityQuery.status === "error") {
    content = (
      <p className="tw-m-0 tw-px-4 tw-text-[15px]/5 tw-font-normal tw-text-iron-300 md:tw-px-5">
        {t(locale, "profileDisplay.activity.loadError")}
      </p>
    );
  } else if (activity && activity.totalDrops > 0) {
    content = <UserPageBrainActivityHeatmap activity={activity} />;
  } else {
    content = (
      <p className="tw-m-0 tw-px-4 tw-text-meta/5 tw-font-normal tw-italic tw-text-iron-500 md:tw-px-5">
        {t(locale, "profileDisplay.activity.empty")}
      </p>
    );
  }

  return (
    <ActivityCardFrame>
      <ActivityCardHeader periodLabel={periodLabel} totalDrops={totalDrops} />
      {content}
    </ActivityCardFrame>
  );
}
