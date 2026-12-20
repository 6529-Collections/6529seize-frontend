"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/distribution-plan-actions";
import "@/i18n/namespaces/emma";
import { useContext } from "react";
import FinalizeSnapshotsTableSnapshotTooltipTableRow from "./FinalizeSnapshotsTableSnapshotTooltipTableRow";
import { DistributionPlanToolContext } from "@/components/distribution-plan-tool/DistributionPlanToolContext";
import { AllowlistOperationCode } from "@/components/allowlist-tool/allowlist-tool.types";

interface Row {
  name: string;
  value: string;
}

export default function FinalizeSnapshotsTableSnapshotTooltipCustomSnapshot({
  snapshotId,
}: {
  snapshotId: string;
}) {
  const locale = useBrowserLocale();
  const { operations } = useContext(DistributionPlanToolContext);
  const customPool = operations.find(
    (o) =>
      o.code === AllowlistOperationCode.CREATE_CUSTOM_TOKEN_POOL &&
      o.params?.["id"] === snapshotId
  );

  const rawTokens: unknown = customPool?.params["tokens"];
  const tokens: readonly unknown[] = Array.isArray(rawTokens) ? rawTokens : [];
  const owners = new Set<string>();
  for (const token of tokens) {
    if (
      typeof token === "object" &&
      token !== null &&
      "owner" in token &&
      typeof token.owner === "string"
    ) {
      owners.add(token.owner);
    }
  }

  const rows: Row[] = [
    {
      name: t(locale, "emma.nameLabel"),
      value: customPool?.params?.["name"] ?? "",
    },
    {
      name: t(locale, "emma.plan.typeHeading"),
      value: t(locale, "distributionPlanActions.customSnapshot"),
    },

    {
      name: t(locale, "distributionPlanActions.walletsCount"),
      value: formatInteger(locale, owners.size),
    },
    {
      name: t(locale, "distributionPlanActions.tokensCount"),
      value: customPool ? formatInteger(locale, tokens.length) : "",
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
