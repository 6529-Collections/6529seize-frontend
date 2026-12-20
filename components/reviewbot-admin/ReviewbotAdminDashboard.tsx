import type {
  ReviewbotAdminDashboardResult,
  ReviewbotAdminEndpoint,
  ReviewbotAlertStatus,
  ReviewbotBudgetStatus,
  ReviewbotJobEvents,
  ReviewbotModelPriceStatus,
  ReviewbotRunClaims,
  ReviewbotRuntimeStatus,
  ReviewbotAdminUsageSummary,
} from "@/services/reviewbot-admin-api";
import type {
  ReviewbotUsageAnalysis,
  ReviewbotUsageGroup,
  ReviewbotUsagePrGroup,
} from "@/services/reviewbot-usage-api";
import {
  BellAlertIcon,
  ChartBarIcon,
  CheckCircleIcon,
  ClockIcon,
  CpuChipIcon,
  CurrencyDollarIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import type { ReactNode } from "react";

import {
  AdminText,
  AdminNumber,
  AdminTime,
  AdminTopCost,
  AdminTable,
  AdminFailure,
  type AdminTableTitle,
} from "./ReviewbotAdminDisplay";

interface ReviewbotAdminDashboardProps {
  readonly result: ReviewbotAdminDashboardResult;
}

export default function ReviewbotAdminDashboard({
  result,
}: ReviewbotAdminDashboardProps) {
  if (result.status !== "ok") {
    return <AdminGateState status={result.status} />;
  }

  const { dashboard } = result;

  return (
    <div className="tw-container tw-mx-auto tw-break-words tw-px-4 tw-py-4 sm:tw-px-6 lg:tw-px-8">
      <div className="tw-max-w-5xl">
        <p className="tw-mb-2 tw-text-sm tw-font-semibold tw-uppercase tw-text-primary-300">
          <AdminText id="tools" />
        </p>
        <h1 className="tw-mb-4">
          <AdminText id="title" />
        </h1>
        <p className="tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
          <AdminText id="description" />
        </p>
      </div>

      <div className="tw-mt-8 tw-grid tw-grid-cols-1 tw-gap-3 sm:tw-grid-cols-2 xl:tw-grid-cols-3">
        <MetricCard
          icon={<ChartBarIcon className="tw-h-6 tw-w-6" />}
          label={<AdminText usage="reviewbotUsage.metrics.reviewRuns" />}
          tone="tw-text-primary-300"
          value={<AdminNumber value={dashboard.totals.reviewRuns} />}
        />
        <MetricCard
          icon={<DocumentTextIcon className="tw-h-6 tw-w-6" />}
          label={<AdminText usage="reviewbotUsage.metrics.uniquePrs" />}
          tone="tw-text-primary-300"
          value={<AdminNumber value={dashboard.totals.uniquePrs} />}
        />
        <MetricCard
          icon={<CurrencyDollarIcon className="tw-h-6 tw-w-6" />}
          label={<AdminText usage="reviewbotUsage.columns.spend" />}
          tone="tw-text-success"
          value={
            <AdminNumber format="currency" value={dashboard.totals.costUsd} />
          }
        />
        <MetricCard
          icon={<CurrencyDollarIcon className="tw-h-6 tw-w-6" />}
          label={<AdminText usage="reviewbotUsage.metrics.averageRun" />}
          tone="tw-text-success"
          value={
            <AdminNumber
              format="currency"
              value={dashboard.totals.averageCostPerReviewRunUsd}
            />
          }
        />
        <MetricCard
          icon={<CurrencyDollarIcon className="tw-h-6 tw-w-6" />}
          label={<AdminText usage="reviewbotUsage.metrics.averagePr" />}
          tone="tw-text-success"
          value={
            <AdminNumber
              format="currency"
              value={dashboard.totals.averageCostPerPrUsd}
            />
          }
        />
        <MetricCard
          icon={<CpuChipIcon className="tw-h-6 tw-w-6" />}
          label={<AdminText usage="reviewbotUsage.metrics.tokens" />}
          tone="tw-text-iron-100"
          value={<AdminNumber value={dashboard.totals.totalTokens} />}
        />
        <MetricCard
          icon={<ShieldCheckIcon className="tw-h-6 tw-w-6" />}
          label={<AdminText usage="reviewbotUsage.metrics.budgetSkips" />}
          tone="tw-text-amber-300"
          value={<AdminNumber value={dashboard.totals.budgetSkippedRuns} />}
        />
      </div>

      <div className="tw-mt-10 tw-grid tw-grid-cols-1 tw-gap-6 xl:tw-grid-cols-2">
        <BudgetStatusPanel endpoint={dashboard.budgetStatus} />
        <AlertStatusPanel endpoint={dashboard.alertStatus} />
        <ModelPricePanel endpoint={dashboard.modelPriceStatus} />
        <RuntimeStatusPanel endpoint={dashboard.runtimeStatus} />
      </div>

      <AdminSummaryTables endpoint={dashboard.summary} />

      <div className="tw-mt-10 tw-grid tw-grid-cols-1 tw-gap-6 xl:tw-grid-cols-2">
        <JobEventsPanel endpoint={dashboard.jobEvents} />
        <RunClaimsPanel endpoint={dashboard.runClaims} />
      </div>

      <p className="tw-mt-8 tw-text-sm tw-text-iron-400">
        <AdminText id="operator" params={{ actor: dashboard.actor }} />
      </p>
    </div>
  );
}

function AdminGateState({
  status,
}: {
  readonly status: "unconfigured" | "unauthenticated" | "forbidden";
}) {
  return (
    <div className="tw-container tw-mx-auto tw-break-words tw-px-4 tw-py-4 sm:tw-px-6 lg:tw-px-8">
      <div className="tw-max-w-3xl tw-border-l-4 tw-border-primary-500 tw-bg-iron-950 tw-px-5 tw-py-4">
        <LockClosedIcon className="tw-mb-4 tw-h-8 tw-w-8 tw-text-primary-300" />
        <h1 className="tw-mb-3 tw-text-2xl tw-font-semibold tw-text-white">
          <AdminText id={`${status}.title`} />
        </h1>
        <p className="tw-mb-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          <AdminText id={`${status}.detail`} />
        </p>
      </div>
    </div>
  );
}

function BudgetStatusPanel({
  endpoint,
}: {
  readonly endpoint: ReviewbotAdminEndpoint<ReviewbotBudgetStatus>;
}) {
  return (
    <StatusPanel
      endpoint={endpoint}
      icon={<CurrencyDollarIcon className="tw-h-5 tw-w-5" />}
      title={<AdminText id="budget" />}
    >
      {(data) => {
        const overBudget = data.policies.filter((policy) =>
          Object.values(policy.utilization).some((period) => period.overBudget)
        ).length;
        const highest = data.policies.reduce<number>(
          (max, policy) =>
            Math.max(
              max,
              policy.utilization.daily.percentUsed ?? 0,
              policy.utilization.weekly.percentUsed ?? 0,
              policy.utilization.monthly.percentUsed ?? 0
            ),
          0
        );

        return (
          <div className="tw-grid tw-grid-cols-1 tw-gap-3 sm:tw-grid-cols-3">
            <MetricPair
              label={<AdminText id="policies" />}
              value={<AdminNumber value={data.policies.length} />}
            />
            <MetricPair
              label={<AdminText id="overBudget" />}
              value={<AdminNumber value={overBudget} />}
            />
            <MetricPair
              label={<AdminText id="peakUse" />}
              value={<AdminNumber format="percent" value={highest} />}
            />
          </div>
        );
      }}
    </StatusPanel>
  );
}

function AlertStatusPanel({
  endpoint,
}: {
  readonly endpoint: ReviewbotAdminEndpoint<ReviewbotAlertStatus>;
}) {
  return (
    <StatusPanel
      endpoint={endpoint}
      icon={<BellAlertIcon className="tw-h-5 tw-w-5" />}
      title={<AdminText id="alerts" />}
    >
      {(data) => (
        <div className="tw-grid tw-grid-cols-1 tw-gap-3 sm:tw-grid-cols-2">
          <MetricPair
            label={<AdminText usage="reviewbotUsage.columns.spend" />}
            value={formatEnabled(data.status.spend.enabled)}
          />
          <MetricPair
            label={<AdminText id="jobHealth" />}
            value={formatEnabled(data.status.jobHealth.enabled)}
          />
          <MetricPair
            label={<AdminText id="notifier" />}
            value={
              data.status.notifier.mode &&
              data.status.notifier.mode !== "disabled" ? (
                data.status.notifier.mode
              ) : (
                <AdminText id="notifierDisabled" />
              )
            }
          />
          <MetricPair
            label={<AdminText id="recipients" />}
            value={
              <AdminNumber
                value={data.status.notifier.sesRecipientCount ?? 0}
              />
            }
          />
        </div>
      )}
    </StatusPanel>
  );
}

function ModelPricePanel({
  endpoint,
}: {
  readonly endpoint: ReviewbotAdminEndpoint<ReviewbotModelPriceStatus>;
}) {
  return (
    <StatusPanel
      endpoint={endpoint}
      icon={<CpuChipIcon className="tw-h-5 tw-w-5" />}
      title={<AdminText id="modelPrices" />}
    >
      {(data) => (
        <div className="tw-grid tw-grid-cols-1 tw-gap-3 sm:tw-grid-cols-3">
          <MetricPair
            label={<AdminText id="active" />}
            value={<AdminNumber value={data.status.summary.activeRows} />}
          />
          <MetricPair
            label={<AdminText id="stale" />}
            value={<AdminNumber value={data.status.summary.staleRows} />}
          />
          <MetricPair
            label={<AdminText id="incomplete" />}
            value={<AdminNumber value={data.status.summary.incompleteRows} />}
          />
        </div>
      )}
    </StatusPanel>
  );
}

function RuntimeStatusPanel({
  endpoint,
}: {
  readonly endpoint: ReviewbotAdminEndpoint<ReviewbotRuntimeStatus>;
}) {
  return (
    <StatusPanel
      endpoint={endpoint}
      icon={<CheckCircleIcon className="tw-h-5 tw-w-5" />}
      title={<AdminText id="runtime" />}
    >
      {(data) => {
        const statusOk =
          typeof data.status["ok"] === "boolean" ? data.status["ok"] : true;
        const warnings = Array.isArray(data.status["warnings"])
          ? data.status["warnings"].length
          : 0;
        const errors = Array.isArray(data.status["errors"])
          ? data.status["errors"].length
          : 0;

        return (
          <div className="tw-grid tw-grid-cols-1 tw-gap-3 sm:tw-grid-cols-3">
            <MetricPair
              label={<AdminText id="ready" />}
              value={formatEnabled(statusOk)}
            />
            <MetricPair
              label={<AdminText id="warnings" />}
              value={<AdminNumber value={warnings} />}
            />
            <MetricPair
              label={<AdminText id="errors" />}
              value={<AdminNumber value={errors} />}
            />
          </div>
        );
      }}
    </StatusPanel>
  );
}

function AdminSummaryTables({
  endpoint,
}: {
  readonly endpoint: ReviewbotAdminEndpoint<ReviewbotAdminUsageSummary>;
}) {
  if (endpoint.status === "unavailable") {
    const { failure } = endpoint;
    return (
      <div className="tw-mt-10 tw-border-l-4 tw-border-amber-400 tw-bg-iron-950 tw-px-5 tw-py-4">
        <h2 className="tw-mb-2 tw-text-xl tw-font-semibold tw-text-white">
          <AdminText id="summaryUnavailable" />
        </h2>
        <p className="tw-mb-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          <AdminFailure failure={failure} />
        </p>
      </div>
    );
  }

  const summary = endpoint.data;
  return (
    <>
      <UsageSection
        groups={summary.byRequestor}
        keyHeader={<AdminText id="requestor" />}
        titleKey="requestors"
      />
      <UsageAnalysisPanel analysis={summary.analysis} />
      <UsageSection
        groups={summary.byPrAuthor}
        keyHeader={<AdminText id="prAuthor" />}
        titleKey="prAuthors"
      />
      <UsageSection
        groups={summary.byRepo}
        keyHeader={<AdminText usage="reviewbotUsage.columns.repository" />}
        titleKey="repositories"
      />
      <UsageSection
        groups={summary.byProviderModel}
        keyHeader={<AdminText usage="reviewbotUsage.columns.providerModel" />}
        titleKey="providersModels"
      />
      <PrUsageSection groups={summary.byPr} titleKey="pullRequests" />
    </>
  );
}

function UsageAnalysisPanel({
  analysis,
}: {
  readonly analysis: ReviewbotUsageAnalysis;
}) {
  return (
    <section className="tw-mt-10 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-5">
      <h2 className="tw-mb-4 tw-text-xl tw-font-semibold tw-text-white">
        <AdminText usage="reviewbotUsage.analysis.title" />
      </h2>
      <div className="tw-grid tw-grid-cols-1 tw-gap-4 sm:tw-grid-cols-2 xl:tw-grid-cols-3">
        <MetricPair
          label={<AdminText usage="reviewbotUsage.analysis.budgetSkipRate" />}
          value={<AdminNumber format="share" value={analysis.budgetSkipRate} />}
        />
        <MetricPair
          label={<AdminText usage="reviewbotUsage.analysis.averageTokensRun" />}
          value={<AdminNumber value={analysis.averageTokensPerReviewRun} />}
        />
        <MetricPair
          label={<AdminText usage="reviewbotUsage.analysis.averageTokensPr" />}
          value={<AdminNumber value={analysis.averageTokensPerPr} />}
        />
        <MetricPair
          label={<AdminText id="topRequestor" />}
          value={formatTopCost(analysis.topCostRequestor)}
        />
        <MetricPair
          label={<AdminText id="topAuthor" />}
          value={formatTopCost(analysis.topCostPrAuthor)}
        />
        <MetricPair
          label={<AdminText id="topPr" />}
          value={formatTopCost(analysis.topCostPr)}
        />
      </div>
    </section>
  );
}

function JobEventsPanel({
  endpoint,
}: {
  readonly endpoint: ReviewbotAdminEndpoint<ReviewbotJobEvents>;
}) {
  return (
    <StatusPanel
      endpoint={endpoint}
      icon={<ExclamationTriangleIcon className="tw-h-5 tw-w-5" />}
      title={<AdminText id="failedJobs" />}
    >
      {(data) => (
        <div className="tw-space-y-3">
          <MetricPair
            label={<AdminText id="rows" />}
            value={<AdminNumber value={data.events.length} />}
          />
          <CompactRows
            rows={data.events.map((event) => ({
              detail: event.reason || event.stage,
              key: `${event.eventId ?? event.jobId}-${event.createdAt}`,
              label: (
                <>
                  {event.repoFullName || (
                    <AdminText usage="reviewbotUsage.values.unknown" />
                  )}{" "}
                  #{event.prNumber}
                </>
              ),
              value:
                event.status === "unknown" ? (
                  <AdminText usage="reviewbotUsage.values.unknown" />
                ) : (
                  event.status
                ),
            }))}
          />
        </div>
      )}
    </StatusPanel>
  );
}

function RunClaimsPanel({
  endpoint,
}: {
  readonly endpoint: ReviewbotAdminEndpoint<ReviewbotRunClaims>;
}) {
  return (
    <StatusPanel
      endpoint={endpoint}
      icon={<ClockIcon className="tw-h-5 tw-w-5" />}
      title={<AdminText id="staleClaims" />}
    >
      {(data) => (
        <div className="tw-space-y-3">
          <MetricPair
            label={<AdminText id="rows" />}
            value={<AdminNumber value={data.claims.length} />}
          />
          <CompactRows
            rows={data.claims.map((claim) => ({
              detail: claim.runKey,
              key: `${claim.claimId ?? claim.jobId}-${claim.updatedAt}`,
              label: (
                <>
                  {claim.repoFullName || (
                    <AdminText usage="reviewbotUsage.values.unknown" />
                  )}{" "}
                  #{claim.prNumber}
                </>
              ),
              value:
                claim.status === "unknown" ? (
                  <AdminText usage="reviewbotUsage.values.unknown" />
                ) : (
                  claim.status
                ),
            }))}
          />
        </div>
      )}
    </StatusPanel>
  );
}

function StatusPanel<T>({
  children,
  endpoint,
  icon,
  title,
}: {
  readonly children: (data: T) => ReactNode;
  readonly endpoint: ReviewbotAdminEndpoint<T>;
  readonly icon: ReactNode;
  readonly title: ReactNode;
}) {
  return (
    <section className="tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-5">
      <div className="tw-mb-5 tw-flex tw-items-center tw-gap-3">
        <div aria-hidden="true" className="tw-text-primary-300">
          {icon}
        </div>
        <h2 className="tw-mb-0 tw-text-lg tw-font-semibold tw-text-white">
          {title}
        </h2>
      </div>
      {endpoint.status === "ok" ? (
        children(endpoint.data)
      ) : (
        <p className="tw-mb-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          <AdminFailure failure={endpoint.failure} />
        </p>
      )}
    </section>
  );
}

function MetricCard({
  icon,
  label,
  tone,
  value,
}: {
  readonly icon: ReactNode;
  readonly label: ReactNode;
  readonly tone: string;
  readonly value: ReactNode;
}) {
  return (
    <dl className="tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-5">
      <dt className="tw-text-sm tw-font-medium tw-text-iron-400">
        <span aria-hidden="true" className={`tw-mb-4 tw-flex ${tone}`}>
          {icon}
        </span>
        {label}
      </dt>
      <dd className="tw-mb-0 tw-mt-2 tw-break-words tw-text-2xl tw-font-semibold tw-text-white">
        {value}
      </dd>
    </dl>
  );
}

function MetricPair({
  label,
  value,
}: {
  readonly label: ReactNode;
  readonly value: ReactNode;
}) {
  return (
    <dl className="tw-m-0 tw-min-w-0">
      <dt className="tw-block tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400">
        {label}
      </dt>
      <dd className="tw-m-0 tw-mt-1 tw-block tw-break-words tw-text-sm tw-font-semibold tw-text-iron-100">
        {value}
      </dd>
    </dl>
  );
}

function UsageSection({
  groups,
  keyHeader,
  titleKey,
}: {
  readonly groups: readonly ReviewbotUsageGroup[];
  readonly keyHeader: ReactNode;
  readonly titleKey: AdminTableTitle;
}) {
  return (
    <AdminTable count={groups.length} title={titleKey}>
      <thead>
        <tr className="tw-border-b tw-border-solid tw-border-white/10">
          <th
            scope="col"
            className="tw-py-3 tw-pr-6 tw-text-left tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            {keyHeader}
          </th>
          <th
            scope="col"
            className="tw-px-6 tw-py-3 tw-text-right tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText usage="reviewbotUsage.columns.runs" />
          </th>
          <th
            scope="col"
            className="tw-px-6 tw-py-3 tw-text-right tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText usage="reviewbotUsage.columns.spend" />
          </th>
          <th
            scope="col"
            className="tw-px-6 tw-py-3 tw-text-right tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText usage="reviewbotUsage.columns.average" />
          </th>
          <th
            scope="col"
            className="tw-px-6 tw-py-3 tw-text-right tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText usage="reviewbotUsage.metrics.tokens" />
          </th>
          <th
            scope="col"
            className="tw-py-3 tw-pl-6 tw-text-right tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText usage="reviewbotUsage.columns.skips" />
          </th>
        </tr>
      </thead>
      <tbody>
        {groups.map((group) => (
          <tr
            className="tw-border-b tw-border-solid tw-border-white/5"
            key={group.key}
          >
            <th
              scope="row"
              className="tw-py-4 tw-pr-6 tw-text-left tw-text-sm tw-font-medium tw-text-white"
            >
              {group.key}
            </th>
            <td className="tw-px-6 tw-py-4 tw-text-right tw-text-sm tw-text-iron-200">
              <AdminNumber value={group.reviewRuns} />
            </td>
            <td className="tw-px-6 tw-py-4 tw-text-right tw-text-sm tw-text-iron-200">
              <AdminNumber format="currency" value={group.costUsd} />
            </td>
            <td className="tw-px-6 tw-py-4 tw-text-right tw-text-sm tw-text-iron-200">
              <AdminNumber format="currency" value={group.averageCostUsd} />
            </td>
            <td className="tw-px-6 tw-py-4 tw-text-right tw-text-sm tw-text-iron-200">
              <AdminNumber value={group.totalTokens} />
            </td>
            <td className="tw-py-4 tw-pl-6 tw-text-right tw-text-sm tw-text-iron-200">
              <AdminNumber value={group.budgetSkippedRuns} />
            </td>
          </tr>
        ))}
      </tbody>
    </AdminTable>
  );
}

function PrUsageSection({
  groups,
  titleKey,
}: {
  readonly groups: readonly ReviewbotUsagePrGroup[];
  readonly titleKey: AdminTableTitle;
}) {
  return (
    <AdminTable count={groups.length} title={titleKey}>
      <thead>
        <tr className="tw-border-b tw-border-solid tw-border-white/10">
          <th
            scope="col"
            className="tw-py-3 tw-pr-6 tw-text-left tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText id="pullRequest" />
          </th>
          <th
            scope="col"
            className="tw-px-6 tw-py-3 tw-text-left tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText id="author" />
          </th>
          <th
            scope="col"
            className="tw-px-6 tw-py-3 tw-text-right tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText usage="reviewbotUsage.columns.runs" />
          </th>
          <th
            scope="col"
            className="tw-px-6 tw-py-3 tw-text-right tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText usage="reviewbotUsage.columns.spend" />
          </th>
          <th
            scope="col"
            className="tw-px-6 tw-py-3 tw-text-right tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText usage="reviewbotUsage.columns.average" />
          </th>
          <th
            scope="col"
            className="tw-px-6 tw-py-3 tw-text-left tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText id="latestHead" />
          </th>
          <th
            scope="col"
            className="tw-py-3 tw-pl-6 tw-text-left tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400"
          >
            <AdminText id="lastReview" />
          </th>
        </tr>
      </thead>
      <tbody>
        {groups.map((group) => (
          <tr
            className="tw-border-b tw-border-solid tw-border-white/5"
            key={group.key}
          >
            <th
              scope="row"
              className="tw-py-4 tw-pr-6 tw-text-left tw-text-sm tw-font-medium tw-text-white"
            >
              {group.key}
            </th>
            <td className="tw-px-6 tw-py-4 tw-text-sm tw-text-iron-200">
              {group.prAuthor || (
                <AdminText usage="reviewbotUsage.values.unknown" />
              )}
            </td>
            <td className="tw-px-6 tw-py-4 tw-text-right tw-text-sm tw-text-iron-200">
              <AdminNumber value={group.reviewRuns} />
            </td>
            <td className="tw-px-6 tw-py-4 tw-text-right tw-text-sm tw-text-iron-200">
              <AdminNumber format="currency" value={group.costUsd} />
            </td>
            <td className="tw-px-6 tw-py-4 tw-text-right tw-text-sm tw-text-iron-200">
              <AdminNumber format="currency" value={group.averageCostUsd} />
            </td>
            <td className="tw-px-6 tw-py-4 tw-font-mono tw-text-xs tw-text-iron-300">
              {group.latestHeadSha.slice(0, 12) || (
                <AdminText usage="reviewbotUsage.values.unknown" />
              )}
            </td>
            <td className="tw-py-4 tw-pl-6 tw-text-sm tw-text-iron-200">
              <AdminTime value={group.lastReviewAt} />
            </td>
          </tr>
        ))}
      </tbody>
    </AdminTable>
  );
}

function CompactRows({
  rows,
}: {
  readonly rows: readonly {
    readonly detail: string;
    readonly key: string;
    readonly label: ReactNode;
    readonly value: ReactNode;
  }[];
}) {
  if (!rows.length) {
    return (
      <p className="tw-mb-0 tw-text-sm tw-leading-6 tw-text-iron-400">
        <AdminText id="noRows" />
      </p>
    );
  }

  return (
    <div className="tw-space-y-2">
      {rows.slice(0, 5).map((row) => (
        <div
          className="tw-border-t tw-border-solid tw-border-white/10 tw-pt-3"
          key={row.key}
        >
          <div className="tw-flex tw-flex-wrap tw-items-start tw-justify-between tw-gap-3">
            <span className="tw-break-words tw-text-sm tw-font-semibold tw-text-white">
              {row.label}
            </span>
            <span className="tw-break-words tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400">
              {row.value}
            </span>
          </div>
          <p className="tw-mb-0 tw-mt-1 tw-break-words tw-text-xs tw-leading-5 tw-text-iron-400">
            {row.detail || <AdminText id="noDetail" />}
          </p>
        </div>
      ))}
    </div>
  );
}

function formatTopCost(group: ReviewbotUsageAnalysis["topCostRequestor"]) {
  if (!group) return <AdminText usage="reviewbotUsage.values.none" />;
  return (
    <AdminTopCost
      name={group.key}
      cost={group.costUsd}
      percent={group.costSharePercent}
    />
  );
}

function formatEnabled(enabled: boolean) {
  return <AdminText id={enabled ? "enabled" : "disabled"} />;
}
