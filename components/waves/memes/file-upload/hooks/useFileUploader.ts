"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import type React from "react";
import { useCallback, useReducer } from "react";
import type { TypeOptions } from "react-toastify";
import {
  fileUploaderReducer,
  initialFileUploaderState,
} from "../reducers/fileUploadReducer";
import { validateFile, testVideoCompatibility } from "../utils/fileValidation";
import { PROCESSING_TIMEOUT_MS } from "../utils/constants";
import type { FileUploaderAction, FileUploaderState } from "../reducers/types";

/**
 * Interface for the return value of the useFileUploader hook
 */
interface FileUploaderHook {
  /** Current state of the file uploader */
  state: FileUploaderState;
  /** Process a file for upload */
  processFile: (file: File) => Promise<void>;
  /** Retry processing the current file */
  handleRetry: () => void;
  /** Reset the file uploader state */
  resetState: () => void;
  /** Handle file removal */
  handleRemoveFile: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Direct access to the dispatch function for custom actions */
  dispatch: React.Dispatch<FileUploaderAction>;
}

/**
 * Props for the useFileUploader hook
 */
interface UseFileUploaderProps {
  /** Callback to be called when a file is selected */
  onFileSelect: (file: File) => void;
  /** Callback to be called when a file is uploaded */
  setUploaded: (uploaded: boolean) => void;
  /** Callback to show toast notifications */
  showToast?:
    | ((toast: {
        type: TypeOptions;
        message: string | React.ReactNode;
      }) => void)
    | undefined
    | undefined;
}

const testAndStoreVideoCompatibility = async (
  file: File,
  dispatch: React.Dispatch<FileUploaderAction>,
  locale: MessageLocale
): Promise<void> => {
  try {
    const compatibilityResult = await testVideoCompatibility(file, locale);
    dispatch({
      type: "SET_COMPATIBILITY_RESULT",
      payload: compatibilityResult,
    });
  } catch (error) {
    dispatch({
      type: "SET_COMPATIBILITY_RESULT",
      payload: {
        canPlay: false,
        tested: true,
        errorMessage: t(
          locale,
          "waves.artSubmission.compatibility.checkFailed"
        ),
        technicalReason: error instanceof Error ? error.message : String(error),
      },
    });
  }
};

/**
 * Hook for managing file upload state and logic
 *
 * Handles file processing, validation, compatibility checking,
 * error handling, and state management.
 *
 * @param props Hook props
 * @returns Object with state and handlers
 */
const useFileUploader = ({
  onFileSelect,
  setUploaded,
  showToast,
}: UseFileUploaderProps): FileUploaderHook => {
  const locale = useBrowserLocale();
  // State management with reducer
  const [state, dispatch] = useReducer(
    fileUploaderReducer,
    initialFileUploaderState
  );

  // Process file with error handling and validation
  const processFile = useCallback(
    async (file: File): Promise<void> => {
      // Start processing and store the file for potential retries
      dispatch({ type: "START_PROCESSING", payload: file });

      // Validate file
      const result = await validateFile(file, locale);

      if (!result.valid) {
        const errorMessage =
          result.error ?? t(locale, "waves.artSubmission.upload.invalidFile");
        dispatch({ type: "VALIDATION_ERROR", payload: errorMessage });
        showToast?.({ type: "error", message: errorMessage });
        return;
      }

      try {
        // Clean up any existing object URL
        if (state.objectUrl) {
          URL.revokeObjectURL(state.objectUrl);
        }

        // Set a timeout to prevent indefinite processing
        const timeoutId = window.setTimeout(() => {
          dispatch({ type: "PROCESSING_TIMEOUT", locale });
        }, PROCESSING_TIMEOUT_MS);

        // Create a new object URL for local preview if needed
        const newObjectUrl = URL.createObjectURL(file);

        // Clear the timeout since processing completed
        window.clearTimeout(timeoutId);

        // Update state with success
        dispatch({
          type: "PROCESSING_SUCCESS",
          payload: {
            objectUrl: newObjectUrl,
            file: file,
          },
        });

        // Start compatibility check for video files
        if (file.type.startsWith("video/")) {
          // Use a small delay to avoid blocking the main thread
          setTimeout(() => {
            void testAndStoreVideoCompatibility(file, dispatch, locale);
          }, 100);
        }

        // Handle file selection (delegated to parent)
        onFileSelect(file);
      } catch (e) {
        // Handle any unexpected errors during processing
        console.error("Error processing file:", e);
        const errorMessage =
          e instanceof Error
            ? e.message
            : t(locale, "waves.artSubmission.upload.processingError");

        dispatch({ type: "PROCESSING_ERROR", payload: errorMessage });

        if (showToast) {
          showToast({
            type: "error",
            message: errorMessage,
          });
        }
      }
    },
    [locale, state.objectUrl, onFileSelect, showToast]
  );

  // Add retry handler for recovery
  const handleRetry = useCallback((): void => {
    if (state.processingFile) {
      dispatch({ type: "PROCESSING_RETRY" });
      void processFile(state.processingFile);
    }
  }, [state.processingFile, processFile]);

  // Reset state
  const resetState = useCallback(() => {
    dispatch({ type: "RESET_STATE" });
  }, []);

  // Remove file handler
  const handleRemoveFile = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>): void => {
      e.stopPropagation(); // Prevent triggering file selection
      e.preventDefault();

      // Clean up object URL
      if (state.objectUrl) {
        URL.revokeObjectURL(state.objectUrl);
      }

      // Reset artwork state
      setUploaded(false);

      // Reset all state with the reducer
      dispatch({ type: "RESET_STATE" });
    },
    [state.objectUrl, setUploaded]
  );

  return {
    state,
    processFile,
    handleRetry,
    resetState,
    handleRemoveFile,
    dispatch,
  };
};

export default useFileUploader;
