import type { ReactNode } from "react";

// Staging trial only. Register these IDs in 6529 Translate before public use.
export const trialText = {
  "subscriptions.trial.title": "Committed subscription",
  "subscriptions.trial.badge": "Simulation",
  "subscriptions.trial.choices": "Choose a test term and quantity",
  "subscriptions.trial.unknownHeading": "Trial result unknown",
  "subscriptions.trial.resetHeading": "Clear the test receipt?",
  "subscriptions.trial.notice":
    "This trial uses a separate test balance. No ETH moves, no cards arrive and your flexible settings stay unchanged.",
  "subscriptions.trial.flex":
    "Flexible subscriptions let you skip drops or change quantities before each cutoff. Top-ups are non-refundable and never start a commitment.",
  "subscriptions.trial.terms":
    "Committed subscriptions prepay every drop from the first mint. The proposal gives prepaid orders priority by the start of Phase 1. You cannot skip or cancel. The term ends without renewing.",
  "subscriptions.trial.term": "Term",
  "subscriptions.trial.one": "3 months",
  "subscriptions.trial.four": "12 months",
  "subscriptions.trial.sixteen": "48 months",
  "subscriptions.trial.quantity": "Editions per drop",
  "subscriptions.trial.range": "Enter a whole number from 1 to 999.",
  "subscriptions.trial.first": "First mint",
  "subscriptions.trial.last": "Last mint",
  "subscriptions.trial.deadlines": (cutoff: ReactNode, expires: ReactNode) => [
    "Confirm before ",
    cutoff,
    ". This quote expires at ",
    expires,
    ".",
  ],
  "subscriptions.trial.wallet": "Test wallet",
  "subscriptions.trial.drops": "Drops",
  "subscriptions.trial.totalCopies": "Total editions",
  "subscriptions.trial.cost": "Total test cost",
  "subscriptions.trial.price": "Per edition",
  "subscriptions.trial.balance": "Test balance before",
  "subscriptions.trial.left": "Test balance after",
  "subscriptions.trial.short": "Shortfall",
  "subscriptions.trial.low":
    "The test balance is too low. Choose fewer editions or a shorter term. A real top-up cannot fund the trial.",
  "subscriptions.trial.overlap":
    "Committed editions replace the same number of flexible requests. For example, three selected and two committed means two committed and one flexible. You can still change the extra flexible edition.",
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
  "subscriptions.trial.refund":
    "Delivery can fail. Missing editions need a separate review.",
} as const;
