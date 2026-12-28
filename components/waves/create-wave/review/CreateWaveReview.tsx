"use client";

import { useMemo } from "react";
import Image from "next/image";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { CreateDropConfig } from "@/entities/IDrop";
import type { CreateWaveConfig } from "@/types/waves.types";
import type { WaveRuleRow } from "@/helpers/waves/wave-rules.shared";
import { buildCreateWaveReview } from "@/helpers/waves/create-wave-review.helpers";
import { useAuth } from "@/components/auth/Auth";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import WaveRulesPanel from "../../specs/WaveRulesPanel";
import CreateWaveRulesGroupMembers from "../rules/CreateWaveRulesGroupMembers";
import { getOnlyMeGroupDescription } from "../services/waveGroupService";
import CreateWaveStepHeader from "../utils/CreateWaveStepHeader";
import CreateWaveReviewDescription from "./CreateWaveReviewDescription";
import WaveAccessPreview from "../../WaveAccessPreview";

/** Review selected wave settings and their audience before creating the wave. */
export default function CreateWaveReview({
  config,
  isCompetition = false,
  chatRestricted,
  groupsCache,
  description,
  parentWaveName,
}: {
  readonly config: CreateWaveConfig;
  readonly isCompetition?: boolean;
  readonly chatRestricted?: boolean | undefined;
  readonly groupsCache: Readonly<Record<string, ApiGroupDetails>>;
  readonly description: CreateDropConfig | null;
  readonly parentWaveName?: string | null | undefined;
}) {
  const locale = useBrowserLocale();
  const { connectedProfile } = useAuth();
  const picture = useObjectUrl(config.overview.image);
  const rules = useMemo(
    () =>
      buildCreateWaveReview({
        config,
        isCompetition,
        groupsCache,
        locale,
        parentWaveName,
      }),
    [config, isCompetition, groupsCache, locale, parentWaveName]
  );
  const groupIdsByRuleId: Readonly<Record<string, string | null>> = {
    "can-view": config.groups.canView,
    "can-drop": config.groups.canDrop,
    "can-vote": config.groups.canVote,
    "chat-access": config.groups.canChat,
    admin: config.groups.admin,
  };
  const renderRuleValue = (row: WaveRuleRow) => {
    const groupId = groupIdsByRuleId[row.id];
    if (
      row.id === "admin" &&
      !groupId &&
      row.value !== undefined &&
      connectedProfile?.primary_wallet
    ) {
      return (
        <CreateWaveRulesGroupMembers
          target={{
            kind: "draft",
            group: getOnlyMeGroupDescription(connectedProfile.primary_wallet),
            summary: row.value,
          }}
          roleLabel={row.label}
        />
      );
    }
    if (!groupId) {
      return undefined;
    }
    return (
      <CreateWaveRulesGroupMembers
        groupId={groupId}
        cachedGroup={groupsCache[groupId]}
        roleLabel={row.label}
      />
    );
  };
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-y-6">
      <CreateWaveStepHeader
        title={t(locale, "waves.create.review.title")}
        description={t(
          locale,
          isCompetition
            ? "competitions.reviewDescription"
            : "waves.create.review.description"
        )}
      />
      {picture && (
        <Image
          src={picture}
          alt={t(locale, "waves.create.review.picture")}
          width={80}
          height={80}
          unoptimized
          className="tw-size-20 tw-rounded-full tw-object-cover"
        />
      )}
      <WaveRulesPanel
        rules={rules}
        showTitle={false}
        variant="form"
        renderRowValue={renderRuleValue}
      />
      <WaveAccessPreview
        waveType={config.overview.type}
        groups={config.groups}
        chatEnabled={config.chat.enabled}
        chatRestricted={chatRestricted}
      />
      {description && <CreateWaveReviewDescription description={description} />}
    </div>
  );
}
