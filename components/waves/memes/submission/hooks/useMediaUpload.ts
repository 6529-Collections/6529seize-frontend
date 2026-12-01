"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import { getUploadFailureMessage } from "@/services/uploads/MediaUploadRefusedError";

export interface MediaUploadItem {
  id: string;
  file: File | null;
  previewUrl: string;
  serverUrl: string | null;
  status: "uploading" | "done" | "error";
  progress: number;
  error?: string;
}

/** Stored as `error` when an upload fails without a reason worth showing. */
export const GENERIC_UPLOAD_FAILURE = "Upload failed";

interface UseMediaUploadOptions {
  /**
   * Server URLs of uploads that already finished (for example from a saved
   * draft). They start as completed items.
   */
  readonly savedUrls?: readonly string[] | undefined;
  /**
   * Called from upload and remove handlers whenever the presence of items
   * with status "uploading" changes. Derived from the item list itself, so
   * removals and failed uploads clear it as soon as nothing is uploading.
   */
  readonly onUploadingChange?: ((isUploading: boolean) => void) | undefined;
  /**
   * Called with the finished server URLs whenever that list changes, in the
   * same update that changes the uploading flag. Callers that gate on the
   * flag therefore never see it clear before they have the URLs.
   */
  readonly onServerUrlsChange?: ((urls: string[]) => void) | undefined;
}

interface UseMediaUploadReturn {
  items: MediaUploadItem[];
  addFiles: (files: File[]) => Promise<void>;
  removeItem: (id: string) => void;
  getServerUrls: () => string[];
  isUploading: boolean;
  hasErrors: boolean;
}

/**
 * Items a hook starts with. Saved uploads (for example from a restored draft)
 * belong here so React state and the item mirror start from the same list.
 */
const getDoneServerUrls = (items: readonly MediaUploadItem[]): string[] =>
  items
    .filter((i) => i.status === "done" && !!i.serverUrl)
    .map((i) => i.serverUrl as string);

const createInitialItems = (savedUrls: readonly string[]): MediaUploadItem[] =>
  savedUrls.map((url, index) => ({
    id: `saved-${index}`,
    file: null,
    previewUrl: url,
    serverUrl: url,
    status: "done",
    progress: 100,
  }));

/**
 * Hook for managing multiple media file uploads
 */
export function useMediaUpload(
  maxFiles: number = 4,
  {
    savedUrls = [],
    onUploadingChange,
    onServerUrlsChange,
  }: UseMediaUploadOptions = {}
): UseMediaUploadReturn {
  const [items, setItems] = useState<MediaUploadItem[]>(() =>
    createInitialItems(savedUrls)
  );
  // Mirrors `items` so handlers can derive the uploading flag from the list
  // they just produced, without an effect. Seeded from the initial state so
  // restored uploads are kept by the first add or remove.
  const itemsRef = useRef<MediaUploadItem[]>(items);
  const isUploadingRef = useRef(false);
  const serverUrlsKeyRef = useRef(getDoneServerUrls(items).join("\n"));
  // The callback that last heard "uploading", so unmounting can release it.
  const reportedUploadingToRef = useRef<
    ((isUploading: boolean) => void) | null
  >(null);
  const disposedRef = useRef(false);
  const previewUrlsRef = useRef<Set<string>>(new Set());

  const updateItems = useCallback(
    (update: (prev: MediaUploadItem[]) => MediaUploadItem[]) => {
      if (disposedRef.current) return;
      const next = update(itemsRef.current);
      itemsRef.current = next;
      setItems(next);
      // Publish finished URLs before releasing the uploading flag; both land
      // in the same React batch.
      const nextServerUrls = getDoneServerUrls(next);
      const nextServerUrlsKey = nextServerUrls.join("\n");
      if (nextServerUrlsKey !== serverUrlsKeyRef.current) {
        serverUrlsKeyRef.current = nextServerUrlsKey;
        onServerUrlsChange?.(nextServerUrls);
      }
      const nextIsUploading = next.some((i) => i.status === "uploading");
      if (nextIsUploading !== isUploadingRef.current) {
        isUploadingRef.current = nextIsUploading;
        reportedUploadingToRef.current = onUploadingChange ?? null;
        onUploadingChange?.(nextIsUploading);
      }
    },
    [onServerUrlsChange, onUploadingChange]
  );

  // Cleanup all preview URLs on unmount
  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      // Uploads still running can no longer reach the caller, so never leave
      // it blocked on them.
      if (isUploadingRef.current) {
        isUploadingRef.current = false;
        reportedUploadingToRef.current?.(false);
      }
      previewUrls.forEach((url) => {
        URL.revokeObjectURL(url);
      });
      previewUrls.clear();
    };
  }, []);

  const addFiles = useCallback(
    async (files: File[]): Promise<void> => {
      // Limit total files
      const availableSlots = maxFiles - itemsRef.current.length;
      const filesToAdd = files.slice(0, availableSlots);

      if (filesToAdd.length === 0) return;

      // Create initial items with uploading status
      const newItems = filesToAdd.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        previewUrlsRef.current.add(previewUrl);
        return {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
          file,
          previewUrl,
          serverUrl: null,
          status: "uploading" as const,
          progress: 0,
        };
      });

      updateItems((prev) => [...prev, ...newItems]);

      // Upload each file
      for (const item of newItems) {
        try {
          // Supporting, preview and promo media belong to a decision entry,
          // which keeps the artist's original files.
          const result = await multiPartUpload({
            file: item.file,
            path: "drop",
            purpose: ApiMediaUploadPurpose.DecisionEntry,
            onProgress: (progress) => {
              updateItems((prev) =>
                prev.map((i) => (i.id === item.id ? { ...i, progress } : i))
              );
            },
          });

          updateItems((prev) =>
            prev.map((i) =>
              i.id === item.id
                ? {
                    ...i,
                    serverUrl: result.url,
                    status: "done" as const,
                    progress: 100,
                  }
                : i
            )
          );
        } catch (error) {
          const errorMsg = getUploadFailureMessage(
            error,
            GENERIC_UPLOAD_FAILURE
          );
          if (item.previewUrl) {
            URL.revokeObjectURL(item.previewUrl);
            previewUrlsRef.current.delete(item.previewUrl);
          }
          updateItems((prev) =>
            prev.map((i) =>
              i.id === item.id
                ? {
                    ...i,
                    previewUrl: "",
                    status: "error" as const,
                    error: errorMsg,
                  }
                : i
            )
          );
        }
      }
    },
    [maxFiles, updateItems]
  );

  const removeItem = useCallback(
    (id: string) => {
      const item = itemsRef.current.find((i) => i.id === id);
      if (item?.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
        previewUrlsRef.current.delete(item.previewUrl);
      }
      updateItems((prev) => prev.filter((i) => i.id !== id));
    },
    [updateItems]
  );

  const getServerUrls = useCallback(() => {
    return items
      .filter((i) => i.status === "done" && !!i.serverUrl)
      .map((i) => i.serverUrl as string);
  }, [items]);

  const isUploading = items.some((i) => i.status === "uploading");
  const hasErrors = items.some((i) => i.status === "error");

  return {
    items,
    addFiles,
    removeItem,
    getServerUrls,
    isUploading,
    hasErrors,
  };
}
