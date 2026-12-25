"use client";

import "@/i18n/namespaces/wave-drop-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { localizeSanitizedError } from "@/i18n/localizeSanitizedError";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiDropModerationStatus } from "@/generated/models/ApiDropModerationStatus";
import { sanitizeErrorForUser } from "@/utils/error-sanitizer";
import type { ProcessedContent } from "./media-utils";
import { buildProcessedContent } from "./media-utils";
import {
  DROP_DETAIL_STALE_TIME_MS,
  fetchDropByIdBatched,
  getDropQueryKey,
} from "@/services/api/drop-api";

interface UseDropContentResult {
  drop: ApiDrop | null;
  content: ProcessedContent;
  isLoading: boolean;
  error: unknown;
}

/**
 * Custom hook to fetch and process drop content
 */
export const useDropContent = (
  dropId: string,
  dropPartId: number,
  maybeDrop: ApiDrop | null
): UseDropContentResult => {
  const locale = useBrowserLocale();
  const previewPart = maybeDrop?.parts.find((p) => p.part_id === dropPartId);
  const authoritativeModeratedDrop =
    maybeDrop?.moderation?.status !== undefined &&
    maybeDrop.moderation.status !== ApiDropModerationStatus.Visible
      ? maybeDrop
      : null;
  const shouldFetchDrop =
    authoritativeModeratedDrop === null &&
    (!maybeDrop ||
      (!previewPart?.content?.trim() &&
        (previewPart?.media.length ?? 0) === 0));

  // Fetch drop data
  const {
    data: drop,
    isFetching,
    error,
  } = useQuery<ApiDrop | undefined>({
    queryKey: getDropQueryKey(dropId),
    queryFn: () => fetchDropByIdBatched(dropId),
    placeholderData: (previousDrop) => maybeDrop ?? previousDrop,
    enabled: shouldFetchDrop,
    staleTime: DROP_DETAIL_STALE_TIME_MS,
  });
  const resolvedDrop: ApiDrop | null =
    authoritativeModeratedDrop ?? drop ?? maybeDrop ?? null;

  const content = useMemo<ProcessedContent>(() => {
    if (isFetching && resolvedDrop === null) {
      return {
        segments: [
          {
            type: "text",
            content: t(locale, "waves.dropControls.waveActivity.loadingStatus"),
          },
        ],
        apiMedia: [],
      };
    }

    if (error !== null) {
      const errorMsg = localizeSanitizedError(
        locale,
        sanitizeErrorForUser(error)
      );

      return { segments: [{ type: "text", content: errorMsg }], apiMedia: [] };
    }

    if (resolvedDrop === null) {
      return { segments: [], apiMedia: [] };
    }

    const part = resolvedDrop.parts.find((p) => p.part_id === dropPartId);
    if (part === undefined) {
      return { segments: [], apiMedia: [] };
    }

    return buildProcessedContent(part.content, part.media);
  }, [resolvedDrop, dropPartId, isFetching, error, locale]);

  return {
    drop: resolvedDrop,
    content,
    isLoading: isFetching && resolvedDrop === null,
    error,
  };
};
