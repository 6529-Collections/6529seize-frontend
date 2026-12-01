"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import { getUploadFailureMessage } from "@/services/uploads/MediaUploadRefusedError";

export interface MediaUploadItem {
  id: string;
  file: File;
  previewUrl: string;
  serverUrl: string | null;
  status: "uploading" | "done" | "error";
  progress: number;
  error?: string;
}

interface UseMediaUploadOptions {
  /**
   * Called from upload and remove handlers whenever the presence of items
   * with status "uploading" changes. Derived from the item list itself, so
   * removals and failed uploads clear it as soon as nothing is uploading.
   */
  readonly onUploadingChange?: ((isUploading: boolean) => void) | undefined;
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
 * Hook for managing multiple media file uploads
 */
export function useMediaUpload(
  maxFiles: number = 4,
  { onUploadingChange }: UseMediaUploadOptions = {}
): UseMediaUploadReturn {
  const [items, setItems] = useState<MediaUploadItem[]>([]);
  // Mirrors `items` so handlers can derive the uploading flag from the list
  // they just produced, without an effect.
  const itemsRef = useRef<MediaUploadItem[]>([]);
  const isUploadingRef = useRef(false);
  const disposedRef = useRef(false);
  const previewUrlsRef = useRef<Set<string>>(new Set());

  const updateItems = useCallback(
    (update: (prev: MediaUploadItem[]) => MediaUploadItem[]) => {
      if (disposedRef.current) return;
      const next = update(itemsRef.current);
      itemsRef.current = next;
      setItems(next);
      const nextIsUploading = next.some((i) => i.status === "uploading");
      if (nextIsUploading !== isUploadingRef.current) {
        isUploadingRef.current = nextIsUploading;
        onUploadingChange?.(nextIsUploading);
      }
    },
    [onUploadingChange]
  );

  // Cleanup all preview URLs on unmount
  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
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
      const newItems: MediaUploadItem[] = filesToAdd.map((file) => {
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
          const errorMsg = getUploadFailureMessage(error, "Upload failed");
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
