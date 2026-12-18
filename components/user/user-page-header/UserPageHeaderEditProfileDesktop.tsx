"use client";

import Button from "@/components/utils/button/Button";
import { useRef, useState } from "react";
import type ProfileEditorDialog from "./ProfileEditorDialog";
import type { ProfileEditorProps } from "./useProfileEditor";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { PencilIcon } from "@heroicons/react/24/outline";
import { getUserProfileHeaderMessage as message } from "./user-page-header.messages";
import {
  USER_PAGE_HEADER_INTERACTIVE_SURFACE_CLASS,
  USER_PAGE_HEADER_SURFACE_CLASS,
  USER_PAGE_HEADER_TOUCH_TARGET_CLASS,
} from "./user-page-header-surface";

export default function UserPageHeaderEditProfileDesktop({
  onRestoreFocus,
  ...props
}: ProfileEditorProps & { readonly onRestoreFocus?: () => void }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const locale = useBrowserLocale();
  const pending = useRef<symbol | null>(null);
  const [state, setState] = useState<
    | "idle"
    | "loading"
    | "failed"
    | { readonly default: typeof ProfileEditorDialog }
  >("idle");
  const loading = state === "loading";
  const cancel = () => {
    if (pending.current === null) return;
    pending.current = null;
    setState("idle");
  };
  async function open() {
    if (pending.current || typeof state !== "string") return;
    const request = Symbol();
    pending.current = request;
    setState("loading");
    const dialog = await import("./ProfileEditorDialog").catch(() => null);
    // A tab away, Escape, or a different owner cancels even a late response.
    if (pending.current !== request || !triggerRef.current) return;
    pending.current = null;
    setState(dialog ?? "failed");
  }
  const Dialog = typeof state === "string" ? null : state.default;

  return (
    <>
      <Button
        ref={triggerRef}
        data-profile-edit-trigger
        variant="tertiary"
        size="sm"
        onClick={() => void open()}
        onBlur={cancel}
        onKeyDown={(event) => {
          if (event.key === "Escape") cancel();
        }}
        aria-busy={loading}
        aria-disabled={loading}
        aria-label={message("user.profileHeader.edit.open")}
        title={message("user.profileHeader.edit.open")}
        className={`aria-busy:tw-cursor-progress ${USER_PAGE_HEADER_SURFACE_CLASS} ${USER_PAGE_HEADER_INTERACTIVE_SURFACE_CLASS} ${USER_PAGE_HEADER_TOUCH_TARGET_CLASS}`}
      >
        {loading ? (
          <span
            aria-hidden="true"
            className="tw-size-4 tw-rounded-full tw-border-2 tw-border-solid tw-border-current tw-border-r-transparent motion-safe:tw-animate-spin"
          />
        ) : (
          <PencilIcon className="tw-size-4" aria-hidden="true" />
        )}
        <span>{message("user.profileHeader.edit.label")}</span>
      </Button>
      <span
        role="status"
        className={
          state === "failed"
            ? "tw-max-w-44 tw-text-xs tw-text-iron-100"
            : "tw-sr-only"
        }
      >
        {loading && t(locale, "identityPage.editor.loading")}
        {state === "failed" && t(locale, "identityPage.editor.retry")}
      </span>
      {Dialog && (
        <Dialog
          {...props}
          onClose={() => {
            setState("idle");
            globalThis.requestAnimationFrame(
              onRestoreFocus ?? (() => triggerRef.current?.focus())
            );
          }}
        />
      )}
    </>
  );
}
