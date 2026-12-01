"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { del, get, set } from "@/lib/storage/idb-keyval";
import type { ArtworkDraft } from "./artworkSubmissionFormState";

export interface MemesSubmissionDraftScope {
  readonly key: string;
  readonly persistent: boolean;
}

// Keep the latest edit available for a same-page return even while IndexedDB
// is committing it or when browser storage is unavailable.
const localDrafts = new Map<string, ArtworkDraft | null>();

export async function readMemesSubmissionDraft({
  key,
  persistent,
}: MemesSubmissionDraftScope) {
  if (localDrafts.has(key)) return localDrafts.get(key) ?? null;
  if (!persistent) return null;
  return (await get<ArtworkDraft>(key)) ?? null;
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
  localDrafts.set(key, draft);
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
  localDrafts.set(key, null);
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
  restored: boolean,
  submitted: boolean
) {
  const hasSavedDraft = useRef(restored);
  const lastDraft = useRef<ArtworkDraft | null>(null);
  const persistedDraft = useRef<ArtworkDraft | null>(null);
  const [storageFailed, setStorageFailed] = useState(false);
  const clearDraft = useCallback(() => {
    if (!scope || !hasSavedDraft.current) return;
    hasSavedDraft.current = false;
    lastDraft.current = null;
    removeDraft(scope);
  }, [scope]);

  useLayoutEffect(() => {
    if (!scope || submitted) return;
    if (!draft) {
      clearDraft();
      return;
    }
    let mounted = true;
    hasSavedDraft.current = true;
    lastDraft.current = draft;
    saveDraft(
      scope,
      draft,
      () => {
        persistedDraft.current = draft;
        if (mounted) setStorageFailed(false);
      },
      () => {
        if (mounted) setStorageFailed(true);
      }
    );
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (lastDraft.current && lastDraft.current !== persistedDraft.current) {
        event.preventDefault();
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- Support older WebViews.
        event.returnValue = true;
      }
    };
    globalThis.addEventListener("beforeunload", beforeUnload);
    return () => {
      mounted = false;
      globalThis.removeEventListener("beforeunload", beforeUnload);
    };
  }, [clearDraft, draft, scope, submitted]);
  return { clearDraft, storageFailed };
}
