"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { del, get, set } from "@/lib/storage/idb-keyval";
import isEqual from "lodash/isEqual";
import type {
  ArtworkDraft,
  RestoredArtworkDraft,
} from "./artworkSubmissionDraft";

export interface MemesSubmissionDraftScope {
  readonly key: string;
  readonly persistent: boolean;
}

// Keep the latest edit available for a same-page return even while IndexedDB
// is committing it or when browser storage is unavailable.
const localDrafts = new Map<string, ArtworkDraft | null>();
const MAX_MEMORY_DRAFTS = 2;

function rememberDraft(key: string, draft: ArtworkDraft | null) {
  localDrafts.delete(key);
  localDrafts.set(key, draft);
  if (localDrafts.size <= MAX_MEMORY_DRAFTS) return;
  const oldest = localDrafts.keys().next().value;
  if (oldest !== undefined) localDrafts.delete(oldest);
}

function discardMarkerKey(key: string) {
  return `discarded-memes-draft:${key}`;
}

function readDiscardMarker(key: string) {
  try {
    return globalThis.localStorage.getItem(discardMarkerKey(key));
  } catch {
    return null;
  }
}

function clearDiscardMarker(key: string, marker: string | null) {
  if (!marker || readDiscardMarker(key) !== marker) return;
  try {
    globalThis.localStorage.removeItem(discardMarkerKey(key));
  } catch {
    // A prior marker can still be retried if local storage is unavailable.
  }
}

function markDiscarded(key: string) {
  try {
    const marker = globalThis.crypto.randomUUID();
    globalThis.localStorage.setItem(discardMarkerKey(key), marker);
    return marker;
  } catch {
    return null;
  }
}

async function removeStoredDraft(key: string) {
  try {
    await del(key);
  } catch {
    // Replace the record in its own store if deletion is unavailable.
    await set(key, null);
  }
}

export async function readMemesSubmissionDraft({
  key,
  persistent,
}: MemesSubmissionDraftScope) {
  const localDraft = localDrafts.get(key);
  if (localDraft) return { draft: localDraft, savedOnDevice: false };
  if (!persistent) return null;
  const discardMarker = readDiscardMarker(key);
  if (discardMarker) {
    void removeStoredDraft(key).then(
      () => finishDiscard(key, discardMarker),
      () => undefined
    );
    return null;
  }
  if (localDraft === null) return null;
  const draft = await get<ArtworkDraft>(key);
  return draft ? { draft, savedOnDevice: true } : null;
}

const pendingWrites = new Map<string, ReturnType<typeof setTimeout>>();
const AUTOSAVE_DELAY_MS = 200;

function cancelScheduledWrite(key: string) {
  const timer = pendingWrites.get(key);
  if (timer !== undefined) clearTimeout(timer);
  pendingWrites.delete(key);
}

function saveDraft(
  { key, persistent }: MemesSubmissionDraftScope,
  draft: ArtworkDraft,
  onSaved: () => void,
  onFailure: () => void
) {
  rememberDraft(key, draft);
  if (!persistent) return;
  cancelScheduledWrite(key);
  // Coalesce typing before writing a snapshot that can contain a large file.
  // The pending write survives a route unmount.
  pendingWrites.set(
    key,
    setTimeout(() => {
      pendingWrites.delete(key);
      const discardMarker = readDiscardMarker(key);
      void set(key, draft).then(() => {
        clearDiscardMarker(key, discardMarker);
        if (localDrafts.get(key) === draft) localDrafts.delete(key);
        onSaved();
      }, onFailure);
    }, AUTOSAVE_DELAY_MS)
  );
}

function finishDiscard(key: string, marker: string | null) {
  clearDiscardMarker(key, marker);
  if (localDrafts.get(key) === null) localDrafts.delete(key);
}

function removeDraft(
  { key, persistent }: MemesSubmissionDraftScope,
  onFailure: () => void
) {
  cancelScheduledWrite(key);
  localDrafts.delete(key);
  if (!persistent) return;
  // A read during deletion must not reopen the outgoing saved draft.
  rememberDraft(key, null);
  const marker = markDiscarded(key);
  void removeStoredDraft(key).then(() => {
    clearDiscardMarker(key, marker);
    if (localDrafts.get(key) === null) localDrafts.delete(key);
  }, onFailure);
}

export function useMemesSubmissionDraft(
  scope: MemesSubmissionDraftScope | undefined,
  draft: ArtworkDraft | null,
  restored: RestoredArtworkDraft | undefined,
  submitted: boolean,
  onRemoveFailed: () => void
) {
  const savedOnOpen = restored?.savedOnDevice ? restored.draft : null;
  const lastDraft = useRef<ArtworkDraft | null>(savedOnOpen);
  const persistedDraft = useRef<ArtworkDraft | null>(savedOnOpen);
  const active = useRef(false);
  const retired = useRef(false);
  const [storageFailed, setStorageFailed] = useState(false);

  const forgetDraft = useCallback(() => {
    if (!scope || !lastDraft.current) return;
    lastDraft.current = null;
    persistedDraft.current = null;
    removeDraft(scope, onRemoveFailed);
  }, [onRemoveFailed, scope]);
  const clearDraft = useCallback(() => {
    retired.current = true;
    forgetDraft();
  }, [forgetDraft]);

  // Register before the save effect so its async results can check this lifetime.
  useLayoutEffect(() => {
    if (!scope || submitted) return;
    active.current = true;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (lastDraft.current && lastDraft.current !== persistedDraft.current) {
        event.preventDefault();
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- Support older WebViews.
        event.returnValue = true;
      }
    };
    globalThis.addEventListener("beforeunload", beforeUnload);
    return () => {
      active.current = false;
      globalThis.removeEventListener("beforeunload", beforeUnload);
    };
  }, [scope, submitted]);

  useLayoutEffect(() => {
    if (
      !scope ||
      submitted ||
      retired.current ||
      isEqual(lastDraft.current, draft)
    )
      return;
    if (!draft) {
      forgetDraft();
      return;
    }
    const handleResult = (saved: boolean) => {
      if (saved && lastDraft.current) persistedDraft.current = draft;
      if (active.current && lastDraft.current === draft)
        setStorageFailed(!saved);
    };
    lastDraft.current = draft;
    saveDraft(
      scope,
      draft,
      () => handleResult(true),
      () => handleResult(false)
    );
  }, [draft, forgetDraft, scope, submitted]);
  return { clearDraft, storageFailed };
}
