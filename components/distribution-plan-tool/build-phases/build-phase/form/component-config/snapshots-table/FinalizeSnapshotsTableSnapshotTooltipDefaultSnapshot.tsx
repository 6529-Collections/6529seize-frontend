"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/distribution-plan-actions";
import "@/i18n/namespaces/emma";
import { useContext } from "react";
import { DistributionPlanToolContext } from "@/components/distribution-plan-tool/DistributionPlanToolContext";
import { AllowlistOperationCode } from "@/components/allowlist-tool/allowlist-tool.types";
import FinalizeSnapshotsTableSnapshotTooltipTableRow from "./FinalizeSnapshotsTableSnapshotTooltipTableRow";

interface Row {
  name: string;
  value: string;
}

export default function FinalizeSnapshotsTableSnapshotTooltipDefaultSnapshot({
  snapshotId,
}: {
  snapshotId: string | null;
}) {
  const locale = useBrowserLocale();
  const { tokenPools, operations } = useContext(DistributionPlanToolContext);
  const tokenPool = tokenPools.find((tokenPool) => tokenPool.id === snapshotId);
  const createTokenPoolOperation = operations.find(
    (operation) =>
      operation.code === AllowlistOperationCode.CREATE_TOKEN_POOL &&
      operation.params["id"] === snapshotId
  );

  const rows: Row[] = [
    {
      name: t(locale, "emma.nameLabel"),
      value: tokenPool?.name ?? "",
    },
    {
      name: t(locale, "emma.plan.typeHeading"),
      value: t(locale, "emma.phase.snapshot"),
    },
    {
      name: t(locale, "emma.contractNumberLabel"),
      value: createTokenPoolOperation?.params?.["contract"] ?? "",
    },
    {
      name: t(locale, "emma.snapshots.blockNumber"),
      value: createTokenPoolOperation?.params?.["blockNo"] ?? "",
    },
    {
      name: t(locale, "emma.snapshots.tokenIds"),
      value: tokenPool?.tokenIds ?? "",
    },
    {
      name: t(locale, "emma.snapshots.consolidationBlock"),
      value: createTokenPoolOperation?.params?.["consolidateBlockNo"] ?? "",
    },
    {
      name: t(locale, "distributionPlanActions.walletsCount"),
      value: tokenPool ? formatInteger(locale, tokenPool.walletsCount) : "",
    },
    {
      name: t(locale, "distributionPlanActions.tokensCount"),
      value: tokenPool ? formatInteger(locale, tokenPool.tokensCount) : "",
    },
  ];

  return (
    <div>
      {rows.map((row, i) => (
        <FinalizeSnapshotsTableSnapshotTooltipTableRow
          key={`row-${i}`}
          name={row.name}
          value={row.value}
        />
      ))}
    </div>
  );
}
