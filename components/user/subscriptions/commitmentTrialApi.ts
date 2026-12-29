import { publicEnv } from "@/config/env";
import {
  getBrowserOrigin,
  getConfiguredAppOrigin,
} from "@/config/appEnvironment";
import { getApiBase } from "@/services/api/api-endpoints";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import { getWalletAddress } from "@/services/auth/auth.utils";
import { z } from "zod";

const staging = "https://staging.6529.io";

export function hasCommitmentTrial() {
  return (
    getConfiguredAppOrigin(publicEnv.BASE_ENDPOINT) === staging &&
    getBrowserOrigin() === staging &&
    getApiBase() === "https://api.staging.6529.io"
  );
}

const wei = z.string().regex(/^\d{1,78}$/u);
const instant = z.iso.datetime();
const owner = z.object({
  simulation: z.literal(true),
  wallet: z.string().regex(/^0x[0-9a-fA-F]{40}$/u),
});
const quoteSchema = z
  .object({
    quote_id: z.string().regex(/^[0-9a-f]{64}$/u),
    seasons: z.union([z.literal(1), z.literal(4), z.literal(16)]),
    quantity: z.int().min(1).max(999),
    card_count: z.int().positive(),
    first_mint_at: instant,
    last_mint_at: instant,
    cutoff_at: instant,
    expires_at: instant,
    price_wei: wei,
    total_wei: wei,
    status: z.enum(["AVAILABLE", "INSUFFICIENT_BALANCE", "ALREADY_COMMITTED"]),
    mint_dates: z.array(instant).min(1),
  })
  .refine((q) => {
    const dates = q.mint_dates.map((value) => Date.parse(value));
    return (
      q.card_count === dates.length &&
      q.first_mint_at === q.mint_dates[0] &&
      q.last_mint_at === q.mint_dates.at(-1) &&
      Date.parse(q.first_mint_at) >= Date.UTC(2027, 0, 1, 15, 40) &&
      Date.parse(q.cutoff_at) < Date.parse(q.first_mint_at) &&
      dates.every((date, i) => i === 0 || date > (dates[i - 1] ?? 0)) &&
      BigInt(q.price_wei) > 0n &&
      BigInt(q.total_wei) ===
        BigInt(q.price_wei) * BigInt(q.card_count) * BigInt(q.quantity)
    );
  });
const receiptSchema = owner
  .extend({
    id: z.uuid(),
    confirmed_at: instant,
    expires_at: instant,
    remaining_wei: wei,
    quote: quoteSchema,
  })
  .refine((r) => {
    const confirmed = Date.parse(r.confirmed_at);
    return (
      r.quote.status === "AVAILABLE" &&
      confirmed < expiresAt(r.quote) &&
      confirmed < Date.parse(r.expires_at)
    );
  });
const previewSchema = owner.extend({
  available_wei: wei,
  quote: quoteSchema,
  commitment: receiptSchema.optional(),
});

export type TrialQuote = z.infer<typeof quoteSchema>;
export type TrialPreview = z.infer<typeof previewSchema>;
export type TrialReceipt = z.infer<typeof receiptSchema>;
export type TrialChoice = Pick<TrialQuote, "quantity" | "seasons">;

function checkOwner(wallet: string, actual: string = wallet) {
  if (
    !hasCommitmentTrial() ||
    wallet.toLowerCase() !== getWalletAddress()?.toLowerCase() ||
    wallet.toLowerCase() !== actual.toLowerCase()
  ) {
    throw new Error("Trial session changed");
  }
}

export function expiresAt(quote: TrialQuote) {
  return Math.min(Date.parse(quote.expires_at), Date.parse(quote.cutoff_at));
}

export async function previewTrial(
  wallet: string,
  choice: TrialChoice,
  signal: AbortSignal
) {
  checkOwner(wallet);
  const data = previewSchema.parse(
    await commonApiFetch<unknown>({
      endpoint: "subscriptions/committed/preview",
      cache: "no-store",
      params: {
        seasons: String(choice.seasons),
        quantity: String(choice.quantity),
      },
      signal,
    })
  );
  checkOwner(wallet, data.wallet);
  const { quote, commitment } = data;
  if (
    quote.seasons !== choice.seasons ||
    quote.quantity !== choice.quantity ||
    (quote.status === "ALREADY_COMMITTED") !== !!commitment ||
    (quote.status === "AVAILABLE" &&
      BigInt(data.available_wei) < BigInt(quote.total_wei))
  ) {
    throw new Error("Inconsistent trial quote");
  }
  if (commitment) {
    checkOwner(wallet, commitment.wallet);
    if (commitment.remaining_wei !== data.available_wei)
      throw new Error("Inconsistent test balance");
  }
  return data;
}

export function matchesIntent(preview: TrialPreview, receipt: TrialReceipt) {
  return (
    JSON.stringify(receipt.quote) === JSON.stringify(preview.quote) &&
    BigInt(receipt.remaining_wei) + BigInt(preview.quote.total_wei) ===
      BigInt(preview.available_wei)
  );
}

export async function confirmTrial(
  preview: TrialPreview,
  signal: AbortSignal,
  idempotencyKey: string
) {
  const { wallet, quote } = preview;
  checkOwner(wallet);
  if (
    quote.status !== "AVAILABLE" ||
    preview.commitment ||
    expiresAt(quote) <= Date.now()
  ) {
    throw new Error("Quote unavailable");
  }
  const receipt = receiptSchema.parse(
    await commonApiPost({
      endpoint: "subscriptions/committed/confirm",
      signal,
      body: {
        quote_id: quote.quote_id,
        seasons: quote.seasons,
        quantity: quote.quantity,
        idempotency_key: idempotencyKey,
        accept_terms: true,
      },
    })
  );
  checkOwner(wallet, receipt.wallet);
  if (!matchesIntent(preview, receipt)) {
    throw new Error("Unexpected trial receipt");
  }
  return receipt;
}

export async function resetTrial(receipt: TrialReceipt, signal: AbortSignal) {
  checkOwner(receipt.wallet);
  z.object({ reset: z.literal(true) }).parse(
    await commonApiPost({
      endpoint: "subscriptions/committed/reset",
      body: { commitment_id: receipt.id },
      signal,
    })
  );
}
