"use client";

import { getNextGenIconUrl } from "@/components/nextGen/collections/nextgenToken/NextGenTokenImage";
import { normalizeNextgenTokenID } from "@/components/nextGen/nextgen_helpers";
import type { NFTLite } from "@/entities/INFT";
import EtherscanIcon from "@/components/user/utils/icons/EtherscanIcon";
import CommonTimeAgo from "@/components/utils/CommonTimeAgo";
import {
  GRADIENT_CONTRACT,
  MANIFOLD,
  MEMELAB_CONTRACT,
  MEMES_CONTRACT,
  NULL_ADDRESS,
  NULL_DEAD_ADDRESS,
} from "@/constants/constants";
import type { NextGenCollection } from "@/entities/INextgen";
import type { Transaction } from "@/entities/ITransaction";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { textDirection } from "@/i18n/direction";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/user-collected-stats";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import {
  areEqualAddresses,
  isGradientsContract,
  isMemeLabContract,
  isMemesContract,
  isNextgenContract,
} from "@/helpers/Helpers";
import { buildTooltipId, TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import ProfileCollectedActivityLink from "@/components/user/collected/ProfileCollectedActivityLink";
import Image from "next/image";
import { Fragment, type ReactNode, useEffect, useState } from "react";
import { Tooltip } from "react-tooltip";
import UserPageStatsActivityWalletTableRowGas from "./UserPageStatsActivityWalletTableRowGas";
import UserPageStatsActivityWalletTableRowIcon from "./UserPageStatsActivityWalletTableRowIcon";
import UserPageStatsActivityWalletTableRowMainAddress from "./UserPageStatsActivityWalletTableRowMainAddress";
import UserPageStatsActivityWalletTableRowRoyalties from "./UserPageStatsActivityWalletTableRowRoyalties";
import UserPageStatsActivityWalletTableRowSecondAddress from "./UserPageStatsActivityWalletTableRowSecondAddress";
import { getWalletActivityMessage } from "../../wallet-activity.messages";

export enum TransactionType {
  AIRDROPPED = "AIRDROPPED",
  RECEIVED_AIRDROP = "RECEIVED_AIRDROP",
  SEIZED = "SEIZED",
  SEIZED_TO = "SEIZED_TO",
  SALE = "SALE",
  PURCHASE = "PURCHASE",
  TRANSFER_IN = "TRANSFER_IN",
  TRANSFER_OUT = "TRANSFER_OUT",
  BURNED = "BURNED",
  RECEIVED_BURN = "RECEIVED_BURN",
}

const ACTIVITY_KEYS: Record<TransactionType, MessageKey> = {
  [TransactionType.RECEIVED_AIRDROP]:
    "user.collected.stats.walletActivity.action.receivedAirdrop",
  [TransactionType.SEIZED]: "user.collected.stats.walletActivity.action.seized",
  [TransactionType.SEIZED_TO]:
    "user.collected.stats.walletActivity.action.seizedTo",
  [TransactionType.SALE]: "user.collected.stats.walletActivity.action.sold",
  [TransactionType.PURCHASE]:
    "user.collected.stats.walletActivity.action.purchased",
  [TransactionType.TRANSFER_IN]:
    "user.collected.stats.walletActivity.action.received",
  [TransactionType.TRANSFER_OUT]:
    "user.collected.stats.walletActivity.action.transferred",
  [TransactionType.BURNED]: "user.collected.stats.walletActivity.action.burned",
  [TransactionType.RECEIVED_BURN]:
    "user.collected.stats.walletActivity.action.receivedBurn",
  [TransactionType.AIRDROPPED]:
    "user.collected.stats.walletActivity.action.airdropped",
};

const NULL_AND_DEAD_ADDRESSES = [NULL_ADDRESS, NULL_DEAD_ADDRESS].map((w) =>
  w.toLowerCase()
);
const MINTING_ADDRESSES = [NULL_ADDRESS, MANIFOLD].map((w) => w.toLowerCase());

export default function UserPageStatsActivityWalletTableRow({
  transaction,
  profile,
  memes,
  memeLab,
  nextgenCollections,
  locale = DEFAULT_LOCALE,
}: {
  readonly transaction: Transaction;
  readonly profile: ApiIdentity;
  readonly memes: NFTLite[];
  readonly memeLab: NFTLite[];
  readonly nextgenCollections: NextGenCollection[];
  readonly locale?: SupportedLocale | undefined;
}) {
  const getShowRoyalties = (): boolean => {
    if (!transaction.value) {
      return false;
    }

    if (areEqualAddresses(transaction.from_address, NULL_ADDRESS)) {
      return false;
    }

    if (areEqualAddresses(transaction.from_address, NULL_DEAD_ADDRESS)) {
      return false;
    }

    if (areEqualAddresses(transaction.from_address, MANIFOLD)) {
      return false;
    }

    if (!transaction.royalties) {
      return false;
    }

    return true;
  };

  const showRoyalties = getShowRoyalties();

  const [consolidatedAddresses, setConsolidatedAddresses] = useState<string[]>(
    profile.wallets?.map((w) => w.wallet.toLowerCase()) ?? []
  );

  useEffect(
    () =>
      setConsolidatedAddresses(
        profile.wallets?.map((w) => w.wallet.toLowerCase()) ?? []
      ),
    [profile]
  );

  const includingAddresses = ({
    address,
    addresses,
  }: {
    readonly address: string;
    readonly addresses: string[];
  }): boolean =>
    addresses.some((a) =>
      areEqualAddresses(a.toLowerCase(), address.toLowerCase())
    );

  const getAirDropType = (): TransactionType =>
    profile.wallets?.some((w) =>
      includingAddresses({
        address: w.wallet,
        addresses: NULL_AND_DEAD_ADDRESSES,
      })
    )
      ? TransactionType.AIRDROPPED
      : TransactionType.RECEIVED_AIRDROP;

  const getMintingType = (): TransactionType =>
    profile.wallets?.some((w) =>
      includingAddresses({
        address: w.wallet,
        addresses: MINTING_ADDRESSES,
      })
    )
      ? TransactionType.SEIZED_TO
      : TransactionType.SEIZED;

  const getBurnType = (): TransactionType =>
    profile.wallets?.some((w) =>
      includingAddresses({
        address: w.wallet,
        addresses: NULL_AND_DEAD_ADDRESSES,
      })
    )
      ? TransactionType.RECEIVED_BURN
      : TransactionType.BURNED;

  const getType = (): TransactionType => {
    if (
      areEqualAddresses(NULL_ADDRESS, transaction.from_address) &&
      !transaction.value
    ) {
      return getAirDropType();
    }

    if (
      includingAddresses({
        address: transaction.from_address,
        addresses: MINTING_ADDRESSES,
      })
    ) {
      return getMintingType();
    }

    if (
      includingAddresses({
        address: transaction.to_address,
        addresses: NULL_AND_DEAD_ADDRESSES,
      })
    ) {
      return getBurnType();
    }

    if (
      transaction.value &&
      consolidatedAddresses.includes(transaction.to_address.toLowerCase())
    ) {
      return TransactionType.PURCHASE;
    }

    if (
      transaction.value &&
      consolidatedAddresses.includes(transaction.from_address.toLowerCase())
    ) {
      return TransactionType.SALE;
    }

    if (consolidatedAddresses.includes(transaction.to_address.toLowerCase())) {
      return TransactionType.TRANSFER_IN;
    }
    return TransactionType.TRANSFER_OUT;
  };

  const type = getType();
  const etherscanTooltipId = buildTooltipId(
    "wallet-activity-etherscan",
    transaction.transaction,
    transaction.token_id,
    transaction.from_address,
    transaction.to_address
  );
  const etherscanLabel = getWalletActivityMessage(
    "user.collected.stats.walletActivity.etherscanLinkLabel",
    undefined,
    locale
  );

  let nftLite: NFTLite | undefined | null = null;
  if (isMemesContract(transaction.contract)) {
    nftLite = memes.find((m) => m.id === transaction.token_id);
  } else if (isMemeLabContract(transaction.contract)) {
    nftLite = memeLab.find((m) => m.id === transaction.token_id);
  }

  const showAnotherSide = [
    TransactionType.PURCHASE,
    TransactionType.SALE,
    TransactionType.TRANSFER_IN,
    TransactionType.TRANSFER_OUT,
    TransactionType.RECEIVED_BURN,
    TransactionType.AIRDROPPED,
    TransactionType.SEIZED_TO,
  ].includes(type);

  const value = transaction.value;

  const getPath = (): string => {
    if (areEqualAddresses(MEMES_CONTRACT, transaction.contract)) {
      return `/the-memes/${transaction.token_id}`;
    }
    if (areEqualAddresses(GRADIENT_CONTRACT, transaction.contract)) {
      return `/6529-gradient/${transaction.token_id}`;
    }
    if (areEqualAddresses(MEMELAB_CONTRACT, transaction.contract)) {
      return `/meme-lab/${transaction.token_id}`;
    }
    if (isNextgenContract(transaction.contract)) {
      return `/nextgen/token/${transaction.token_id}`;
    }
    return "";
  };

  const getLinkContent = () => {
    let name;
    if (isMemesContract(transaction.contract)) {
      name = `${nftLite?.name} (The Memes #${transaction.token_id})`;
    }
    if (isMemeLabContract(transaction.contract)) {
      name = `${nftLite?.name} (MemeLab #${transaction.token_id})`;
    }
    if (isNextgenContract(transaction.contract)) {
      const normalizedToken = normalizeNextgenTokenID(transaction.token_id);
      const collectionName =
        nextgenCollections.find((c) => c.id === normalizedToken.collection_id)
          ?.name ?? `NextGen #${normalizedToken.collection_id}`;
      name = `${collectionName} #${normalizedToken.token_id}`;
    }
    if (isGradientsContract(transaction.contract)) {
      name = `6529 Gradient #${transaction.token_id}`;
    }

    return name;
  };

  const getImageSrc = () => {
    let src = nftLite?.icon ?? "";
    if (isNextgenContract(transaction.contract)) {
      src = getNextGenIconUrl(transaction.token_id);
    }
    if (isGradientsContract(transaction.contract)) {
      src = `https://d3lqz0a4bldqgf.cloudfront.net/images/scaled_x60/${GRADIENT_CONTRACT.toLowerCase()}/${
        transaction.token_id
      }.WEBP`;
    }
    return src;
  };

  const showValue = (): boolean => {
    if (!value) {
      return false;
    }
    if (type === TransactionType.RECEIVED_BURN) {
      return false;
    }

    if (type === TransactionType.BURNED) {
      return false;
    }

    if (type === TransactionType.RECEIVED_AIRDROP) {
      return false;
    }

    if (type === TransactionType.AIRDROPPED) {
      return false;
    }

    return true;
  };

  const wallet = (
    <UserPageStatsActivityWalletTableRowMainAddress
      key="wallet"
      transaction={transaction}
      type={type}
      profile={profile}
      locale={locale}
    />
  );
  const imageSrc = getImageSrc();
  const item = (
    <Fragment key="item">
      {transaction.token_count > 1 && (
        <span className="tw-whitespace-nowrap tw-text-[15px]/6 tw-font-medium tw-tabular-nums tw-text-iron-300">
          x
          {locale === DEFAULT_LOCALE
            ? transaction.token_count
            : formatInteger(locale, transaction.token_count)}
        </span>
      )}
      <span className="tw-whitespace-nowrap tw-text-[15px]/5 tw-font-medium sm:tw-leading-6">
        <ProfileCollectedActivityLink
          activityKey={`wallet-${transaction.from_address}-${transaction.to_address}-${transaction.transaction}-${transaction.token_id}`}
          className="tw-text-iron-300 tw-transition-colors tw-duration-200 hover:tw-text-iron-100"
          href={getPath()}
        >
          {getLinkContent()}
        </ProfileCollectedActivityLink>
      </span>
      {imageSrc && (
        <Image
          unoptimized
          width={40}
          height={40}
          loading="eager"
          className="tw-ms-1 tw-h-auto tw-max-h-10 tw-w-auto tw-min-w-10 tw-flex-shrink-0 tw-rounded-sm tw-bg-iron-800 tw-object-contain tw-ring-1 tw-ring-white/10"
          src={imageSrc}
          alt={nftLite?.name ?? ""}
        />
      )}
    </Fragment>
  );
  const counterparty = showAnotherSide ? (
    <span
      key="counterparty"
      className="tw-whitespace-nowrap tw-text-[15px]/5 tw-font-medium tw-text-iron-300 sm:tw-leading-6"
    >
      <UserPageStatsActivityWalletTableRowSecondAddress
        type={type}
        transaction={transaction}
        locale={locale}
      />
    </span>
  ) : null;
  const price = showValue() ? (
    <span
      key="price"
      className="tw-inline-flex tw-items-center tw-gap-x-0.5 tw-whitespace-nowrap tw-text-[15px]/5 tw-font-normal tw-text-iron-300 sm:tw-leading-6"
    >
      {tRich<ReactNode>(
        locale,
        "user.collected.stats.walletActivity.forAmount",
        {
          amount: (
            <span key="amount" className="tw-inline-flex tw-items-center">
              <svg
                className="tw-h-4 tw-w-4"
                role="img"
                aria-label={t(locale, "subscriptions.balance.ethUnit")}
                enableBackground="new 0 0 1920 1920"
                viewBox="0 0 1920 1920"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="m959.8 80.7-539.7 895.6 539.7-245.3z" fill="#8a92b2" />
                <path d="m959.8 731-539.7 245.3 539.7 319.1z" fill="#62688f" />
                <path d="m1499.6 976.3-539.8-895.6v650.3z" fill="#62688f" />
                <path
                  d="m959.8 1295.4 539.8-319.1-539.8-245.3z"
                  fill="#454a75"
                />
                <path d="m420.1 1078.7 539.7 760.6v-441.7z" fill="#8a92b2" />
                <path d="m959.8 1397.6v441.7l540.1-760.6z" fill="#62688f" />
              </svg>
              <span className="tw-whitespace-nowrap tw-tabular-nums tw-text-iron-300">
                {formatDecimalString(locale, String(value))}
              </span>
            </span>
          ),
        }
      )}
    </span>
  ) : null;

  return (
    <tr
      dir={textDirection(locale)}
      className="tw-flex tw-items-center tw-justify-between"
    >
      <td className="tw-flex-1 tw-py-2.5">
        <span className="tw-inline-flex tw-flex-wrap tw-items-center tw-gap-x-1 tw-text-[15px]/5 tw-font-normal tw-text-iron-300 sm:tw-leading-6">
          <UserPageStatsActivityWalletTableRowIcon type={type} />
          {tRich<ReactNode>(locale, ACTIVITY_KEYS[type], {
            wallet,
            item,
            recipient: counterparty,
            sender: counterparty,
            price,
          })}
        </span>
      </td>
      <td className="tw-h-full tw-px-6 tw-py-2.5 tw-text-end sm:tw-px-4">
        <span className="tw-flex tw-items-center tw-justify-end">
          {showRoyalties && (
            <UserPageStatsActivityWalletTableRowRoyalties
              transactionValue={transaction.value}
              royalties={transaction.royalties}
              locale={locale}
            />
          )}
          <UserPageStatsActivityWalletTableRowGas
            gas={transaction.gas}
            gasGwei={transaction.gas_gwei}
            gasPriceGwei={transaction.gas_price_gwei}
            locale={locale}
          />
          <a
            href={`https://etherscan.io/tx/${transaction.transaction}`}
            target="_blank"
            aria-label={etherscanLabel}
            aria-describedby={etherscanTooltipId}
            data-tooltip-content={etherscanLabel}
            data-tooltip-id={etherscanTooltipId}
            rel="noopener noreferrer"
            className="tw-flex tw-h-10 tw-w-10 tw-items-center tw-justify-center tw-rounded-full tw-border-none tw-bg-transparent tw-text-iron-500 tw-transition-colors tw-duration-200 hover:tw-text-iron-300 focus-visible:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400"
          >
            <span className="tw-h-4 tw-w-4 tw-flex-shrink-0">
              <EtherscanIcon />
            </span>
          </a>
          <Tooltip
            id={etherscanTooltipId}
            place={textDirection(locale) === "rtl" ? "right" : "left"}
            className="tw-text-start"
            globalCloseEvents={{ escape: true }}
            style={TOOLTIP_STYLES}
          />
        </span>
      </td>
      <td className="tw-w-24 tw-py-2.5 tw-text-end sm:tw-w-32">
        <CommonTimeAgo
          className="tw-text-meta/5 tw-tabular-nums sm:tw-leading-6"
          timestamp={new Date(transaction.transaction_date).getTime()}
        />
      </td>
    </tr>
  );
}
