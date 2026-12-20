"use client";

import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/distribution-plan-actions";
import "@/i18n/namespaces/emma";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { AllowlistOperation } from "@/components/allowlist-tool/allowlist-tool.types";
import {
  AllowlistOperationCode,
  Pool,
} from "@/components/allowlist-tool/allowlist-tool.types";
import DistributionPlanTableBodyWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableBodyWrapper";
import DistributionPlanTableHeaderWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableHeaderWrapper";
import DistributionPlanTableRowWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableRowWrapper";
import DistributionPlanTableWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableWrapper";
import { DistributionPlanToolContext } from "@/components/distribution-plan-tool/DistributionPlanToolContext";
import { assertUnreachable } from "@/helpers/AllowlistToolHelpers";
import { useContext } from "react";
const translateUi = t;

interface ExcludedSnapshot {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly walletsCount: number | null;
  readonly tokensCount: number | null;
}

export default function FinalizeSnapshotsTableExcludedSnapshotsTooltip({
  excludedSnapshots,
}: {
  excludedSnapshots: { snapshotId: string; snapshotType: Pool }[];
}) {
  const locale = useBrowserLocale();
  const { operations, tokenPools } = useContext(DistributionPlanToolContext);

  const tokenPoolOperations = operations.filter((operation) =>
    [
      AllowlistOperationCode.CREATE_TOKEN_POOL,
      AllowlistOperationCode.CREATE_CUSTOM_TOKEN_POOL,
    ].includes(operation.code)
  );

  const convertTokenPoolOperationToExcludedSnapshot = (
    operation: AllowlistOperation
  ): ExcludedSnapshot => {
    const tokenPool = tokenPools.find(
      (tokenPool) => tokenPool.id === operation.params["id"]
    );
    return {
      id: operation.params["id"],
      name: tokenPool?.name || "",
      type: t(locale, "emma.phase.snapshot"),
      walletsCount: tokenPool?.walletsCount ?? null,
      tokensCount: tokenPool?.tokensCount ?? null,
    };
  };

  const convertCustomTokenPoolOperationToExcludedSnapshot = (
    operation: AllowlistOperation
  ): ExcludedSnapshot => ({
    id: operation.params["id"],
    name: operation.params["name"],
    type: t(locale, "emma.phase.customSnapshot"),
    walletsCount: new Set(
      operation.params["tokens"].map((t: { owner: string }) => t.owner)
    ).size,
    tokensCount: operation.params["tokens"].length,
  });

  const excludedSnapshotsData: ExcludedSnapshot[] = excludedSnapshots.map(
    (excludedSnapshot) => {
      const operation = tokenPoolOperations.find(
        (operation) => operation.params["id"] === excludedSnapshot.snapshotId
      );
      if (!operation) {
        throw new Error("Operation not found");
      }
      switch (excludedSnapshot.snapshotType) {
        case Pool.TOKEN_POOL:
          return convertTokenPoolOperationToExcludedSnapshot(operation);
        case Pool.CUSTOM_TOKEN_POOL:
          return convertCustomTokenPoolOperationToExcludedSnapshot(operation);
        case Pool.WALLET_POOL:
          throw new Error("Wallet pool is not supported");
        default:
          assertUnreachable(excludedSnapshot.snapshotType);
          throw new Error("Unreachable");
      }
    }
  );

  return (
    <DistributionPlanTableWrapper>
      <DistributionPlanTableHeaderWrapper>
        <th
          scope="col"
          className="tw-whitespace-nowrap tw-py-3 tw-pl-4 tw-pr-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400 sm:tw-pl-6"
        >
          {t(locale, "emma.snapshots.name")}
        </th>
        <th
          scope="col"
          className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
        >
          {t(locale, "emma.plan.typeHeading")}
        </th>
        <th
          scope="col"
          className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
        >
          {translateUi(locale, "emma.walletsLabel")}
        </th>
        <th
          scope="col"
          className="tw-whitespace-nowrap tw-py-3 tw-pl-3 tw-pr-4 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
        >
          {t(locale, "emma.plan.tokensHeading")}
        </th>
      </DistributionPlanTableHeaderWrapper>
      <DistributionPlanTableBodyWrapper>
        {excludedSnapshotsData.map((excludedSnapshot) => (
          <DistributionPlanTableRowWrapper key={excludedSnapshot.id}>
            <td className="tw-whitespace-nowrap tw-py-4 tw-pl-4 tw-pr-3 tw-text-sm tw-font-medium tw-text-white sm:tw-pl-6">
              {excludedSnapshot.name}
            </td>
            <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
              {excludedSnapshot.type ??
                t(locale, "distributionPlanActions.notAvailable")}
            </td>
            <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
              {excludedSnapshot.walletsCount === null ||
              excludedSnapshot.walletsCount === undefined
                ? t(locale, "distributionPlanActions.notAvailable")
                : formatInteger(locale, excludedSnapshot.walletsCount)}
            </td>
            <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
              {excludedSnapshot.tokensCount === null ||
              excludedSnapshot.tokensCount === undefined
                ? t(locale, "distributionPlanActions.notAvailable")
                : formatInteger(locale, excludedSnapshot.tokensCount)}
            </td>
          </DistributionPlanTableRowWrapper>
        ))}
      </DistributionPlanTableBodyWrapper>
    </DistributionPlanTableWrapper>
  );
}
