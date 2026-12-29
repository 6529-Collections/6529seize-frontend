import type { ReactNode } from "react";

// Staging trial only. Register these IDs in 6529 Translate before public use.
export const trialText = {
  "subscriptions.trial.title": "Committed",
  "subscriptions.trial.flexTitle": "Flexible",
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
    "Simulation only. No payment or delivery. Your flexible settings stay unchanged.",
  "subscriptions.trial.flex":
    "Choose eligible cards and how many copies to request. Change or skip any card before its cutoff. Eligibility and remaining supply determine what you receive.",
  "subscriptions.trial.terms":
    "You’d prepay for every card. No skips, cancellations or automatic renewal.",
  "subscriptions.trial.priority":
    "This term covers at least 39 distinct cards. Each copy would get priority by the start of Phase 1.",
  "subscriptions.trial.noPriority":
    "This term covers fewer than 39 distinct cards. You’d still commit to every card with no added priority, even within your phase. Extra copies don’t count toward 39.",
  "subscriptions.trial.term": "Term",
  "subscriptions.trial.one": "3 months",
  "subscriptions.trial.four": "12 months",
  "subscriptions.trial.sixteen": "48 months",
  "subscriptions.trial.quantity": "Copies per card",
  "subscriptions.trial.range": "Enter a whole number from 1 to 999.",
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
  "subscriptions.trial.cost": "Total test cost",
  "subscriptions.trial.price": "Per copy",
  "subscriptions.trial.balance": "Test balance before",
  "subscriptions.trial.left": "Test balance after",
  "subscriptions.trial.short": "Shortfall",
  "subscriptions.trial.low":
    "Not enough test credit. Choose fewer copies or a shorter term. Real top-ups cannot fund this trial.",
  "subscriptions.trial.overlap":
    "A commitment would replace matching flexible requests. If you requested three copies and committed to two, one would stay flexible.",
  "subscriptions.trial.review": "Review commitment",
  "subscriptions.trial.reviewing": "Review your test commitment",
  "subscriptions.trial.back": "Edit choices",
  "subscriptions.trial.accept":
    "I understand that a real commitment would cover every drop without skips or cancellation.",
  "subscriptions.trial.submit": "Confirm trial",
  "subscriptions.trial.loading": "Checking the test balance and mint dates…",
  "subscriptions.trial.failure":
    "Could not load the trial. Check your active wallet and try again.",
  "subscriptions.trial.uncertain":
    "We couldn’t verify the result. Check the trial status before trying again.",
  "subscriptions.trial.expired":
    "This quote expired. Check the latest dates and cost before confirming.",
  "subscriptions.trial.retry": "Check trial status",
  "subscriptions.trial.restored": "Current test receipt for this wallet",
  "subscriptions.trial.receipt": "Test commitment saved",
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
