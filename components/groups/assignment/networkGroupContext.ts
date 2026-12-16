import { createContext, useContext } from "react";
import { CreateWaveInlineGroupRuleType } from "@/components/waves/create-wave/groups/createWaveInlineGroupBuilder";

/**
 * True while the group being edited is for a wave on the 6529 Network. The
 * criteria editor then offers only what a group there can hold: TDH alone,
 * REP received, everyone's NIC, and listed people. Levels, NFTs,
 * collections, xTDH grants, a TDH limit that counts more than TDH, REP
 * given, one person's NIC and hiding the group stay off the page, unless
 * the draft has one set (a group made on 6529.io may): then it shows with
 * a line saying so, so it can be removed or changed. The group writer
 * still refuses each of them with a sentence, as a guard.
 */
export const NetworkGroupContext = createContext(false);

export const useNetworkGroup = (): boolean => useContext(NetworkGroupContext);

/** The criteria a group on the 6529 Network can't hold yet. */
export const NETWORK_GROUP_HIDDEN_RULES: ReadonlySet<CreateWaveInlineGroupRuleType> =
  new Set([
    CreateWaveInlineGroupRuleType.LEVEL,
    CreateWaveInlineGroupRuleType.NFTS,
    CreateWaveInlineGroupRuleType.COLLECTIONS,
    CreateWaveInlineGroupRuleType.XTDH_GRANT,
  ]);
