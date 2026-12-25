import type { ReviewbotUsageResult } from "@/services/reviewbot-usage-api";

/** Keep the service's optional author, requestor and PR details on the server. */
export function getReviewbotDashboardData(result: ReviewbotUsageResult) {
  if (result.status === "unconfigured") {
    return { error: { kind: "unconfigured" }, summary: null } as const;
  }
  if (result.status === "unavailable") {
    return { error: result.failure, summary: null } as const;
  }

  const {
    analysis,
    range,
    totals,
    byDay,
    byRepo,
    byProviderModel,
    byReviewKind,
  } = result.summary;
  return {
    error: null,
    summary: {
      analysis: {
        budgetSkipRate: analysis.budgetSkipRate,
        averageTokensPerReviewRun: analysis.averageTokensPerReviewRun,
        averageTokensPerPr: analysis.averageTokensPerPr,
        topCostRepo: analysis.topCostRepo,
        topCostProviderModel: analysis.topCostProviderModel,
        topCostReviewKind: analysis.topCostReviewKind,
      },
      range: { from: range.from, to: range.to },
      totals,
      byDay,
      byRepo,
      byProviderModel,
      byReviewKind,
    },
  };
}

export type ReviewbotDashboardData = ReturnType<
  typeof getReviewbotDashboardData
>;
