"use client";

import NftPurchasingGate from "@/components/common/NftPurchasingGate";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import { editionAuctionAbi } from "@/lib/stream/abis";
import { raiseTargetStep, unitsByStepFrom } from "@/lib/stream/editions";
import type { EditionBidRow, EditionDetail } from "@/lib/stream/reads";
import { streamTx } from "@/lib/stream/streamTx";

import { formatCount, formatEth } from "./format";
import { TxAction } from "./TxAction";

/** A raise sends ETH, so it is a purchase: the iOS app never shows it. */
export function RaiseAction({ detail, bid }: { readonly detail: EditionDetail; readonly bid: EditionBidRow }) {
  return (
    <NftPurchasingGate>
      <RaiseButton detail={detail} bid={bid} />
    </NftPurchasingGate>
  );
}

function RaiseButton({ detail, bid }: { readonly detail: EditionDetail; readonly bid: EditionBidRow }) {
  const locale = useBrowserLocale();
  const step = raiseTargetStep({
    prices: detail.prices,
    unitsByStep: unitsByStepFrom(detail.lowStep, detail.unitsByStep),
    cap: detail.sale.maxCount,
    marginShare: detail.sale.terms.marginShare,
    fromStep: bid.step,
    quantity: bid.quantity,
  });
  if (step === null) return null;
  const price = detail.prices[step] ?? 0n;
  const extra = (price - (detail.prices[bid.step] ?? 0n)) * BigInt(bid.quantity);
  const doneText = t(locale, "streamSepolia.ed.raiseDone", { price: formatEth(price, locale) });
  return (
    <TxAction
      variant="secondary"
      label={t(locale, "streamSepolia.ed.raise", { price: formatEth(price, locale) })}
      description={t(locale, "streamSepolia.ed.raiseHelp", {
        amount: formatEth(extra, locale),
        count: formatCount(bid.quantity, locale),
      })}
      doneText={doneText}
      request={() => (streamTx({
        address: detail.auctionAddress,
        abi: editionAuctionAbi,
        functionName: "raise",
        args: [detail.saleId, bid.bidId, BigInt(step)],
        value: extra,
      }))}
    />
  );
}
