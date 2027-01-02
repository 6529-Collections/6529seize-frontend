import "@/i18n/namespaces/browser-wallet-network";
import "@/i18n/namespaces/chain-identity";
import type { NetworkSignature } from "@/lib/desktop/wallet-network/check";

const RATING_AFTER = "browserConnector.network.after.RatingSet";
const PROXY_RATING_AFTER = "browserConnector.network.after.PtdhRate";
const PROXY_GRANT_AFTER = "browserConnector.network.after.PtdhGrant";
const AFTER_KEYS = {
  VoteSet: "browserConnector.network.after.VoteSet",
  "RatingSet.rep": RATING_AFTER,
  "RatingSet.nic": RATING_AFTER,
  "RatingSet.waveRep": RATING_AFTER,
  "RatingSet.waveRepNoCategory": RATING_AFTER,
  PollBallotSet: "browserConnector.network.after.PollBallotSet",
  HandleClaim: "browserConnector.network.after.HandleClaim",
  "HandleClaim.first": "browserConnector.network.after.HandleClaimFirst",
  SettlementRequest: "browserConnector.network.after.SettlementRequest",
  "SettlementRequest.one": "browserConnector.network.after.SettlementRequest",
  BalanceTransfer: "browserConnector.network.after.BalanceTransfer",
  IdentityRemove: "browserConnector.network.after.IdentityRemove",
  IdentityJoin: "browserConnector.network.after.IdentityJoin",
  "DelegationSet.identity": "browserConnector.network.after.DelegationSet",
  "DelegationSet.wallet": "browserConnector.network.after.DelegationSet",
  DelegationRevoke: "browserConnector.network.after.DelegationRevoke",
  WavePolicyReplace: "browserConnector.network.after.WavePolicyReplace",
  PolicyCancel: "browserConnector.network.after.PolicyCancel",
  WavePauseSet: "browserConnector.network.after.WavePauseSet",
  WavePauseRemove: "browserConnector.network.after.WavePauseRemove",
  DecisionArchive: "browserConnector.network.after.DecisionArchive",
  GroupCreate: "browserConnector.network.after.GroupCreate",
  GroupReplace: "browserConnector.network.after.GroupReplace",
  ModerationDecide: "browserConnector.network.after.ModerationDecide",
  WaveCreate: "browserConnector.network.after.WaveCreate",
  "PtdhGrant.identity": PROXY_GRANT_AFTER,
  "PtdhGrant.wallet": PROXY_GRANT_AFTER,
  "PtdhGrant.many": PROXY_GRANT_AFTER,
  PtdhRevoke: "browserConnector.network.after.PtdhRevoke",
  PtdhEndSet: "browserConnector.network.after.PtdhEndSet",
  "PtdhRate.rep": PROXY_RATING_AFTER,
  "PtdhRate.nic": PROXY_RATING_AFTER,
  "PtdhRate.waveRep": PROXY_RATING_AFTER,
  "PtdhRate.waveRepNoCategory": PROXY_RATING_AFTER,
  "PtdhRevoke.one": "browserConnector.network.after.PtdhRevoke",
} as const;

export const afterKey = (
  network: Pick<NetworkSignature, "title" | "handleRuleVersion">
) => {
  if (
    network.title === "HandleClaim.first" &&
    (network.handleRuleVersion ?? 0n) >= 21n
  ) {
    return "chainIdentity.onboarding.active";
  }
  return Object.hasOwn(AFTER_KEYS, network.title)
    ? AFTER_KEYS[network.title as keyof typeof AFTER_KEYS]
    : null;
};
