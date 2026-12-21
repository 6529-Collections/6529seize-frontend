import {
  getNewestAiRelease,
  getOfferedAiRelease,
  AI_PUBLISHER,
  type AiReleaseFeedSnapshot,
} from "@/lib/ai-page/releaseFeed";
import type { VisitorPlatform } from "@/lib/validator-page/detectSystem";
import { shortCommit } from "@/lib/validator-page/releaseFiles";
import AiReleaseAlert from "./AiReleaseAlert";
import AiVerify from "./AiVerify";
import AiDownloadContent from "./AiDownloadContent";
export default function AiDownloadPage({
  snapshot,
  platform,
}: {
  readonly snapshot: AiReleaseFeedSnapshot;
  /** The server's guess at the visitor's system, from the User-Agent. */
  readonly platform: VisitorPlatform;
}) {
  const newest = getNewestAiRelease(snapshot.releases);
  const release = getOfferedAiRelease(snapshot.releases);
  return (
    <AiDownloadContent
      publisher={AI_PUBLISHER}
      platform={platform}
      state={snapshot.state}
      newest={newest}
      release={release}
      commit={release ? shortCommit(release.commit) : null}
      alert={
        newest && <AiReleaseAlert release={newest} support={snapshot.support} />
      }
      verify={release && <AiVerify release={release} />}
    />
  );
}
