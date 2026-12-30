import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { Transaction } from "@/entities/ITransaction";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { getWalletActivityMessage } from "../../wallet-activity.messages";
import { assertUnreachable } from "@/helpers/AllowlistToolHelpers";
import { formatAddress } from "@/helpers/Helpers";
import { TransactionType } from "./UserPageStatsActivityWalletTableRow";

export default function UserPageStatsActivityWalletTableRowMainAddress({
  transaction,
  locale = DEFAULT_LOCALE,
  type,
  profile,
}: {
  readonly transaction: Transaction;
  readonly locale?: SupportedLocale | undefined;
  readonly type: TransactionType;
  readonly profile: ApiIdentity;
}) {
  const wallet = profile.wallets?.find((w) => {
    switch (type) {
      case TransactionType.RECEIVED_AIRDROP:
      case TransactionType.SEIZED:
      case TransactionType.PURCHASE:
      case TransactionType.TRANSFER_IN:
        return w.wallet.toLowerCase() === transaction.to_address.toLowerCase();
      case TransactionType.SALE:
      case TransactionType.BURNED:
      case TransactionType.TRANSFER_OUT:
        return (
          w.wallet.toLowerCase() === transaction.from_address.toLowerCase()
        );
      case TransactionType.RECEIVED_BURN:
      case TransactionType.AIRDROPPED:
      case TransactionType.SEIZED_TO:
        return false;
      default:
        assertUnreachable(type);
        return false;
    }
  });

  const getWalletDisplay = () => {
    if (
      type === TransactionType.RECEIVED_BURN ||
      type === TransactionType.AIRDROPPED ||
      type === TransactionType.SEIZED_TO
    ) {
      return getWalletActivityMessage(
        "user.collected.stats.walletActivity.nullAddress",
        undefined,
        locale
      );
    }
    if (!wallet) {
      return getWalletActivityMessage(
        "user.collected.stats.walletActivity.unknownAddress",
        undefined,
        locale
      );
    }
    return wallet.display ?? formatAddress(wallet.wallet);
  };

  const walletDisplay = getWalletDisplay();

  return (
    <span className="tw-text-[15px]/5 tw-font-medium tw-text-iron-300 sm:tw-leading-6">
      {walletDisplay}
    </span>
  );
}
