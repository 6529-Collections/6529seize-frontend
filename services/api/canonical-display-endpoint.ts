// A cached GET can outlive its block, even if the next block has the same height.
export function isCanonicalDisplayEndpoint(endpoint: string): boolean {
  const path = endpoint.split("?")[0] ?? "";
  return (
    path === "profile-logs" ||
    /^identities\/[^/]+(?:\/activity)?$/.test(path) ||
    /^profiles\/[^/]+\/(rep|cic)\//.test(path) ||
    /^(?:v[23]\/)?waves\/[^/]+\/(?:polls|leaderboard|voters|decisions|rep|pending-entries|completed)(?:\/|$)/.test(
      path
    ) ||
    /^v2\/waves\/(?:active-votes|profile-activity\/[^/]+)$/.test(path) ||
    /^v3\/waves\/[^/]+\/drops\/[^/]+\/competition-context$/.test(path) ||
    /^v3\/waves\/[^/]+\/competitions\/[^/]+\/(?:leaderboard|activity|entry-contexts)$/.test(
      path
    ) ||
    /^v2\/drops\/[^/]+(?:\/poll\/voters|\/votes|\/votes\/logs|\/vote-summary)?$/.test(
      path
    )
  );
}
