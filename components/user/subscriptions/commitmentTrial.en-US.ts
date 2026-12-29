import type { ReactNode } from "react";

// Staging trial only. Register these IDs in 6529 Translate before public use.
export const trialText = {
  "subscriptions.trial.title": "Compare subscriptions",
  "subscriptions.trial.jump": "Live settings",
  "subscriptions.trial.flexTitle": "Live subscription settings",
  "subscriptions.trial.series": "Collect the series",
  "subscriptions.trial.automatic": "Auto-mint",
  "subscriptions.trial.automaticInfo":
    "Away at mint time? Pay from your balance as each card arrives. Regular eligibility, seniority and supply apply. Edit or skip before cutoff. No charge for missing copies.",
  "subscriptions.trial.previewOnly":
    "Estimate only. This preview can’t change your live settings.",
  "subscriptions.trial.upTo": "Estimated maximum",
  "subscriptions.trial.upfront": "Prepaid total",
  "subscriptions.trial.custom": "Custom",
  "subscriptions.trial.five": "Next 5 cards",
  "subscriptions.trial.next": "Next 39 cards",
  "subscriptions.trial.year": "1 year",
  "subscriptions.trial.epoch": "1 epoch",
  "subscriptions.trial.byCount": "Number of cards",
  "subscriptions.trial.rest": "Rest of SZN",
  "subscriptions.trial.nextSeason": "Next SZN",
  "subscriptions.trial.rolling": "Rolling seasons",
  "subscriptions.trial.seasons": "Seasons",
  "subscriptions.trial.rollingInfo":
    "Each season runs three months from the first mint. Choose 1 to 16 seasons. A year covers four and an epoch covers sixteen.",
  "subscriptions.trial.extra": "Extra cards to reach 39",
  "subscriptions.trial.extend": "Preview 39 cards",
  "subscriptions.trial.shortReview": "Review cost only",
  "subscriptions.trial.unfunded":
    "Cost preview only. The test balance can’t cover this order. Real top-ups cannot fund this trial.",
  "subscriptions.trial.range": "Enter a whole number from 1 to 999.",
  "subscriptions.trial.closed": "That season has closed. Choose a new range.",
  "subscriptions.trial.rangeError":
    "Enter a whole number within the range shown.",
  "subscriptions.trial.oneCard": "card",
  "subscriptions.trial.oneCopy": "copy",
  "subscriptions.trial.priceTotal": "Total at the quoted price",
  "subscriptions.trial.live": "Real ETH",
  "subscriptions.trial.funding":
    "Top-ups transfer real ETH and are non-refundable.",
  "subscriptions.trial.minus": "Remove one copy per card",
  "subscriptions.trial.plus": "Add one copy per card",
  "subscriptions.trial.badge": "Recommended",
  "subscriptions.trial.choices": "Choose copies and term",
  "subscriptions.trial.unknownHeading": "Trial result unknown",
  "subscriptions.trial.resetHeading": "Clear the test receipt?",
  "subscriptions.trial.notice":
    "Simulation only. Collect the series and Auto-mint both run automatically. No payment, delivery or change to your current settings.",
  "subscriptions.trial.flex":
    "Manage your existing minting mode, balance and delivery address here. Changes apply to your account.",
  "subscriptions.trial.terms":
    "Want every card? Prepay for the series. No skips, cancellations or automatic renewal.",
  "subscriptions.trial.priority":
    "At least 39 consecutive cards. Each copy would get priority by the start of Phase 1 through the last card. Delivery is not guaranteed.",
  "subscriptions.trial.noPriority":
    "You’d still prepay. Fewer than 39 cards gives no added priority, even within your phase. Extra copies don’t count toward 39. A card can sell out before your turn.",
  "subscriptions.trial.term": "Term",
  "subscriptions.trial.copyControls": "Copies per card options",
  "subscriptions.trial.quantity": "Copies per card",
  "subscriptions.trial.first": "First mint",
  "subscriptions.trial.last": "Last mint",
  "subscriptions.trial.deadlines": (cutoff: ReactNode, expires: ReactNode) => [
    "Quote expires at ",
    expires,
    ". First card cutoff is ",
    cutoff,
    ".",
  ],
  "subscriptions.trial.wallet": "Connected wallet",
  "subscriptions.trial.drops": "cards",
  "subscriptions.trial.totalCopies": "copies",
  "subscriptions.trial.price": "Per copy",
  "subscriptions.trial.balance": "Series test balance",
  "subscriptions.trial.left": "After prepayment",
  "subscriptions.trial.short": "Series shortfall",
  "subscriptions.trial.low":
    "Not enough test credit. You can review the cost or try a shorter series or fewer copies. Real top-ups cannot fund this trial.",
  "subscriptions.trial.overlap":
    "Series copies would replace matching Auto-mint requests. If you requested three copies and prepaid for two, one would stay on Auto-mint.",
  "subscriptions.trial.review": "Review series",
  "subscriptions.trial.reviewing": "Review your series",
  "subscriptions.trial.back": "Edit choices",
  "subscriptions.trial.accept":
    "I understand that a real commitment would cover every drop without skips or cancellation.",
  "subscriptions.trial.submit": "Confirm trial",
  "subscriptions.trial.loading": "Checking the test balance and mint dates…",
  "subscriptions.trial.failure":
    "Could not verify these dates and prices. Check your wallet and try again or select a new range.",
  "subscriptions.trial.uncertain":
    "We couldn’t verify the result. Check the trial status before trying again.",
  "subscriptions.trial.expired":
    "This quote expired. Check the latest dates and cost before confirming.",
  "subscriptions.trial.retry": "Check trial status",
  "subscriptions.trial.restored": "Current test receipt for this wallet",
  "subscriptions.trial.receipt": "Series trial saved",
  "subscriptions.trial.retention":
    "The test receipt lasts up to 24 hours and can disappear sooner. Resetting the trial clears only this test record.",
  "subscriptions.trial.receiptDates": (
    confirmed: ReactNode,
    expires: ReactNode
  ) => ["Confirmed at ", confirmed, ". The trial expires at ", expires, "."],
  "subscriptions.trial.expiredReceipt":
    "This test receipt expired. Check the trial status for an update.",
  "subscriptions.trial.reset": "Reset trial",
  "subscriptions.trial.resetReview":
    "Clear this test receipt and restore the test balance?",
  "subscriptions.trial.clear": "Clear test receipt",
  "subscriptions.trial.keep": "Keep receipt",
  "subscriptions.trial.refund": "Missing copies require a separate review.",
} as const;
