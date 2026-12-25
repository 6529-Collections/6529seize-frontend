"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import MemesArtSubmissionModal from "@/components/waves/memes/LazyMemesArtSubmissionModal";
import type { ApiWave } from "@/generated/models/ApiWave";
import { competitionPresentationWave } from "@/helpers/competition-presentation.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { isEntryEditEnabled } from "./entryEditFeature";
import { EntryEditFormOwnerContext } from "./entryEditFormOwnerContext";

type EditTarget = { readonly drop: ExtendedDrop; readonly wave: ApiWave };

/**
 * After the form closes, focus goes back to the entry and it scrolls into
 * view: its Edit (the opener, or the remounted card's), else its card.
 */
function returnToEntry(drop: ExtendedDrop, opener: HTMLElement | null) {
  const entryId = drop.competition_entry?.entry_id;
  const card = entryId
    ? document.querySelector<HTMLElement>(
        `[data-competition-entry="${entryId}"]`
      )
    : null;
  // A reused row can show another entry: only this entry's Edit counts.
  const ownOpener =
    opener?.isConnected && opener.dataset["entryEditTrigger"] === drop.id
      ? opener
      : null;
  const target =
    ownOpener ??
    document.querySelector<HTMLElement>(
      `[data-entry-edit-trigger="${drop.id}"]`
    ) ??
    card?.querySelector<HTMLElement>("button, a[href]") ??
    null;
  if (!target) return;
  target.scrollIntoView({ block: "nearest" });
  target.focus({ preventScroll: true });
}

/**
 * Keeps an entry's edit form mounted while the leaderboard under it
 * refreshes: a save resets votes, the entry can change rows, and its card
 * remounts, but the form and its success screen stay. While entry editing is
 * off it offers no owner and opens no form.
 */
export function EntryEditFormOwner({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [target, setTarget] = useState<EditTarget | null>(null);
  // Where the form was opened from, and for which entry.
  const openedRef = useRef<{
    readonly drop: ExtendedDrop;
    readonly opener: HTMLElement | null;
  } | null>(null);
  const open = useCallback((next: EditTarget) => {
    openedRef.current = {
      drop: next.drop,
      opener:
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
    };
    setTarget(next);
  }, []);
  const close = useCallback(() => {
    const opened = openedRef.current;
    openedRef.current = null;
    setTarget(null);
    // After the dialog has unmounted and restored its own focus.
    if (opened)
      requestAnimationFrame(() => returnToEntry(opened.drop, opened.opener));
  }, []);
  const enabled = isEntryEditEnabled();
  const competition = target?.drop.competition_context?.data.competition;
  return (
    <EntryEditFormOwnerContext.Provider value={enabled ? open : null}>
      {children}
      {enabled && target && (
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
