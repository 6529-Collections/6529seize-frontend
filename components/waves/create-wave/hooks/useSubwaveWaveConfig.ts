"use client";

import { useEffect, useState } from "react";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { fetchGroupById } from "@/services/api/groups-api";
import type { CreateWaveConfig } from "@/types/waves.types";
import { useWaveConfig } from "./useWaveConfig";

export function useSubwaveWaveConfig({
  parentAdminGroupId,
  parentViewGroupId,
}: {
  readonly parentAdminGroupId?: string | null | undefined;
  readonly parentViewGroupId?: string | null | undefined;
}) {
  const waveConfig = useWaveConfig({
    initialViewGroupId: parentViewGroupId,
    chatOnly: true,
  });
  const [parentAdminGroup, setParentAdminGroup] = useState<ApiGroupDetails | null>(
    null
  );

  useEffect(() => {
    if (!parentAdminGroupId) {
      return;
    }

    const abortController = new AbortController();
    void fetchGroupById(parentAdminGroupId, {
      signal: abortController.signal,
    })
      .then(setParentAdminGroup)
      .catch(() => {
        // Submission can safely use the inherited ID without the optional
        // display details supplied by this request.
      });

    return () => abortController.abort();
  }, [parentAdminGroupId]);

  const config: CreateWaveConfig = parentAdminGroupId
    ? {
        ...waveConfig.config,
        groups: {
          ...waveConfig.config.groups,
          admin: waveConfig.config.groups.admin ?? parentAdminGroupId,
        },
      }
    : waveConfig.config;
  const groupsCache =
    parentAdminGroupId && parentAdminGroup?.id === parentAdminGroupId
      ? {
          ...waveConfig.groupsCache,
          [parentAdminGroup.id]: parentAdminGroup,
        }
      : waveConfig.groupsCache;

  return {
    ...waveConfig,
    config,
    groupsCache,
  };
}
