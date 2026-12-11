import { containsDisallowedLink } from "@/components/drops/view/part/dropPartMarkdown/linkPreviewDetection";
import type { CreateDropConfig } from "@/entities/IDrop";
import { ApiDropType } from "@/generated/models/ApiDropType";

/**
 * Whether the wave's chat rules stop this drop: slow mode, or a link while
 * links are restricted. Only chat drops are checked.
 */
export const isBlockedChatDropRequest = ({
  dropRequest,
  isChatBlockedBySlowMode,
  isChatLinksRestrictionActive,
}: {
  readonly dropRequest: CreateDropConfig;
  readonly isChatBlockedBySlowMode: boolean;
  readonly isChatLinksRestrictionActive: boolean;
}): boolean => {
  if (dropRequest.drop_type !== ApiDropType.Chat) {
    return false;
  }

  if (isChatBlockedBySlowMode) {
    return true;
  }

  return (
    isChatLinksRestrictionActive &&
    dropRequest.parts.some((part) => containsDisallowedLink(part.content))
  );
};
