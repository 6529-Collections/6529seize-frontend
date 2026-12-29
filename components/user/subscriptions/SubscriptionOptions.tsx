"use client";

import { useScrollToHashOnMount } from "@/hooks/useScrollToHashOnMount";
import type { ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import CommitmentTrial from "./CommitmentTrial";
import { trialText } from "./commitmentTrial.en-US";
import UserPageSubscriptionsSection from "./UserPageSubscriptionsSection";

export default function SubscriptionOptions({
  coverage,
  settings,
  learnMore,
}: Readonly<{
  coverage: ReactNode;
  settings: ReactNode;
  learnMore: ReactNode;
}>) {
  const locale = useBrowserLocale();
  useScrollToHashOnMount("profile-subscriptions", {
    focusId: "profile-subscriptions-title",
  });
  return (
    <div className="tw-grid tw-min-w-0 tw-grid-cols-1 tw-items-start tw-gap-6 lg:tw-col-span-2">
      <CommitmentTrial />
      <div className="tw-min-w-0" lang="en-US" dir="ltr">
        <UserPageSubscriptionsSection
          id="profile-subscriptions"
          title={trialText["subscriptions.trial.flexTitle"]}
          headerClassName="tw-min-h-11"
          titleAside={
            <span className="tw-rounded-full tw-bg-emerald-400/10 tw-px-2.5 tw-py-1 tw-text-xs tw-font-semibold tw-text-emerald-300">
              {trialText["subscriptions.trial.live"]}
            </span>
          }
        >
          <div className="tw-grid tw-gap-2 tw-text-sm tw-leading-6 tw-text-iron-200">
            <p className="tw-m-0">{trialText["subscriptions.trial.flex"]}</p>
            <p className="tw-m-0 tw-text-amber-200">
              {trialText["subscriptions.trial.funding"]}
            </p>
          </div>
          <div
            lang={locale}
            dir="auto"
            className="tw-mt-3 tw-grid tw-min-w-0 tw-grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] tw-gap-6"
          >
            {coverage}
            <div className="tw-min-w-0">{settings}</div>
          </div>
          <div lang={locale} dir="auto" className="tw-mt-2">
            {learnMore}
          </div>
        </UserPageSubscriptionsSection>
      </div>
    </div>
  );
}
