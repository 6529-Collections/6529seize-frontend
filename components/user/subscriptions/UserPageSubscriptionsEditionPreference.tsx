"use client";
import "@/i18n/namespaces/profile-display";

import { AuthContext } from "@/components/auth/Auth";
import type { SubscriptionDetails } from "@/generated/models/SubscriptionDetails";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { commonApiPost } from "@/services/api/common-api";
import { useContext, useEffect, useState, type ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/subscription-rollover";
import { formatInteger } from "@/i18n/format";
import SubscriptionSettingToggle from "./SubscriptionSettingToggle";

function getEligibilityNote(
  locale: SupportedLocale,
  details: SubscriptionDetails,
  estimate: number | null | undefined
): ReactNode {
  const rollover = details.eligibility_rollover;
  const count = formatInteger(locale, details.subscription_eligibility_count);
  if (!rollover) {
    if (estimate === undefined)
      return t(locale, "subscriptions.settings.eligibilityBadge", { count });
    if (estimate === null)
      return t(locale, "subscriptions.upcoming.eligibilityPending");
    return t(locale, "subscriptions.upcoming.estimatedEligibility", {
      count: formatInteger(locale, estimate),
    });
  }

  const lastOpeningCard = rollover.next_card_position === 3;
  const values = {
    first: formatInteger(locale, rollover.next_card_position),
    last: formatInteger(locale, 3),
    from: formatInteger(locale, 4),
    count,
  };
  if (rollover.current_season_eligibility === null) {
    return tRich(
      locale,
      lastOpeningCard
        ? "subscriptions.settings.eligibilityRolloverLastOpeningCardPending"
        : "subscriptions.settings.eligibilityRolloverPending",
      {
        ...values,
        pending: (
          <span key="pending">
            <span aria-hidden="true">—</span>
            <span className="tw-sr-only">
              {t(locale, "subscriptions.upcoming.eligibilityPending")}
            </span>
          </span>
        ),
      }
    );
  }
  return t(
    locale,
    lastOpeningCard
      ? "subscriptions.settings.eligibilityRolloverLastOpeningCard"
      : "subscriptions.settings.eligibilityRollover",
    {
      ...values,
      current: formatInteger(locale, rollover.current_season_eligibility),
    }
  );
}

export default function UserPageSubscriptionsEditionPreference(
  props: Readonly<{
    profileKey: string;
    details: SubscriptionDetails | undefined;
    readonly: boolean;
    refresh: () => void;
    layout?: "row" | "inline";
    error?: boolean | undefined;
    estimatedEligibility?: number | null | undefined;
  }>
) {
  const locale = useBrowserLocale();
  const { requestAuth, setToast } = useContext(AuthContext);

  const [isAllEditions, setIsAllEditions] = useState<boolean>(false);
  const [isUpdatingAllEditions, setIsUpdatingAllEditions] =
    useState<boolean>(false);
  const isDisabled = props.readonly || isUpdatingAllEditions || !props.details;

  useEffect(() => {
    setIsAllEditions(props.details?.subscribe_all_editions ?? false);
  }, [props.details?.subscribe_all_editions]);

  const setEditionPreference = async (allEditions: boolean): Promise<void> => {
    if (isDisabled || allEditions === isAllEditions) {
      return;
    }
    setIsUpdatingAllEditions(true);
    try {
      const { success } = await requestAuth();
      if (!success) {
        return;
      }
      interface SubscribeAllEditionsBody {
        subscribe_all_editions: boolean;
      }
      const response = await commonApiPost<
        SubscribeAllEditionsBody,
        SubscribeAllEditionsBody
      >({
        endpoint: `subscriptions/${props.profileKey}/subscribe-all-editions`,
        body: {
          subscribe_all_editions: allEditions,
        },
      });
      const responseAllEditions = response.subscribe_all_editions;
      setIsAllEditions(responseAllEditions);
      setToast({
        type: "success",
        title: t(locale, "profileDisplay.editionPreferenceUpdated"),
        description: responseAllEditions
          ? t(locale, "profileDisplay.allEligibleEditionsIncluded")
          : t(locale, "profileDisplay.oneEditionIncluded"),
      });
      props.refresh();
    } catch (e) {
      setToast({
        type: "error",
        title: t(locale, "profileDisplay.editionPreferenceUpdateFailed"),
        description: t(locale, "profileDisplay.retryPrompt"),
        details: getToastErrorDetails(
          e,
          t(locale, "profileDisplay.editionPreferenceUpdateFailed")
        ),
      });
    } finally {
      setIsUpdatingAllEditions(false);
    }
  };

  const description = t(
    locale,
    isAllEditions
      ? "subscriptions.settings.allDescription"
      : "subscriptions.settings.oneDescription"
  );

  return (
    <SubscriptionSettingToggle
      layout={props.layout ?? "row"}
      label={t(locale, "subscriptions.settings.editions")}
      labelNote={
        props.details
          ? getEligibilityNote(
              locale,
              props.details,
              props.estimatedEligibility
            )
          : undefined
      }
      checked={
        props.readonly
          ? (props.details?.subscribe_all_editions ?? false)
          : isAllEditions
      }
      readOnly={props.readonly}
      loading={!props.details && !props.error}
      unavailable={!props.details && props.error}
      disabled={isDisabled}
      busy={isUpdatingAllEditions}
      onChange={() => {
        void setEditionPreference(!isAllEditions);
      }}
      offLabel={t(locale, "subscriptions.coverage.editions.one")}
      onLabel={t(locale, "subscriptions.settings.all")}
      ariaLabel={t(locale, "subscriptions.coverage.editions.all")}
      description={!props.readonly && props.details ? description : undefined}
    />
  );
}
