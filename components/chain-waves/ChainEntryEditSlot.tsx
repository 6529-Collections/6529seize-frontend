"use client";

import { useState } from "react";
import { useChainRuleVersionQuery } from "@/components/chain-identity/chainRuleVersion";
import { createLazyComponentLoader } from "@/components/utils/lazy-load/createLazyComponentLoader";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { isEntryDrop } from "@/helpers/waves/entry-drop.helpers";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import {
  useChainWavesActive,
  useWaveMovedToChain,
} from "@/hooks/useWavesMovePhase";
import { chainTakesEdits } from "@/lib/chain-waves/entryEdit";
import type { ChainEntryEditPanelProps } from "./ChainEntryEditPanel";

// An entry's edit and its "Edited" record read the 6529 Network, so they
// load only where they can apply: a moved wave's entry once the chain
// takes edits, not with every wave page.
const editPanel = createLazyComponentLoader<ChainEntryEditPanelProps>(
  () => import("./ChainEntryEditPanel")
);
const LoadedEditPanel = editPanel.Loaded;

/**
 * Where an entry on the 6529 Network shows its Edit action (to its author,
 * for 15 minutes from its first submission) and, once edited, that it was
 * and the votes it reset for the viewer. Nothing before the chain takes
 * edits (`chainTakesEdits`: rule version 17 or later, on a validator
 * release that runs them), nor outside a wave that moved there. Once the
 * page has read a rule version that takes edits it stays, so a failed read
 * of the version later doesn't close a form the author has open: Edit
 * waits until the version reads again.
 */
export function ChainEntryEditSlot({ drop }: { readonly drop: ExtendedDrop }) {
  const active = useChainWavesActive();
  const moved = useWaveMovedToChain(drop.wave);
  const { isAuthor } = useDropInteractionRules(drop);
  const enabled =
    active && moved && isEntryDrop(drop) && !drop.id.startsWith("temp-");
  const ruleVersion = useChainRuleVersionQuery(enabled);
  const takesEdits = chainTakesEdits(ruleVersion);
  const [tookEdits, setTookEdits] = useState(false);
  if (takesEdits && !tookEdits) {
    setTookEdits(true);
  }
  const visible = enabled && (takesEdits || tookEdits);
  const isReady = editPanel.useIsReady({ enabled: visible });
  if (!visible || !isReady) {
    return null;
  }
  return (
    <LoadedEditPanel
      drop={drop}
      ruleVersion={ruleVersion}
      isAuthor={isAuthor}
    />
  );
}
