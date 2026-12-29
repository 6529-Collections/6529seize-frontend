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

export const PRIORITY_CARD_COUNT = 39;

const wei = z.string().regex(/^\d{1,78}$/u);
const instant = z.iso.datetime();
const owner = z.object({
  simulation: z.literal(true),
  wallet: z.string().regex(/^0x[0-9a-fA-F]{40}$/u),
});
const quoteSchema = z
  .object({
    quote_id: z.string().regex(/^[0-9a-f]{64}$/u),
    seasons: z.int().min(1).max(16).optional(),
    cards: z.int().positive().optional(),
    season_number: z.int().min(18).optional(),
    plan: z.enum(["COMMITTED", "FLEXIBLE"]).optional(),
    priority: z.boolean().optional(),
    max_cards: z.int().positive().optional(),
    current_season: z.int().min(18).optional(),
    remaining_cards: z.int().nonnegative().optional(),
    quantity: z.int().min(1).max(999),
    card_count: z.int().positive(),
    first_mint_at: instant,
    last_mint_at: instant,
    cutoff_at: instant,
    expires_at: instant,
    price_wei: wei,
    total_wei: wei,
    status: z.enum([
      "AVAILABLE",
      "INSUFFICIENT_BALANCE",
      "ALREADY_COMMITTED",
      "PREVIEW_ONLY",
    ]),
    mint_dates: z.array(instant).min(1),
  })
  .refine((q) => {
    const legacy = q.plan === undefined;
    if (legacy) {
      if (
        q.seasons === undefined ||
        ![1, 4, 16].includes(q.seasons) ||
        q.cards !== undefined ||
        q.season_number !== undefined ||
        q.priority !== undefined ||
        q.max_cards !== undefined ||
        q.current_season !== undefined ||
        q.remaining_cards !== undefined
      )
        return false;
    } else if (
      [q.seasons, q.cards, q.season_number].filter((v) => v !== undefined)
        .length !== 1 ||
      q.priority !==
        (q.plan === "COMMITTED" && q.card_count >= PRIORITY_CARD_COUNT) ||
      (q.plan === "FLEXIBLE") !== (q.status === "PREVIEW_ONLY") ||
      q.max_cards === undefined ||
      q.max_cards < q.card_count ||
      q.current_season === undefined ||
      q.remaining_cards === undefined ||
      q.remaining_cards > q.max_cards ||
      (q.cards !== undefined && q.cards !== q.card_count) ||
      (q.seasons === 16 && q.max_cards !== q.card_count) ||
      (q.season_number !== undefined &&
        (q.remaining_cards === 0
          ? q.season_number !== q.current_season + 1
          : q.season_number !== q.current_season ||
            q.remaining_cards !== q.card_count))
    )
      return false;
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
export type TrialPreview = z.infer<typeof previewSchema> & {
  flexible?: TrialQuote;
};
export type TrialReceipt = z.infer<typeof receiptSchema>;
export type TrialRange =
  | { cards: number }
  | { seasons: number }
  | { season_number: number };
export type TrialChoice = TrialRange & { quantity: number };

function selector(quote: TrialQuote): TrialRange {
  if (quote.cards !== undefined) return { cards: quote.cards };
  if (quote.season_number !== undefined)
    return { season_number: quote.season_number };
  if (quote.seasons !== undefined) return { seasons: quote.seasons };
  throw new Error("Missing preview range");
}

export function previewDeadline(preview: TrialPreview) {
  return Math.min(
    expiresAt(preview.quote),
    preview.flexible ? expiresAt(preview.flexible) : Infinity
  );
}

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
  const read = async (plan: "COMMITTED" | "FLEXIBLE") => {
    checkOwner(wallet);
    const data = previewSchema.parse(
      await commonApiFetch<unknown>({
        endpoint: "subscriptions/committed/preview",
        cache: "no-store",
        params: {
          plan,
          ...Object.fromEntries(
            Object.entries(choice).map(([k, v]) => [k, String(v)])
          ),
        },
        signal,
      })
    );
    checkOwner(wallet, data.wallet);
    const q = data.quote;
    if (
      q.plan !== plan ||
      q.quantity !== choice.quantity ||
      ("cards" in choice && q.cards !== choice.cards) ||
      ("seasons" in choice && q.seasons !== choice.seasons) ||
      ("season_number" in choice && q.season_number !== choice.season_number) ||
      (q.status === "ALREADY_COMMITTED") !== !!data.commitment ||
      (q.status === "AVAILABLE" &&
        BigInt(data.available_wei) < BigInt(q.total_wei)) ||
      (q.status === "INSUFFICIENT_BALANCE" &&
        BigInt(data.available_wei) >= BigInt(q.total_wei))
    )
      throw new Error("Inconsistent trial quote");
    return data;
  };
  const data = await read("COMMITTED");
  const { quote, commitment } = data;
  if (commitment) {
    checkOwner(wallet, commitment.wallet);
    if (commitment.remaining_wei !== data.available_wei)
      throw new Error("Inconsistent test balance");
    return data;
  }
  if (signal.aborted) throw new Error("Cancelled preview");
  const { quote: flexible } = await read("FLEXIBLE");
  if (
    flexible.cutoff_at !== quote.cutoff_at ||
    flexible.price_wei !== quote.price_wei ||
    flexible.max_cards !== quote.max_cards ||
    flexible.current_season !== quote.current_season ||
    flexible.remaining_cards !== quote.remaining_cards ||
    JSON.stringify(flexible.mint_dates) !== JSON.stringify(quote.mint_dates)
  )
    throw new Error("The two plans use different schedules or prices");
  return { ...data, flexible };
}

export async function loadTrial(
  wallet: string,
  choice: TrialChoice,
  signal: AbortSignal,
  recover: boolean
) {
  const status = () =>
    previewTrial(wallet, { cards: PRIORITY_CARD_COUNT, quantity: 1 }, signal);
  let fallback: TrialPreview | undefined;
  if (
    recover &&
    !(
      "cards" in choice &&
      choice.cards === PRIORITY_CARD_COUNT &&
      choice.quantity === 1
    )
  ) {
    fallback = await status();
    if (fallback.commitment || signal.aborted) return { data: fallback };
  }
  try {
    return { data: await previewTrial(wallet, choice, signal) };
  } catch (error) {
    if (signal.aborted || !("season_number" in choice)) throw error;
    const current = fallback ?? (await status());
    if (current.commitment) return { data: current };
    const { current_season, remaining_cards } = current.quote;
    if (
      current_season !== undefined &&
      choice.season_number < current_season + (remaining_cards === 0 ? 1 : 0)
    )
      return { closed: current.quote };
    throw error;
  }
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
    quote.plan !== "COMMITTED" ||
    preview.flexible?.plan !== "FLEXIBLE" ||
    quote.status !== "AVAILABLE" ||
    preview.commitment ||
    previewDeadline(preview) <= Date.now()
  ) {
    throw new Error("Quote unavailable");
  }
  const receipt = receiptSchema.parse(
    await commonApiPost({
      endpoint: "subscriptions/committed/confirm",
      signal,
      body: {
        quote_id: quote.quote_id,
        ...selector(quote),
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
