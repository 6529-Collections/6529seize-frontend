import { aiReleaseList } from "@/lib/ai-page/releaseList";
import type { AiRelease } from "@/lib/ai-page/releaseFeed";
import type { ValidatorFeedSupport } from "@/lib/validator-page/releaseFeed";
import AiReleaseAlertContent from "./AiReleaseAlertContent";
export default function AiReleaseAlert({
  release,
  support,
}: {
  readonly release: AiRelease;
  readonly support?: ValidatorFeedSupport | undefined;
}) {
  const unsafe = Boolean(release.unsafeReason);
  if (!unsafe && !release.urgent) {
    return null;
  }
  return (
    <AiReleaseAlertContent
      release={release}
      support={support}
      href={aiReleaseList.releaseHref(release.version)}
    />
  );
}
