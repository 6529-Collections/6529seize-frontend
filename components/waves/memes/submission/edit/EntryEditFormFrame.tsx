"use client";

import type { ReactNode } from "react";
import { EntryEditResetVotesConfirmation } from "./EntryEditResetVotesConfirmation";
import type { ResetVotesConfirmation } from "./useEntryEditSave";

interface EntryEditFormFrameProps {
  /** Editing an entry; any other form renders its children unchanged. */
  readonly active: boolean;
  readonly confirmation: ResetVotesConfirmation | null;
  /** Why the last save didn't go through, kept in the form until the next try. */
  readonly error: string | null;
  /** A calm outcome that isn't an error (a declined signature). */
  readonly notice?: string | null | undefined;
  /** The edit goes to the 6529 Network, where signing it pays a fee. */
  readonly onNetwork?: boolean | undefined;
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
  notice = null,
  onNetwork = false,
  onConfirm,
  onCancel,
  children,
}: EntryEditFormFrameProps) {
  if (!active) return <>{children}</>;
  // A column: the message takes room from the scrolling form, so the footer
  // with Save stays on screen.
  return (
    <div className="tw-flex tw-h-full tw-min-h-0 tw-flex-col">
      {error && !confirmation && (
        <p
          role="alert"
          className="tw-m-0 tw-shrink-0 tw-px-4 tw-pb-3 tw-pt-4 tw-text-sm tw-font-medium tw-text-error md:tw-px-8"
        >
          {error}
        </p>
      )}
      {notice && !error && !confirmation && (
        <output className="tw-m-0 tw-block tw-shrink-0 tw-px-4 tw-pb-3 tw-pt-4 tw-text-sm tw-font-medium tw-text-iron-200 md:tw-px-8">
          {notice}
        </output>
      )}
      {confirmation && (
        <EntryEditResetVotesConfirmation
          voterCount={confirmation.voterCount}
          onNetwork={onNetwork}
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      )}
      <div hidden={Boolean(confirmation)} className="tw-min-h-0 tw-flex-1">
        {children}
      </div>
    </div>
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
