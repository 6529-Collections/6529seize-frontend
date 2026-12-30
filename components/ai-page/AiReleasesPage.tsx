import {
  getOfferedAiRelease,
  signedByOf,
  AI_PUBLISHER,
  type AiReleaseFeedSnapshot,
} from "@/lib/ai-page/releaseFeed";
import AiReleasesContent from "./AiReleasesContent";
export default function AiReleasesPage({
  snapshot,
}: {
  readonly snapshot: AiReleaseFeedSnapshot;
}) {
  const offered = getOfferedAiRelease(snapshot.releases);
  return (
    <AiReleasesContent
      publisher={AI_PUBLISHER}
      state={snapshot.state}
      releases={snapshot.releases.map((release) => ({
        offered: release === offered,
        release: {
          ...release,
          files: release.files.map((file) => ({
            ...file,
            signedBy: file.signedBy ?? signedByOf(file),
          })),
        },
      }))}
    />
  );
}
