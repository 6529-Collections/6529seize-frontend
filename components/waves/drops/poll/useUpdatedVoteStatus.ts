"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const UPDATED_VOTE_STATUS_DURATION_MS = 2500;

export const useUpdatedVoteStatus = () => {
  const showUpdatedTimeoutRef = useRef<ReturnType<
    typeof globalThis.setTimeout
  > | null>(null);
  const [showUpdated, setShowUpdated] = useState(false);

  const flashUpdatedVoteStatus = useCallback(() => {
    setShowUpdated(true);

    if (showUpdatedTimeoutRef.current) {
      globalThis.clearTimeout(showUpdatedTimeoutRef.current);
    }

    showUpdatedTimeoutRef.current = globalThis.setTimeout(() => {
      setShowUpdated(false);
      showUpdatedTimeoutRef.current = null;
    }, UPDATED_VOTE_STATUS_DURATION_MS);
  }, []);

  const clearUpdatedVoteStatus = useCallback(() => {
    if (showUpdatedTimeoutRef.current) {
      globalThis.clearTimeout(showUpdatedTimeoutRef.current);
      showUpdatedTimeoutRef.current = null;
    }

    setShowUpdated(false);
  }, []);

  useEffect(() => {
    return () => {
      if (showUpdatedTimeoutRef.current) {
        globalThis.clearTimeout(showUpdatedTimeoutRef.current);
      }
    };
  }, []);

  return {
    clearUpdatedVoteStatus,
    flashUpdatedVoteStatus,
    showUpdated,
  };
};
