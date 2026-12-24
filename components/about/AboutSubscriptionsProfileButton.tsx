"use client";

import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useProfileSubscriptionsNavigation } from "@/components/user/subscriptions/useProfileSubscriptionsNavigation";
import Button from "@/components/utils/button/Button";
import ButtonLink from "@/components/utils/button/ButtonLink";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";
import { ArrowRightIcon } from "@heroicons/react/24/outline";

const SUBSCRIPTION_ACTION_CLASS =
  "!tw-h-auto tw-min-h-10 tw-max-w-full !tw-whitespace-normal tw-py-2 tw-text-center [overflow-wrap:anywhere]";

type SubscriptionActionVariant = "blue" | "white";

export default function AboutSubscriptionsProfileButton({
  variant = "blue",
}: {
  readonly variant?: SubscriptionActionVariant;
}) {
  const locale = useBrowserLocale();
  const {
    canNavigateToProfileSubscriptionsDirectly,
    isConnecting,
    openProfileSubscriptions,
    profileSubscriptionsHref,
  } = useProfileSubscriptionsNavigation();
  const { hideNftPurchasing: hideSubscriptions } = useNftPurchasingVisibility();

  if (hideSubscriptions) {
    return null;
  }

  const handleOpenProfileSubscriptions = () => {
    openProfileSubscriptions().catch((error: unknown) => {
      console.error("Failed to open profile subscriptions", error);
    });
  };
  const actionKey = canNavigateToProfileSubscriptionsDirectly
    ? "home.mintSubscriptions.manageSubscriptionsLink"
    : "home.mintSubscriptions.connectToSubscribe";
  const subscriptionActionLabel = t(locale, actionKey);
  const actionLanguage = getMessageLocale(locale, actionKey);
  const directProfileSubscriptionsHref =
    canNavigateToProfileSubscriptionsDirectly
      ? profileSubscriptionsHref
      : undefined;
  const buttonVariant = variant === "white" ? "primary" : "action";
  const buttonContent = (
    <>
      {subscriptionActionLabel}
      {profileSubscriptionsHref && (
        <ArrowRightIcon className="tw-size-4" aria-hidden="true" />
      )}
    </>
  );

  if (directProfileSubscriptionsHref) {
    return (
      <ButtonLink
        lang={actionLanguage}
        href={directProfileSubscriptionsHref}
        variant={buttonVariant}
        size="md"
        className={SUBSCRIPTION_ACTION_CLASS}
      >
        {buttonContent}
      </ButtonLink>
    );
  }

  return (
    <Button
      lang={actionLanguage}
      type="button"
      loading={isConnecting}
      onClick={handleOpenProfileSubscriptions}
      variant={buttonVariant}
      size="md"
      className={SUBSCRIPTION_ACTION_CLASS}
    >
      {buttonContent}
    </Button>
  );
}
