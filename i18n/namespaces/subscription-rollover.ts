import { registerSourceMessages } from "@/i18n/messageRegistry";

export const SUBSCRIPTION_ROLLOVER_MESSAGES = registerSourceMessages({
  "subscriptions.upcoming.estimatedEligibility": "Estimated x{count}",
  "subscriptions.upcoming.estimatedAirdrop": "Estimated airdrop ×{count}",
  "subscriptions.upcoming.savedRequestAboveEstimate":
    "Your request is saved. Based on your current holdings, you’re on track to receive {count} of the {requested}.",
  "subscriptions.upcoming.visitorRequestAboveEstimate":
    "Based on current holdings, the estimated airdrop is {count} of the {requested} requested.",
  "subscriptions.upcoming.eligibilityPending": "Eligibility pending",
  "subscriptions.upcoming.eligibilityChanged":
    "Eligibility changed. Check the refreshed options before trying again.",
  "subscriptions.upcoming.requestedQuantity": "Requested",
  "subscriptions.upcoming.requestedQuantityForCard":
    "Requested quantity for {title} #{token}",
  "subscriptions.upcoming.selectQuantity":
    "Select subscription quantity for {title} #{token}",
  "subscriptions.settings.eligibilityRollover":
    "Cards {first}–{last} x{count} · Card {from} onward est. x{current}",
  "subscriptions.settings.eligibilityRolloverLastOpeningCard":
    "Card {last} x{count} · Card {from} onward est. x{current}",
  "subscriptions.settings.eligibilityRolloverPending":
    "Cards {first}–{last} x{count} · Card {from} onward {pending}",
  "subscriptions.settings.eligibilityRolloverLastOpeningCardPending":
    "Card {last} x{count} · Card {from} onward {pending}",
});
