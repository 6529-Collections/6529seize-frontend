"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { del, get, set } from "@/lib/storage/idb-keyval";
import isEqual from "lodash/isEqual";
import type {
  ArtworkDraft,
  RestoredArtworkDraft,
} from "./artworkSubmissionFormState";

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

export async function readMemesSubmissionDraft({
  key,
  persistent,
}: MemesSubmissionDraftScope) {
  if (localDrafts.has(key)) {
    const draft = localDrafts.get(key);
    return draft ? { draft, savedOnDevice: false } : null;
  }
  if (!persistent) return null;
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
      void set(key, draft).then(() => {
        if (localDrafts.get(key) === draft) localDrafts.delete(key);
        onSaved();
      }, onFailure);
    }, AUTOSAVE_DELAY_MS)
  );
}

function removeDraft({ key, persistent }: MemesSubmissionDraftScope) {
  cancelScheduledWrite(key);
  localDrafts.delete(key);
  if (!persistent) return;
  // A read during deletion must not reopen the outgoing saved draft.
  rememberDraft(key, null);
  void del(key).then(
    () => {
      if (localDrafts.get(key) === null) localDrafts.delete(key);
    },
    () => undefined
  );
}

export function useMemesSubmissionDraft(
  scope: MemesSubmissionDraftScope | undefined,
  draft: ArtworkDraft | null,
  restored: RestoredArtworkDraft | undefined,
  submitted: boolean
) {
  const savedOnOpen = restored?.savedOnDevice ? restored.draft : null;
  const lastDraft = useRef<ArtworkDraft | null>(savedOnOpen);
  const persistedDraft = useRef<ArtworkDraft | null>(savedOnOpen);
  const active = useRef(false);
  const [storageFailed, setStorageFailed] = useState(false);

  const clearDraft = useCallback(() => {
    if (!scope || !lastDraft.current) return;
    lastDraft.current = null;
    persistedDraft.current = null;
    removeDraft(scope);
  }, [scope]);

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
    if (!scope || submitted || isEqual(lastDraft.current, draft)) return;
    if (!draft) {
      clearDraft();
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
  }, [clearDraft, draft, scope, submitted]);
  return { clearDraft, storageFailed };
}
