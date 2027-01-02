"use client";

import "@/i18n/namespaces/group-criteria";
import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { GroupDescriptionType } from "@/entities/IGroup";
import type { ApiGroupDescription } from "@/generated/models/ApiGroupDescription";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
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

export default function GroupCardConfigs({
  group,
  quiet = false,
}: {
  readonly group?: ApiGroupDetails | undefined;
  readonly quiet?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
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
    const label = t(locale, "network.groupFilter.tdh");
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

  const getGrantConfig = (
    groupDescription: ApiGroupDescription
  ): GroupCardConfigProps | null =>
    groupDescription.is_beneficiary_of_grant_id
      ? {
          key: GroupDescriptionType.XTDH_GRANT,
          label: t(locale, "network.groupFilter.inactiveRule"),
          value: t(locale, "network.groupFilter.inactiveHint"),
          muted: true,
        }
      : null;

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
