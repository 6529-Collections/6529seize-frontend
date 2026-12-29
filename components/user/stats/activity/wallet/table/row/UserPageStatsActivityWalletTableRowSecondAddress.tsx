"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import "@/i18n/namespaces/user-collected-stats";
import { tRich } from "@/i18n/messages";
import type { Transaction } from "@/entities/ITransaction";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { getWalletActivityMessage } from "../../wallet-activity.messages";
import { assertUnreachable } from "@/helpers/AllowlistToolHelpers";
import { formatAddress, getProfileTargetRoute } from "@/helpers/Helpers";
import { TransactionType } from "./UserPageStatsActivityWalletTableRow";
import { usePathname } from "next/navigation";
import { USER_PAGE_TAB_IDS } from "@/components/user/layout/userTabs.config";

export default function UserPageStatsActivityWalletTableRowSecondAddress({
  transaction,
  locale = DEFAULT_LOCALE,
  type,
}: {
  readonly transaction: Transaction;
  readonly locale?: SupportedLocale | undefined;
  readonly type: TransactionType;
}) {
  const pathname = usePathname();

  const directions: Record<
    TransactionType,
    "fromAddress" | "toAddress" | null
  > = {
    [TransactionType.AIRDROPPED]: "toAddress",
    [TransactionType.RECEIVED_AIRDROP]: "fromAddress",
    [TransactionType.SEIZED]: null,
    [TransactionType.SEIZED_TO]: "toAddress",
    [TransactionType.SALE]: "toAddress",
    [TransactionType.PURCHASE]: "fromAddress",
    [TransactionType.TRANSFER_IN]: "fromAddress",
    [TransactionType.TRANSFER_OUT]: "toAddress",
    [TransactionType.BURNED]: null,
    [TransactionType.RECEIVED_BURN]: "fromAddress",
  };
  const direction = directions[type];
  const unknown = getWalletActivityMessage(
    "user.collected.stats.walletActivity.unknownAddress",
    undefined,
    locale
  );

  const getWalletDisplayAndAddress = (): {
    display: string;
    address: string;
  } => {
    switch (type) {
      case TransactionType.SEIZED:
      case TransactionType.PURCHASE:
      case TransactionType.TRANSFER_IN:
      case TransactionType.RECEIVED_BURN:
      case TransactionType.RECEIVED_AIRDROP:
        return {
          display:
            transaction.from_display ??
            formatAddress(transaction.from_address) ??
            unknown,
          address: transaction.from_address,
        };
      case TransactionType.AIRDROPPED:
      case TransactionType.SALE:
      case TransactionType.BURNED:
      case TransactionType.TRANSFER_OUT:
      case TransactionType.SEIZED_TO:
        return {
          display:
            transaction.to_display ??
            formatAddress(transaction.to_address) ??
            unknown,
          address: transaction.to_address,
        };
      default:
        assertUnreachable(type);
        return {
          display: "",
          address: "",
        };
    }
  };

  const { display, address } = getWalletDisplayAndAddress();
  const path = getProfileTargetRoute({
    handleOrWallet: address,
    pathname: pathname ?? "",
    defaultPath: USER_PAGE_TAB_IDS.COLLECTED,
  });

  const link = (
    <Link
      key="address"
      href={path}
      className="tw-font-medium tw-text-iron-300 tw-transition-colors tw-duration-200 hover:tw-text-iron-100"
    >
      {display}
    </Link>
  );
  return (
    <span className="tw-inline-flex tw-gap-x-1 tw-font-normal tw-text-iron-300">
      {direction
        ? tRich<ReactNode>(
            locale,
            `user.collected.stats.walletActivity.${direction}`,
            { address: link }
          )
        : link}
    </span>
  );
}
