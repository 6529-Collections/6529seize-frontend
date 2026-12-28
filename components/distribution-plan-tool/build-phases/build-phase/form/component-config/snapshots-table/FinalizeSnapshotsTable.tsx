"use client";

import { formatInteger, selectPluralCategory } from "@/i18n/format";
import "@/i18n/namespaces/distribution-plan-actions";
import "@/i18n/namespaces/emma";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { Pool } from "@/components/allowlist-tool/allowlist-tool.types";
import AllowlistToolAnimationWrapper from "@/components/allowlist-tool/common/animation/AllowlistToolAnimationWrapper";
import type {
  DistributionPlanSnapshot,
  PhaseGroupSnapshotConfig,
} from "@/components/distribution-plan-tool/build-phases/build-phase/form/BuildPhaseFormConfigModal.types";
import { TopHolderType } from "@/components/distribution-plan-tool/build-phases/build-phase/form/BuildPhaseFormConfigModal.types";
import type { BuildPhasesPhase } from "@/components/distribution-plan-tool/build-phases/BuildPhases";
import { useEffect, useState } from "react";
import FinalizeSnapshotsTableRow from "./FinalizeSnapshotsTableRow";

export interface FinalizeSnapshotRow {
  readonly groupSnapshotId: string;
  readonly snapshot: DistributionPlanSnapshot | null;
  readonly excludeSnapshots: {
    readonly snapshotId: string;
    readonly snapshotType: Pool;
  }[];
  readonly excludeSnapshotsText: string;
  readonly excludeComponentWinners: string[];
  readonly excludeComponentWinnersText: string;
  readonly requiredTokens: string | null;
  readonly topHoldersFilter: string;
  readonly uniqueWalletsCount: number | null;
}

export default function FinalizeSnapshotsTable({
  onRemoveGroupSnapshot,
  groupSnapshots,
  snapshots,
  phases,
}: {
  onRemoveGroupSnapshot: (groupSnapshotId: string) => void;
  groupSnapshots: PhaseGroupSnapshotConfig[];
  snapshots: DistributionPlanSnapshot[];
  phases: BuildPhasesPhase[];
}) {
  const locale = useBrowserLocale();
  const [rows, setRows] = useState<FinalizeSnapshotRow[]>([]);

  useEffect(() => {
    const getTopHoldersFilterSubTitle = (param: {
      from: number | null;
      to: number | null;
    }): string => {
      if (param.from === null && param.to === null) {
        return "";
      }

      if (typeof param.from === "number" && typeof param.to === "number") {
        return `${formatInteger(locale, param.from)} - ${formatInteger(locale, param.to)}`;
      }

      if (typeof param.from === "number") {
        return `${formatInteger(locale, param.from)}+`;
      }

      if (typeof param.to === "number") {
        return `${formatInteger(locale, 1)} - ${formatInteger(locale, param.to)}`;
      }

      return "";
    };

    const getTopHoldersFilter = (param: {
      type: TopHolderType | null;
      from: number | null;
      to: number | null;
    }): string => {
      if (!param.type) {
        return "";
      }

      if (param.from === null && param.to === null) {
        return "";
      }

      const subTitle = getTopHoldersFilterSubTitle({
        from: param.from,
        to: param.to,
      });

      if (param.type === TopHolderType.TOTAL_TOKENS_COUNT) {
        return t(locale, "distributionPlanActions.totalTop", {
          range: subTitle,
        });
      }
      if (param.type === TopHolderType.UNIQUE_TOKENS_COUNT) {
        return t(locale, "distributionPlanActions.uniqueTop", {
          range: subTitle,
        });
      }
      if (param.type === TopHolderType.MEMES_TDH) {
        return t(locale, "distributionPlanActions.tdhTop", { range: subTitle });
      }
      return "";
    };

    setRows(
      groupSnapshots.map((groupSnapshot) => {
        const snapshot = snapshots.find(
          (snapshot) => snapshot.id === groupSnapshot.snapshotId
        );
        const snapshotsCount = groupSnapshot.excludeSnapshots.length;
        const componentsCount = groupSnapshot.excludeComponentWinners.length;
        let excludeSnapshotsText = "";
        if (snapshotsCount > 0) {
          excludeSnapshotsText = t(
            locale,
            selectPluralCategory(locale, snapshotsCount) === "one"
              ? "distributionPlanActions.snapshotsOne"
              : "distributionPlanActions.snapshotsOther",
            { count: formatInteger(locale, snapshotsCount) }
          );
        }
        let excludeComponentWinnersText = "";
        if (componentsCount > 0) {
          excludeComponentWinnersText = t(
            locale,
            selectPluralCategory(locale, componentsCount) === "one"
              ? "distributionPlanActions.componentsOne"
              : "distributionPlanActions.componentsOther",
            { count: formatInteger(locale, componentsCount) }
          );
        }
        return {
          groupSnapshotId: groupSnapshot.groupSnapshotId ?? "",
          snapshot: snapshot ?? null,
          excludeSnapshots: groupSnapshot.excludeSnapshots.map((ss) => ({
            snapshotId: ss.snapshotId,
            snapshotType: ss.snapshotType,
          })),
          excludeSnapshotsText,
          excludeComponentWinners: groupSnapshot.excludeComponentWinners,
          excludeComponentWinnersText,
          requiredTokens: groupSnapshot.tokenIds ?? null,
          topHoldersFilter: getTopHoldersFilter({
            type: groupSnapshot.topHoldersFilter?.type ?? null,
            from: groupSnapshot.topHoldersFilter?.from ?? null,
            to: groupSnapshot.topHoldersFilter?.to ?? null,
          }),
          topHoldersFrom:
            groupSnapshot.topHoldersFilter?.from?.toString() ?? "",
          topHoldersTo: groupSnapshot.topHoldersFilter?.to?.toString() ?? "",
          uniqueWalletsCount: groupSnapshot.uniqueWalletsCount,
        };
      })
    );
  }, [locale, groupSnapshots, snapshots]);
  return (
    <div className="tw-mt-6 tw-flow-root">
      <div className="tw-overflow-x-auto tw-rounded-lg tw-ring-1 tw-ring-white/10">
        <table className="tw-min-w-full tw-divide-y tw-divide-iron-700/60">
          <thead className="tw-bg-iron-800/60">
            <tr>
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
                {t(locale, "emma.walletsLabel")}
              </th>
              <th
                scope="col"
                className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
              >
                {t(locale, "emma.plan.excludeSnapshotsHeading")}
              </th>
              <th
                scope="col"
                className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
              >
                {t(locale, "emma.plan.excludeComponentsHeading")}
              </th>
              <th
                scope="col"
                className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
              >
                {t(locale, "emma.plan.requiredTokensHeading")}
              </th>
              <th
                scope="col"
                className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
              >
                {t(locale, "emma.plan.topHoldersHeading")}
              </th>

              <th
                scope="col"
                className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
              ></th>
            </tr>
          </thead>
          <tbody className="tw-divide-y tw-divide-iron-700/40 tw-bg-iron-800/60">
            <AllowlistToolAnimationWrapper mode="wait" initial={false}>
              {rows.map((row) => (
                <FinalizeSnapshotsTableRow
                  key={row.groupSnapshotId}
                  row={row}
                  onRemoveGroupSnapshot={onRemoveGroupSnapshot}
                  phases={phases}
                />
              ))}
            </AllowlistToolAnimationWrapper>
          </tbody>
        </table>
      </div>
    </div>
  );
}
