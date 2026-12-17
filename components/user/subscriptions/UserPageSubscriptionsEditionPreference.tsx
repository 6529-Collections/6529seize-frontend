"use client";

import { AuthContext } from "@/components/auth/Auth";
import type { SubscriptionDetails } from "@/generated/models/SubscriptionDetails";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { commonApiPost } from "@/services/api/common-api";
import { useContext, useEffect, useState, type ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/subscription-rollover";
import { formatInteger } from "@/i18n/format";
import SubscriptionSettingToggle from "./SubscriptionSettingToggle";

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

  const subscriptionEligibilityCount =
    props.details?.subscription_eligibility_count ?? 1;
  const rollover = props.details?.eligibility_rollover;
  const count = formatInteger(locale, subscriptionEligibilityCount);
  let eligibilityNote: ReactNode = t(
    locale,
    "subscriptions.settings.eligibilityBadge",
    { count }
  );
  if (props.estimatedEligibility !== undefined && !rollover) {
    eligibilityNote =
      props.estimatedEligibility === null
        ? t(locale, "subscriptions.upcoming.eligibilityPending")
        : t(locale, "subscriptions.upcoming.estimatedEligibility", {
            count: formatInteger(locale, props.estimatedEligibility),
          });
  }
  if (rollover) {
    const lastOpeningCard = rollover.next_card_position === 3;
    const values = {
      first: formatInteger(locale, rollover.next_card_position),
      last: formatInteger(locale, 3),
      from: formatInteger(locale, 4),
      count,
    };
    if (rollover.current_season_eligibility === null) {
      eligibilityNote = tRich(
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
    } else {
      eligibilityNote = t(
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
  }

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
        title: "Edition preference updated.",
        description: responseAllEditions
          ? "All eligible editions are included."
          : "One edition is included.",
      });
      props.refresh();
    } catch (e) {
      setToast({
        type: "error",
        title: "Couldn't update edition preference.",
        description: "Please try again.",
        details: getToastErrorDetails(e, "Could not set edition preference."),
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
      labelNote={props.details ? eligibilityNote : undefined}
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
