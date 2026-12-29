"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-money";
import { editionAuctionAbi } from "@/lib/stream/abis";
import { parseTypedEth, stepAtOrBelow } from "@/lib/stream/editions";
import { quoteEditionBid, type EditionDetail } from "@/lib/stream/reads";
import { streamTx } from "@/lib/stream/streamTx";

import { formatCount, formatEth } from "./format";
import { CARD, LABEL } from "./OneOfOnePanel";
import { TxAction } from "./TxAction";
import { useStreamWallet, WalletGate } from "./WalletGate";

const MAX_BID_QUANTITY = 10_000;
const STEPPER =
  "tw-flex tw-h-12 tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-bg-black/25";
const STEPPER_BUTTON =
  "tw-w-12 tw-flex-none tw-border-0 tw-bg-transparent tw-text-xl tw-text-iron-300 hover:tw-bg-white/[0.06] hover:tw-text-white disabled:tw-opacity-40";
const STEPPER_INPUT =
  "tw-min-w-0 tw-flex-1 tw-border-0 tw-border-x tw-border-solid tw-border-white/[0.07] tw-bg-transparent tw-text-center tw-text-base tw-font-semibold tw-tabular-nums tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400";

function quoteLine(won: number, quantity: number, locale: SupportedLocale): string {
  if (won >= quantity) {
    return t(locale, "streamSepolia.ed.quoteIn", { count: formatCount(quantity, locale) });
  }
  if (won > 0) {
    return t(locale, "streamSepolia.ed.quotePart", {
      won: formatCount(won, locale),
      count: formatCount(quantity, locale),
    });
  }
  return t(locale, "streamSepolia.ed.quoteOut");
}

function bidQuantity(quantityText: string, maxCount: number) {
  const maxQuantity = maxCount > 0 ? Math.min(maxCount, MAX_BID_QUANTITY) : MAX_BID_QUANTITY;
  const entered = /^\d+$/.test(quantityText) ? Number(quantityText) : 0;
  // Keep an invalid draft visible without quoting or submitting a different amount.
  const quantity = entered > 0 && entered <= maxQuantity ? entered : 0;
  return { entered, maxQuantity, quantity };
}

export function BidComposer({ detail }: { readonly detail: EditionDetail }) {
  const locale = useBrowserLocale();
  const wallet = useStreamWallet();
  const prices = detail.prices;
  const startStep = detail.clearing && detail.clearing.count > 0n ? Number(detail.clearing.step) : 0;
  const [step, setStep] = useState(startStep);
  // Typed text shows until it is committed to a ladder step; then the step's price shows.
  const [typedPrice, setTypedPrice] = useState<string | null>(null);
  const priceText = typedPrice ?? formatEth(prices[step] ?? 0n, "en-US").replaceAll(",", "");
  const [quantityText, setQuantityText] = useState("1");
  const quantityInput = useRef<HTMLInputElement>(null);
  const { entered, maxQuantity, quantity } = bidQuantity(quantityText, detail.sale.maxCount);
  const stepQuantity = (button: HTMLButtonElement, delta: -1 | 1) => {
    const next = entered + delta;
    const boundary = delta === 1 ? maxQuantity : 1;
    if (next === boundary && button.matches(":focus")) {
      quantityInput.current?.focus();
    }
    setQuantityText(String(next));
  };
  const quantityHint = entered === 0
    ? t(locale, "streamSepolia.tx.error.quantity")
    : t(locale, "streamSepolia.preview.editionsCap", { cap: formatCount(maxQuantity, locale) });
  const quote = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, "quote", detail.saleId.toString(), detail.sale.bidCount, step, quantity],
    queryFn: () => quoteEditionBid(detail.auctionAddress, detail.saleId, step, quantity),
    enabled: quantity > 0,
  });
  const cost = (prices[step] ?? 0n) * BigInt(quantity);
  const won = quantity > 0 && quote.data ? Number(quote.data.unitsWon) : null;
  const priceId = `stream-ed-price-${detail.saleId.toString().slice(0, 6)}`;
  const qtyId = `stream-ed-qty-${detail.saleId.toString().slice(0, 6)}`;
  // A typed price sets the step as it is typed, never rounding up: the step and "You send" below
  // always show what Bid sends. Leaving the field replaces the text with the step's price.
  // The note stays after the field is left (until the price changes again), so the Bid button does
  // not move under a click that leaves the field.
  // "step": the typed price is between steps (the step below is used); "minimum": below the lowest
  // step; "invalid": not a plain decimal. Bid is not offered for the last two.
  const [priceNote, setPriceNote] = useState<"step" | "minimum" | "invalid" | null>(null);
  const applyTyped = (text: string) => {
    const wei = parseTypedEth(text);
    if (wei === null || wei === 0n) {
      setPriceNote(text.trim() === "" ? null : "invalid");
      return;
    }
    const next = stepAtOrBelow(prices, wei);
    if (next === null) {
      setPriceNote("minimum");
      return;
    }
    setStep(next);
    setPriceNote(prices[next] === wei ? null : "step");
  };
  const blocked = quantity === 0 || priceNote === "minimum" || priceNote === "invalid";
  let noteText: string | null = null;
  if (priceNote === "step") noteText = t(locale, "streamSepolia.ed.stepPrice", { price: formatEth(prices[step] ?? 0n, locale) });
  else if (priceNote === "minimum") noteText = t(locale, "streamSepolia.ed.belowMinimum", { price: formatEth(prices[0] ?? 0n, locale) });
  else if (priceNote === "invalid") noteText = t(locale, "streamSepolia.ed.notAPrice");
  const commitPrice = () => setTypedPrice(null);
  return (
    <section aria-labelledby="stream-ed-bid" className={CARD}>
      <h3 id="stream-ed-bid" className={LABEL}>{t(locale, "streamSepolia.ed.placeBid")}</h3>
      <WalletGate reason={t(locale, "streamSepolia.ed.connectToBid")}>
        <div className="tw-mt-3 tw-flex tw-flex-col tw-gap-3">
          <div>
            <label htmlFor={priceId} className="tw-mb-1.5 tw-block tw-text-sm tw-font-semibold tw-text-iron-200">
              {t(locale, "streamSepolia.ed.pricePer")}
            </label>
            <div className={STEPPER}>
              <button type="button" className={STEPPER_BUTTON} disabled={step <= 0} aria-label={t(locale, "streamSepolia.ed.stepDown")} onClick={() => {
                setTypedPrice(null);
                setPriceNote(null);
                setStep((s) => Math.max(0, s - 1));
              }}><span aria-hidden="true">−</span></button>
              <input
                id={priceId}
                className={STEPPER_INPUT}
                inputMode="decimal"
                autoComplete="off"
                value={priceText}
                onChange={(event) => {
                  setTypedPrice(event.target.value);
                  applyTyped(event.target.value);
                }}
                onBlur={commitPrice}
                onKeyDown={(event) => {
                  if (event.key === "Enter") commitPrice();
                }}
              />
              <button type="button" className={STEPPER_BUTTON} disabled={step >= prices.length - 1} aria-label={t(locale, "streamSepolia.ed.stepUp")} onClick={() => {
                setTypedPrice(null);
                setPriceNote(null);
                setStep((s) => Math.min(prices.length - 1, s + 1));
              }}><span aria-hidden="true">+</span></button>
            </div>
          </div>
          <div>
            <label htmlFor={qtyId} className="tw-mb-1.5 tw-block tw-text-sm tw-font-semibold tw-text-iron-200">
              {t(locale, "streamSepolia.ed.editions")}
            </label>
            <div className={STEPPER}>
              <button type="button" className={STEPPER_BUTTON} disabled={entered <= 1 || !Number.isSafeInteger(entered)} aria-label={t(locale, "streamSepolia.ed.fewer")} onClick={(event) => stepQuantity(event.currentTarget, -1)}><span aria-hidden="true">−</span></button>
              <input
                id={qtyId}
                ref={quantityInput}
                className={STEPPER_INPUT}
                inputMode="numeric"
                autoComplete="off"
                aria-describedby={`${qtyId}-hint`}
                aria-invalid={quantity === 0}
                value={quantityText}
                onChange={(event) => setQuantityText(event.target.value)}
              />
              <button type="button" className={STEPPER_BUTTON} disabled={entered >= maxQuantity} aria-label={t(locale, "streamSepolia.ed.more")} onClick={(event) => stepQuantity(event.currentTarget, 1)}><span aria-hidden="true">+</span></button>
            </div>
            <p id={`${qtyId}-hint`} className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-300">
              {quantity > 0 ? quantityHint : null}
              <strong aria-live="polite" className="tw-text-amber-200">
                {quantity === 0 ? quantityHint : null}
              </strong>
            </p>
          </div>
          <div aria-live="polite" className="tw-rounded-lg tw-bg-white/[0.04] tw-p-3 tw-text-sm tw-text-iron-300">
            {noteText ? <p className="tw-m-0 tw-mb-1 tw-text-amber-200">{noteText}</p> : null}
            {blocked ? null : (
              <p className="tw-m-0 tw-font-semibold tw-tabular-nums tw-text-iron-50">
                {t(locale, "streamSepolia.ed.youPay", { amount: formatEth(cost, locale) })}
              </p>
            )}
            {won !== null ? (
              <p className="tw-m-0 tw-mt-1">
                {quoteLine(won, quantity, locale)}
              </p>
            ) : null}
          </div>
          <TxAction
            fullWidth
            disabled={blocked}
            label={t(locale, "streamSepolia.ed.bid")}
            doneText={t(locale, "streamSepolia.ed.bidDone", {
              count: formatCount(quantity, locale),
              price: formatEth(prices[step] ?? 0n, locale),
            })}
            request={() =>
              wallet.address && !blocked
                ? streamTx({
                    address: detail.auctionAddress,
                    abi: editionAuctionAbi,
                    functionName: "bid",
                    args: [detail.saleId, BigInt(step), BigInt(quantity)],
                    value: cost,
                  })
                : null
            }
          />
          <p className="tw-m-0 tw-text-xs tw-text-iron-500">{t(locale, "streamSepolia.ed.fine")}</p>
        </div>
      </WalletGate>
    </section>
  );
}
