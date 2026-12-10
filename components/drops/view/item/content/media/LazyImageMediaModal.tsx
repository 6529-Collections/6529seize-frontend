"use client";

import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useKeyPressEvent from "react-use/lib/useKeyPressEvent";
import type { ImageMediaModal as ViewerComponent } from "./ImageMediaModal";

type Viewer = typeof ViewerComponent;
let loadedViewer: Viewer | undefined;

function ViewerLoadNotice({
  failed,
  onClose,
  onCancelPending,
}: {
  readonly failed: boolean;
  readonly onClose: () => void;
  readonly onCancelPending: () => void;
}) {
  const noticeRef = useRef<HTMLDivElement>(null);
  useAndroidBackLayer(true, noticeRef, onClose);
  useKeyPressEvent("Escape", onClose);

  useEffect(() => {
    if (failed) return;

    const cancelOnOutsideInteraction = (event: Event) => {
      const notice = noticeRef.current;
      if (
        notice &&
        event.target instanceof Node &&
        !notice.contains(event.target)
      ) {
        onCancelPending();
      }
    };
    const events = ["pointerdown", "click", "focusin"] as const;
    for (const event of events) {
      document.addEventListener(event, cancelOnOutsideInteraction, true);
    }

    return () => {
      for (const event of events) {
        document.removeEventListener(event, cancelOnOutsideInteraction, true);
      }
    };
  }, [failed, onCancelPending]);

  return createPortal(
    <div
      ref={noticeRef}
      className="tailwind-scope tw-pointer-events-none tw-fixed tw-inset-x-4 tw-bottom-6 tw-z-[1100] tw-flex tw-justify-center"
    >
      <div className="tw-pointer-events-auto tw-flex tw-items-center tw-gap-3 tw-rounded-lg tw-bg-iron-900 tw-px-4 tw-py-2 tw-text-sm tw-text-iron-100 tw-shadow-lg">
        <p role={failed ? "alert" : "status"} className="tw-m-0">
          {t(
            DEFAULT_LOCALE,
            failed ? "drop.media.previewUnavailable" : "drop.media.loading"
          )}
        </p>
        <button
          type="button"
          className="tw-rounded tw-px-2 tw-py-1 tw-text-iron-100 hover:tw-bg-iron-700 focus-visible:tw-outline focus-visible:tw-outline-2"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
        >
          {t(DEFAULT_LOCALE, "media.close")}
        </button>
      </div>
    </div>,
    document.body
  );
}

export function LazyImageMediaModal({
  onCancelPending,
  ...props
}: ComponentProps<Viewer> & {
  readonly onCancelPending?: () => void;
}) {
  const [viewer, setViewer] = useState<Viewer | "loading" | "failed">(
    () => loadedViewer ?? "loading"
  );

  useEffect(() => {
    if (viewer !== "loading") return;

    let active = true;
    void import("./ImageMediaModal").then(
      ({ ImageMediaModal }) => {
        loadedViewer = ImageMediaModal;
        if (active) setViewer(() => ImageMediaModal);
      },
      () => {
        if (active) setViewer("failed");
      }
    );

    return () => {
      active = false;
    };
  }, [viewer]);

  if (typeof viewer === "string") {
    return (
      <ViewerLoadNotice
        failed={viewer === "failed"}
        onClose={props.onClose}
        onCancelPending={onCancelPending ?? props.onClose}
      />
    );
  }

  const LoadedViewer = viewer;
  return <LoadedViewer {...props} />;
}
