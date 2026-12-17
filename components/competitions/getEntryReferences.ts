import type { DropEditorHandles } from "@/components/drops/create/DropEditor";
import { getMentionedGroupsFromText } from "@/helpers/waves/drop-group-mentions";

export function getEntryReferences(
  snapshot: NonNullable<ReturnType<DropEditorHandles["getDropSnapshot"]>>,
  isWaveAdmin: boolean
) {
  return {
    mentioned_waves: snapshot.mentioned_waves ?? [],
    mentioned_groups: getMentionedGroupsFromText(
      snapshot.parts.map((part) => part.content ?? "").join("\n"),
      isWaveAdmin
    ),
    ...(snapshot.hide_link_preview !== undefined
      ? { hide_link_preview: snapshot.hide_link_preview }
      : {}),
  };
}
