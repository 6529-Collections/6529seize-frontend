"use client";

import type { ReactNode } from "react";
import { EntryEditResetVotesConfirmation } from "./EntryEditResetVotesConfirmation";
import type { ResetVotesConfirmation } from "./useEntryEditSave";

interface EntryEditFormFrameProps {
  /** Editing an entry; any other form renders its children unchanged. */
  readonly active: boolean;
  readonly confirmation: ResetVotesConfirmation | null;
  /** A refusal found before signing, kept in the form until the next try. */
  readonly error: string | null;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly children: ReactNode;
}

/**
 * The edit form in one stable tree: it stays mounted (hidden) under the vote
 * reset confirmation, so Keep Editing returns focus to Save.
 */
export function EntryEditFormFrame({
  active,
  confirmation,
  error,
  onConfirm,
  onCancel,
  children,
}: EntryEditFormFrameProps) {
  if (!active) return <>{children}</>;
  return (
    <>
      {error && !confirmation && (
        <p
          role="alert"
          className="tw-text-red-300 tw-m-0 tw-px-4 tw-pt-4 tw-text-sm tw-font-medium md:tw-px-8"
        >
          {error}
        </p>
      )}
      {confirmation && (
        <EntryEditResetVotesConfirmation
          voterCount={confirmation.voterCount}
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      )}
      <div hidden={Boolean(confirmation)} className="tw-h-full">
        {children}
      </div>
    </>
  );
}

/** Polite announcements while editing (the check, the last minutes). */
export function EntryEditLiveStatus({
  active,
  text,
}: {
  readonly active: boolean;
  readonly text: string;
}) {
  if (!active) return null;
  return (
    <span role="status" aria-live="polite" className="tw-sr-only">
      {text}
    </span>
  );
}
