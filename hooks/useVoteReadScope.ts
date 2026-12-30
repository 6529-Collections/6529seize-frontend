"use client";

import { VotePageChanged } from "@/services/api/vote-page";
import { useState } from "react";
import { CancelledError } from "@tanstack/react-query";
import {
  PENDING_PROFILE_QUERY_VIEWER,
  useProfileQueryViewer,
} from "@/hooks/useProfileQueryViewer";
import { getCurrentProfileQueryViewer } from "@/services/auth/profile-query-viewer";

export function useVoteReadScope(dropId: string, enabled: boolean) {
  const viewer = useProfileQueryViewer();
  const entry =
    enabled && viewer !== PENDING_PROFILE_QUERY_VIEWER
      ? dropId.trim() || null
      : null;
  const read = async <T>(
    signal: AbortSignal,
    request: (id: string) => Promise<T>
  ) => {
    // Session-aware fetch can refresh credentials during a request.
    // A result may only populate the key for its original session.
    const active = () =>
      !signal.aborted && viewer === getCurrentProfileQueryViewer();
    if (!entry || !active()) throw new CancelledError({ revert: true });
    const value = await request(entry);
    if (!active()) throw new CancelledError({ revert: true });
    return value;
  };
  return { entry, viewer, read };
}

type VoteReadResult<T> = {
  readonly data: T | undefined;
  readonly isFetchedAfterMount: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly failureReason: unknown;
  readonly fetchStatus: string;
};

function transportError(error: unknown) {
  return (
    (error instanceof DOMException && error.name === "TimeoutError") ||
    (error instanceof Error &&
      !("status" in error) &&
      /^(?:network request failed|network error:|failed to fetch|load failed)/i.test(
        error.message
      ))
  );
}

// A transport failure may keep only the last result this open panel actually
// displayed. A denial followed by a timeout must not restore cached voters.
export function useVisibleVoteRead<T>(
  entry: string | null,
  viewer: string | null,
  query: VoteReadResult<T>
): T | undefined {
  const [shown, setShown] = useState<{
    entry: string;
    viewer: string | null;
    data: T;
  } | null>(null);
  const error = query.failureReason ?? query.error;
  const same =
    shown !== null &&
    shown.entry === entry &&
    shown.viewer === viewer &&
    shown.data === query.data;
  const visible =
    !!entry &&
    query.data !== undefined &&
    query.isFetchedAfterMount &&
    query.fetchStatus !== "paused" &&
    (query.isError || (error !== null && error !== undefined)
      ? same && (error instanceof VotePageChanged || transportError(error))
      : true);
  if (!visible && shown) setShown(null);
  if (visible && !same) setShown({ entry, viewer, data: query.data });
  return visible ? query.data : undefined;
}
