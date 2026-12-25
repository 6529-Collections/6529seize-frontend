"use client";

import { editionAuctionAbi, englishAuctionAbi, independentEditionAuctionAbi } from "@/lib/stream/abis";

import { useQuery } from "@tanstack/react-query";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { formatDate } from "@/i18n/format";
import { getStreamClient } from "@/lib/stream/clientSource";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import { getStreamInstance } from "@/lib/stream/instances";
import { CURRENCY_ETH } from "@6529-collections/stream-sdk";

import { formatEth } from "./format";
import { streamTx } from "@/lib/stream/streamTx";

import { TxAction } from "./TxAction";
import { useClaimable } from "./useStreamData";
import { useStreamWallet, WalletGate } from "./WalletGate";

type Auction = "english" | "edition" | "independentEdition";

function CreditDate({ viewer, auction }: { readonly viewer: Address; readonly auction: Auction }) {
  const locale = useBrowserLocale();
  const { name, addresses } = getStreamInstance();
  // Refresh timing separately. A missing date must never hide a balance or block withdrawal.
  const expiry = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, name, "creditExpiry", auction, viewer.toLowerCase()],
    queryFn: () => {
      const client = getStreamClient();
      if (auction === "english") {
        return client.readContract({
          address: addresses.englishAuction,
          abi: englishAuctionAbi,
          functionName: "expiresAt",
          args: [viewer],
        });
      }
      if (auction === "edition") {
        return client.readContract({
          address: addresses.editionAuction,
          abi: editionAuctionAbi,
          functionName: "creditExpiresAt",
          args: [viewer],
        });
      }
      return client.readContract({
        address: addresses.independentEditionAuction,
        abi: independentEditionAuctionAbi,
        functionName: "creditExpiresAt",
        args: [viewer],
      });
    },
    refetchInterval: 15_000,
    retry: false,
  });
  if (expiry.isPending) return null;
  const seconds = expiry.isSuccess ? expiry.data : undefined;
  const date = seconds !== undefined && seconds > 0n && seconds <= 8_640_000_000_000n
    ? formatDate(locale, new Date(Number(seconds) * 1000), {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short",
      })
    : null;
  return (
    <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-300">
      {date ? t(locale, "streamSepolia.refund.date", { date }) : t(locale, "streamSepolia.refund.check")}
    </p>
  );
}

/** ETH the connected wallet can take back now: outbid 1/1 bids and edition refunds. */
export function RefundBanner() {
  const locale = useBrowserLocale();
  const wallet = useStreamWallet();
  const claimable = useClaimable(wallet.address);
  if (!wallet.address || !claimable.data) return null;
  const viewer = wallet.address;
  const instance = getStreamInstance();
  const items = [
    {
      key: "english" as const,
      label: t(locale, "streamSepolia.refund.withdraw"),
      amount: claimable.data.english,
      request: () => (streamTx({
        address: instance.addresses.englishAuction,
        abi: englishAuctionAbi,
        functionName: "claim",
        args: [viewer],
      })),
    },
    {
      key: "edition" as const,
      label: t(locale, "streamSepolia.refund.edition"),
      amount: claimable.data.edition,
      request: () => (streamTx({
        address: instance.addresses.editionAuction,
        abi: editionAuctionAbi,
        functionName: "claim",
        args: [CURRENCY_ETH, viewer],
      })),
    },
    {
      key: "independentEdition" as const,
      label: t(locale, "streamSepolia.refund.independentEdition"),
      amount: claimable.data.independentEdition,
      request: () => (streamTx({
        address: instance.addresses.independentEditionAuction,
        abi: independentEditionAuctionAbi,
        functionName: "claim",
        args: [CURRENCY_ETH, viewer],
      })),
    },
  ].filter((item) => item.amount > 0n);
  if (items.length === 0) return null;
  if (!wallet.onSepolia) {
    return (
      <div className="tw-mb-6">
        <p className="tw-mb-2 tw-text-sm tw-text-iron-100">{t(locale, "streamSepolia.refund.switch")}</p>
        <WalletGate>{null}</WalletGate>
      </div>
    );
  }
  return (
    <div
      role="status"
      className="tw-mb-6 tw-flex tw-flex-col tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-emerald-400/25 tw-bg-emerald-400/[0.06] tw-p-4"
    >
      {items.map((item) => (
        <div key={item.key} className="tw-flex tw-min-w-0 tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between [&_button]:tw-h-auto [&_button]:tw-min-h-10 [&_button]:tw-max-w-full [&_button]:tw-whitespace-normal [&_button]:tw-py-2">
          <div className="tw-min-w-0">
            <p className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-100">
              {t(locale, "streamSepolia.refund.available", { amount: formatEth(item.amount, locale) })}
            </p>
            <CreditDate viewer={viewer} auction={item.key} />
          </div>
          <TxAction
            label={item.label}
            doneText={t(locale, "streamSepolia.refund.paid")}
            request={item.request}
          />
        </div>
      ))}
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, instance.unclaimedPeriodFloor ? "streamSepolia.refund.periodFloor" : "streamSepolia.refund.period")}
      </p>
    </div>
  );
}
