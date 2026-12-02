"use client";

import { useCallback, useState, type ReactNode } from "react";
import MemesArtSubmissionModal from "@/components/waves/memes/LazyMemesArtSubmissionModal";
import type { ApiWave } from "@/generated/models/ApiWave";
import { competitionPresentationWave } from "@/helpers/competition-presentation.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { EntryEditFormOwnerContext } from "./entryEditFormOwnerContext";

/**
 * Keeps an entry's edit form mounted while the leaderboard under it
 * refreshes: a save resets votes, the entry can change rows, and its card
 * remounts, but the form and its success screen stay.
 */
export function EntryEditFormOwner({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [target, setTarget] = useState<{
    readonly drop: ExtendedDrop;
    readonly wave: ApiWave;
  } | null>(null);
  const close = useCallback(() => setTarget(null), []);
  const competition = target?.drop.competition_context?.data.competition;
  return (
    <EntryEditFormOwnerContext.Provider value={setTarget}>
      {children}
      {target && (
        <MemesArtSubmissionModal
          key={target.drop.id}
          isOpen
          wave={
            competition
              ? competitionPresentationWave(target.wave, competition)
              : target.wave
          }
          sourceDrop={target.drop}
          editing
          onClose={close}
        />
      )}
    </EntryEditFormOwnerContext.Provider>
  );
}
