"use client";

import { useCallback, useContext, useRef, useState } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import {
  getProfileImageSizeError,
  isProfileImageTooLarge,
  isValidImageType,
} from "./imageValidation";

export function useImageUpload(setFile: (file: File) => void) {
  const locale = useBrowserLocale();
  const { setToast } = useContext(AuthContext);
  const dragDepth = useRef(0);
  const [hasSizeError, setHasSizeError] = useState(false);
  const [shake, setShake] = useState<boolean>(false);
  const [dragging, setDragging] = useState(false);

  const onFileChange = useCallback(
    (file: File) => {
      setHasSizeError(false);
      if (!isValidImageType(file)) {
        setToast({
          type: "error",
          message: t(locale, "profileDisplay.controls.unsupportedFileType"),
        });
        return;
      }

      if (isProfileImageTooLarge(file)) {
        setHasSizeError(true);
        setShake(true);
        setTimeout(() => setShake(false), 300);
        return;
      }

      setFile(file);
    },
    [locale, setFile, setToast]
  );

  const onDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current += 1;
    setDragging(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setDragging(false);
    }
  }, []);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragDepth.current = 0;
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) {
        onFileChange(file);
      }
    },
    [onFileChange]
  );

  return {
    error: hasSizeError ? getProfileImageSizeError(locale) : null,
    locale,
    shake,
    dragging,
    onFileChange,
    dragHandlers: {
      onDrop,
      onDragEnter,
      onDragLeave,
      onDragOver,
    },
  };
}
