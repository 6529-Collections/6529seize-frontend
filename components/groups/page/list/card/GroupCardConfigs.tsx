"use client";

import "@/i18n/namespaces/group-criteria";
import type { SupportedLocale } from "@/i18n/locales";
import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useState } from "react";
import { GroupDescriptionType } from "@/entities/IGroup";
import type { ApiGroupDescription } from "@/generated/models/ApiGroupDescription";
import { ApiGroupBeneficiaryGrantMatchMode } from "@/generated/models/ApiGroupBeneficiaryGrantMatchMode";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";
import { ApiXTdhGrantStatus } from "@/generated/models/ApiXTdhGrantStatus";
import { ApiXTdhGrantTargetTokenMode } from "@/generated/models/ApiXTdhGrantTargetTokenMode";
import { toShortGrantId } from "@/components/groups/page/create/config/xtdh-grant/utils";
import { getGroupNftOwnershipCardSummary } from "@/helpers/groups/group-nft-ownership";
import { useGroupCriteriaIdentityLabels } from "@/hooks/useGroupCriteriaIdentityLabels";
import { t } from "@/i18n/messages";
import GroupCardConfigsScroller from "./GroupCardConfigsScroller";
import { getGroupCardIdentityValue } from "./group-card-config-identity";

export interface GroupCardConfigProps {
  readonly key: GroupDescriptionType;
  readonly value: string;
  readonly label?: string | undefined;
  readonly tooltip?: string | undefined;
  readonly muted?: boolean | undefined;
}

const GRANT_STATUS_LABELS = {
  [ApiXTdhGrantStatus.Pending]: "groupCriteria.card.status.pending",
  [ApiXTdhGrantStatus.Failed]: "groupCriteria.card.status.failed",
  [ApiXTdhGrantStatus.Disabled]: "groupCriteria.card.status.revoked",
  [ApiXTdhGrantStatus.Granted]: "groupCriteria.card.status.granted",
} as const satisfies Record<ApiXTdhGrantStatus, string>;

const getGrantModeLabel = (
  locale: SupportedLocale,
  groupDescription: ApiGroupDescription
): string | null => {
  if (
    groupDescription.is_beneficiary_of_grant_match_mode ===
    ApiGroupBeneficiaryGrantMatchMode.AllTokens
  ) {
    return t(locale, "groupCriteria.card.allSpecified");
  }

  const grant = groupDescription.is_beneficiary_of_grant;
  if (!grant) {
    return null;
  }

  return grant.target_token_mode === ApiXTdhGrantTargetTokenMode.All
    ? t(locale, "groupCriteria.card.anyCollection")
    : t(locale, "groupCriteria.card.anySpecified");
};

export default function GroupCardConfigs({
  group,
  quiet = false,
}: {
  readonly group?: ApiGroupDetails | undefined;
  readonly quiet?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
  const [nowMs] = useState<number>(() => Date.now());
  const identityLabels = useGroupCriteriaIdentityLabels(group?.group);

  const getMinMaxValue = ({
    min,
    max,
  }: {
    readonly min: number | null;
    readonly max: number | null;
  }): string | null => {
    if (min === null && max === null) {
      return null;
    }
    if (min === null) {
      return `<= ${formatInteger(locale, max)}`;
    }
    if (max === null) {
      return `>= ${formatInteger(locale, min)}`;
    }
    return `${formatInteger(locale, min)} - ${formatInteger(locale, max)}`;
  };

  const getTdhConfig = (
    tdh: ApiGroupDescription["tdh"]
  ): GroupCardConfigProps | null => {
    const value = getMinMaxValue({ min: tdh.min, max: tdh.max });
    if (!value) {
      return null;
    }
    let label = "Tdh";
    if (tdh.inclusion_strategy === ApiGroupTdhInclusionStrategy.Xtdh) {
      label = "xTDH";
    } else if (tdh.inclusion_strategy === ApiGroupTdhInclusionStrategy.Both) {
      label = "TDH + xTDH";
    }

    return {
      key: GroupDescriptionType.TDH,
      value,
      label,
    };
  };

  const getRepConfig = (
    rep: ApiGroupDescription["rep"]
  ): GroupCardConfigProps | null => {
    const value = getMinMaxValue({ min: rep.min, max: rep.max });
    const category =
      typeof rep.category?.length === "number" && rep.category.length > 0
        ? t(locale, "groupCriteria.card.category", { category: rep.category })
        : null;
    const identity = getGroupCardIdentityValue({
      identity: rep.user_identity,
      direction: rep.direction,
      locale,
      identityLabels,
    });
    const parts = [value, category, identity].filter(Boolean);
    if (!parts.length) {
      return null;
    }
    return {
      key: GroupDescriptionType.REP,
      value: parts.join(", "),
    };
  };

  const getCicConfig = (
    cic: ApiGroupDescription["cic"]
  ): GroupCardConfigProps | null => {
    const value = getMinMaxValue({ min: cic.min, max: cic.max });
    const identity = getGroupCardIdentityValue({
      identity: cic.user_identity,
      direction: cic.direction,
      locale,
      identityLabels,
    });
    const parts = [value, identity].filter(Boolean);
    if (!parts.length) {
      return null;
    }

    return {
      key: GroupDescriptionType.NIC,
      value: parts.join(", "),
    };
  };

  const getLevelConfig = (
    level: ApiGroupDescription["level"]
  ): GroupCardConfigProps | null => {
    const value = getMinMaxValue({ min: level.min, max: level.max });
    if (!value) {
      return null;
    }
    return {
      key: GroupDescriptionType.LEVEL,
      value,
    };
  };

  const getNftsConfig = (
    owns_nfts: ApiGroupDescription["owns_nfts"]
  ): GroupCardConfigProps | null => {
    if (!owns_nfts.length) {
      return null;
    }

    const value = owns_nfts
      .map((nft) => getGroupNftOwnershipCardSummary(nft, locale))
      .join(", ");

    return {
      key: GroupDescriptionType.OWNS_NFTS,
      value,
      tooltip: t(locale, "groups.nftOwnership.card.tooltip"),
    };
  };

  const getWalletsConfig = (
    wallet_group_wallets_count: ApiGroupDescription["identity_group_identities_count"]
  ): GroupCardConfigProps => {
    const hasManualList = wallet_group_wallets_count > 0;

    return {
      key: GroupDescriptionType.WALLETS,
      value: hasManualList
        ? formatInteger(locale, wallet_group_wallets_count)
        : t(locale, "groupCriteria.card.noManual"),
      label: t(locale, "groupCriteria.card.manual"),
      tooltip: t(locale, "groupCriteria.card.manualHint"),
      muted: !hasManualList,
    };
  };

  const getGrantStatusLabel = (
    grant: ApiGroupDescription["is_beneficiary_of_grant"]
  ): string | null => {
    if (grant?.status === undefined) {
      return null;
    }

    if (grant.status === ApiXTdhGrantStatus.Granted) {
      const from = grant.valid_from ?? null;
      const to = grant.valid_to ?? null;

      if (typeof to === "number" && to > 0 && to < nowMs) {
        return t(locale, "groupCriteria.card.status.ended");
      }
      if (typeof from === "number" && from > nowMs) {
        return t(locale, "groupCriteria.card.status.scheduled");
      }
      return t(locale, "groupCriteria.card.status.active");
    }

    return t(locale, GRANT_STATUS_LABELS[grant.status]);
  };

  const getGrantConfig = (
    groupDescription: ApiGroupDescription
  ): GroupCardConfigProps | null => {
    const grantId = groupDescription.is_beneficiary_of_grant_id;
    if (!grantId) {
      return null;
    }

    const statusLabel = getGrantStatusLabel(
      groupDescription.is_beneficiary_of_grant
    );
    const shortGrantId = toShortGrantId(grantId);
    const grantModeLabel = getGrantModeLabel(locale, groupDescription);
    const grantValue = statusLabel
      ? `${statusLabel} (${shortGrantId})`
      : shortGrantId;
    const value = grantModeLabel
      ? `${grantValue} · ${grantModeLabel}`
      : grantValue;

    return {
      key: GroupDescriptionType.XTDH_GRANT,
      value,
      label: t(locale, "groupCriteria.card.grant"),
      tooltip: t(locale, "groupCriteria.card.grantHint"),
    };
  };

  const getConfigs = (): GroupCardConfigProps[] => {
    if (!group) {
      return [
        {
          key: GroupDescriptionType.WALLETS,
          value: t(locale, "groupCriteria.card.noManual"),
          label: t(locale, "groupCriteria.card.manual"),
          tooltip: t(locale, "groupCriteria.card.manualHint"),
          muted: true,
        },
      ];
    }
    const configs: GroupCardConfigProps[] = [];
    const { tdh, rep, cic, level, owns_nfts, identity_group_identities_count } =
      group.group;
    const tdhConfig = getTdhConfig(tdh);
    const repConfig = getRepConfig(rep);
    const cicConfig = getCicConfig(cic);
    const levelConfig = getLevelConfig(level);
    const nftsConfig = getNftsConfig(owns_nfts);
    const grantConfig = getGrantConfig(group.group);
    const walletsConfig = getWalletsConfig(identity_group_identities_count);
    if (tdhConfig) configs.push(tdhConfig);
    if (repConfig) configs.push(repConfig);
    if (cicConfig) configs.push(cicConfig);
    if (levelConfig) configs.push(levelConfig);
    if (nftsConfig) configs.push(nftsConfig);
    if (grantConfig) configs.push(grantConfig);
    configs.push(walletsConfig);

    return configs;
  };

  const configs = getConfigs();
  return <GroupCardConfigsScroller configs={configs} quiet={quiet} />;
}
