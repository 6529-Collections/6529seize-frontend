import type { ApiSubscriptionCoverage } from "@/generated/models/ApiSubscriptionCoverage";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { selectCountKey } from "@/i18n/count-key";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import CardCountOption from "./SubscriptionTopUpOption";

function getCoverageTopUpDescription(
  locale: ReturnType<typeof useBrowserLocale>,
  fundedDrops: number,
  tokenId: number
): string {
  const messageKey = selectCountKey(locale, fundedDrops, {
    one: "subscriptions.topUp.coversDrops.one",
    other: "subscriptions.topUp.coversDrops.many",
    few: "subscriptions.topUp.coversDrops.few",
  });
  return t(locale, messageKey, {
    count: formatInteger(locale, fundedDrops),
    token: formatInteger(locale, tokenId),
  });
}

export default function CoverageTopUpOptions({
  coverage,
  onSelect,
  selectedOption,
}: Readonly<{
  coverage: ApiSubscriptionCoverage | undefined;
  onSelect: (option: "minimum" | "recommended") => void;
  selectedOption: string | null;
}>) {
  const locale = useBrowserLocale();
  const recommendedTopUp = coverage?.recommended_top_up ?? null;
  const minimumTopUp = coverage?.minimum_top_up ?? null;
  const showMinimumTopUp =
    minimumTopUp !== null &&
    minimumTopUp.amount_eth !== recommendedTopUp?.amount_eth;

  if (recommendedTopUp === null && !showMinimumTopUp) {
    return null;
  }

  return (
    <>
      {recommendedTopUp !== null ? (
        <CardCountOption
          id="subscription-top-up-recommended"
          count={recommendedTopUp.additional_mints}
          amountEth={recommendedTopUp.amount_eth}
          badge={t(locale, "subscriptions.topUp.recommended")}
          description={getCoverageTopUpDescription(
            locale,
            recommendedTopUp.target_fully_funded_drops,
            recommendedTopUp.projected_through.token_id
          )}
          selected={selectedOption === "recommended"}
          onSelect={() => {
            onSelect("recommended");
          }}
        />
      ) : null}
      {showMinimumTopUp ? (
        <CardCountOption
          id="subscription-top-up-minimum"
          count={minimumTopUp.additional_mints}
          amountEth={minimumTopUp.amount_eth}
          badge={t(locale, "subscriptions.topUp.minimum")}
          description={getCoverageTopUpDescription(
            locale,
            minimumTopUp.resulting_fully_funded_drops,
            minimumTopUp.projected_through.token_id
          )}
          selected={selectedOption === "minimum"}
          onSelect={() => {
            onSelect("minimum");
          }}
        />
      ) : null}
    </>
  );
}
