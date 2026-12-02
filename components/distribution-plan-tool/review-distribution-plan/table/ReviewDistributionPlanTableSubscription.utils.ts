import "@/i18n/namespaces/emma";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { areEqualAddresses } from "@/helpers/Helpers";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/emma";

export const isSubscriptionsAdmin = (
  connectedProfile: ApiIdentity | null,
  distributionAdminWallets: string[] = []
) => {
  const connectedWallets =
    connectedProfile?.wallets?.map((wallet) => wallet.wallet) ?? [];
  return connectedWallets.some((wallet) =>
    distributionAdminWallets.some((adminWallet) =>
      areEqualAddresses(adminWallet, wallet)
    )
  );
};

export function formatAssetCount(
  locale: SupportedLocale,
  one: MessageKey,
  other: MessageKey,
  count: number
): string {
  return t(
    locale,
    selectPluralCategory(locale, count) === "one" ? one : other,
    {
      count: formatInteger(locale, count),
    }
  );
}

export function formatAirdropCounts(
  locale: SupportedLocale,
  wallets: number,
  tokens: number
): string {
  return t(locale, "emma.review.assetCount", {
    wallets: formatAssetCount(
      locale,
      "emma.review.walletsOne",
      "emma.review.walletsOther",
      wallets
    ),
    tokens: formatAssetCount(
      locale,
      "emma.review.tokensOne",
      "emma.review.tokensOther",
      tokens
    ),
  });
}
