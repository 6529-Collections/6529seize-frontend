import { aiPinnedOpen, type AiPinnedSnapshot } from "@/lib/ai-page/pinned";
import AiPinningSteps from "./AiPinningSteps";
/**
 * The CIDs anyone may pin without accepting a license first: the folder
 * and manifest of every entry whose license is permissive and applies
 * everywhere. A folder two entries share is listed and sized once, whole.
 * The registry index isn't among them: it lists every entry's CIDs.
 * @api Exported for the page's tests.
 */
export function aiPinnedPermissiveCids(snapshot: AiPinnedSnapshot) {
  const cids = new Set<string>();
  const folders = new Map<string, number>();
  let entries = 0;
  for (const entry of snapshot.entries) {
    if (!aiPinnedOpen(entry)) {
      continue;
    }
    entries += 1;
    cids.add(entry.filesCid);
    cids.add(entry.manifestCid);
    folders.set(entry.filesCid, entry.folderBytes);
  }
  const bytes = [...folders.values()].reduce((sum, size) => sum + size, 0);
  return { cids: [...cids], entries, bytes };
}

export default function AiPinnedPinning({
  snapshot,
}: {
  readonly snapshot: AiPinnedSnapshot;
}) {
  const converted = snapshot.entries.filter((entry) => entry.converted).length;
  return (
    <AiPinningSteps
      {...aiPinnedPermissiveCids(snapshot)}
      converted={converted}
    />
  );
}
