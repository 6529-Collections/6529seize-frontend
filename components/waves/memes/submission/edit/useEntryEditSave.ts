"use client";

import "@/i18n/namespaces/entry-edit";
import { useCallback, useRef, useState, type RefObject } from "react";
import { useAuth } from "@/components/auth/Auth";
import { ApiCompetitionEntryStatus } from "@/generated/models/ApiCompetitionEntryStatus";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { CompetitionEntryEditTarget } from "@/hooks/competitions/useCompetitionEntrySubmit";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import { fetchDropCompetitionContextNow } from "@/services/api/competition-entry-edit-api";
import { getStructuredApiErrorCode } from "@/services/api/common-api";
import {
  getEntryEditClosedReason,
  getEntryEditErrorMessageKey,
} from "./entryEditMessages";
import { getEntryEditDeadline } from "./entryEditWindow";

/** Why the form can no longer save: the window ended, or the entry changed. */
export type EntryEditClosedReason = "window" | "entry";

export interface ResetVotesConfirmation {
  readonly target: CompetitionEntryEditTarget;
  readonly voterCount: number;
  /** The window's end, checked again when the artist confirms. */
  readonly deadline: number;
}

/**
 * Saving an edit: before signing, the entry must still be the artist's
 * active entry inside its window (the server decides again), and an entry
 * with votes asks first, because the edit resets them. A refusal found here
 * stays in the form (`error`) as well as in a toast; a permanent one also
 * closes the form for saving (`closedReason`).
 */
export function useEntryEditSave({
  sourceDrop,
  waveId,
  editTargetRef,
  submit,
}: {
  readonly sourceDrop: ExtendedDrop | undefined;
  readonly waveId: string;
  /** Read by the form's submit; set only while an edit submit runs. */
  readonly editTargetRef: RefObject<CompetitionEntryEditTarget | null>;
  readonly submit: () => Promise<unknown>;
}) {
  const locale = useBrowserLocale();
  const { setToast } = useAuth();
  const [isChecking, setIsChecking] = useState(false);
  const [confirmation, setConfirmation] =
    useState<ResetVotesConfirmation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closedReason, setClosedReason] =
    useState<EntryEditClosedReason | null>(null);
  // Where focus was when the confirmation opened.
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const refuse = useCallback(
    (key: MessageKey, closed: EntryEditClosedReason | null = null) => {
      const message = t(locale, key);
      setError(message);
      if (closed) setClosedReason(closed);
      setToast({
        type: "error",
        title: t(locale, "memes.entryEdit.saveFailedTitle"),
        description: message,
      });
    },
    [locale, setToast]
  );

  const submitEdit = useCallback(
    async (target: CompetitionEntryEditTarget) => {
      editTargetRef.current = target;
      try {
        return await submit();
      } finally {
        editTargetRef.current = null;
      }
    },
    [editTargetRef, submit]
  );

  /**
   * The pre-sign check: the entry to save now, or null when it was refused
   * or the vote reset must be confirmed first.
   */
  const check = useCallback(
    async (
      drop: ExtendedDrop,
      focused: HTMLElement | null
    ): Promise<CompetitionEntryEditTarget | null> => {
      const context = await fetchDropCompetitionContextNow(waveId, drop.id);
      const entry = context.entry;
      if (
        entry?.drop_id !== drop.id ||
        entry.status !== ApiCompetitionEntryStatus.Active
      ) {
        refuse(
          entry?.drop_id === drop.id &&
            entry.status === ApiCompetitionEntryStatus.Withdrawn
            ? "memes.entryEdit.error.withdrawn"
            : "memes.entryEdit.error.notActive",
          "entry"
        );
        return null;
      }
      const deadline = getEntryEditDeadline(entry.submitted_at);
      if (deadline === null || Date.now() >= deadline) {
        refuse("memes.entryEdit.error.windowClosed", "window");
        return null;
      }
      const target = { entryId: entry.id, dropId: entry.drop_id };
      const voterCount = context.vote_summary?.raters_count ?? 0;
      if (voterCount > 0) {
        returnFocusRef.current = focused;
        setConfirmation({ target, voterCount, deadline });
        return null;
      }
      return target;
    },
    [refuse, waveId]
  );

  const save = useCallback(async () => {
    if (!sourceDrop) return;
    // Read before the check disables Save: Keep Editing returns focus here.
    const focused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setError(null);
    setIsChecking(true);
    let ready: CompetitionEntryEditTarget | null = null;
    try {
      ready = await check(sourceDrop, focused);
    } catch (error_) {
      refuse(
        getEntryEditErrorMessageKey(error_) ??
          "memes.entryEdit.error.unavailable",
        getEntryEditClosedReason(getStructuredApiErrorCode(error_))
      );
    } finally {
      setIsChecking(false);
    }
    // The save itself reports its own outcome; the check is over.
    if (ready) await submitEdit(ready);
  }, [check, refuse, sourceDrop, submitEdit]);

  const confirm = useCallback(() => {
    const pending = confirmation;
    setConfirmation(null);
    if (!pending) return;
    // Left open past the window: no upload or signature for a refused save.
    if (Date.now() >= pending.deadline) {
      refuse("memes.entryEdit.error.windowClosed", "window");
      return;
    }
    submitEdit(pending.target).catch(() => undefined);
  }, [confirmation, refuse, submitEdit]);

  const cancel = useCallback(() => {
    setConfirmation(null);
    const returnFocus = returnFocusRef.current;
    returnFocusRef.current = null;
    // The form stayed mounted (hidden): focus goes back to Save.
    requestAnimationFrame(() => returnFocus?.focus());
  }, []);

  return {
    isChecking,
    confirmation,
    error,
    closedReason,
    save,
    confirm,
    cancel,
  };
}
