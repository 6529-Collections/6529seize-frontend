"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/interface-feedback";

import { useEffect, useId, useRef, useState } from "react";
import { commonApiFetch } from "@/services/api/common-api";
import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";

type Availability = { readonly available: boolean; readonly message: string };

function needsCheck(name: string, original: string) {
  return name !== "" && name.toLowerCase() !== original.toLowerCase();
}

export default function UserSettingsUsername({
  userName,
  originalUsername,
  setUserName,
  setIsAvailable,
  setIsLoading,
  label,
  compact = false,
}: {
  readonly compact?: boolean;
  readonly label?: string;
  readonly userName: string;
  readonly originalUsername: string;
  readonly setUserName: (userName: string) => void;
  readonly setIsAvailable: (isAvailable: boolean) => void;
  readonly setIsLoading: (isLoading: boolean) => void;
}) {
  const locale = useBrowserLocale();
  const inputId = useId();
  const availabilityId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<{
    readonly name: string;
    readonly response: Availability | null;
  } | null>(null);
  const changed = needsCheck(userName, originalUsername);
  const response =
    changed && result?.name === userName ? result.response : undefined;
  const loading = changed && response === undefined;
  const failed = response === null;
  const unavailable = response?.available === false;
  const usernameAvailability = failed
    ? t(locale, "interface.feedback.requestFailed")
    : response?.message;

  const resetCheck = (name: string) => {
    setResult(null);
    setIsAvailable(false);
    setIsLoading(needsCheck(name, originalUsername));
  };

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    const { signal } = controller;
    const check = async () => {
      let availability: Availability | null;
      try {
        availability = await commonApiFetch<Availability>({
          endpoint: `profiles/${encodeURIComponent(userName)}/availability`,
          signal,
        });
      } catch {
        availability = null;
      }
      if (signal.aborted) return;
      setResult({ name: userName, response: availability });
      setIsAvailable(availability?.available === true);
      setIsLoading(false);
    };
    const timer = globalThis.setTimeout(() => void check(), 300);
    return () => {
      globalThis.clearTimeout(timer);
      controller.abort();
    };
  }, [loading, userName, setIsAvailable, setIsLoading]);

  return (
    <div>
      <label
        htmlFor={inputId}
        className={`tw-block tw-text-sm tw-font-medium tw-leading-5 ${compact ? "tw-text-iron-100" : "tw-text-iron-200"}`}
      >
        {label ?? t(locale, "user.profileHeader.edit.username")}
      </label>
      <div className="tw-relative tw-mt-2">
        <input
          id={inputId}
          ref={inputRef}
          type="text"
          name="name"
          dir="auto"
          required
          autoComplete="off"
          aria-describedby={availabilityId}
          aria-invalid={unavailable}
          aria-busy={loading}
          value={userName}
          onChange={(event) => {
            resetCheck(event.target.value);
            setUserName(event.target.value);
          }}
          placeholder={t(locale, "user.profileHeader.edit.namePlaceholder")}
          className={`tw-block tw-w-full tw-rounded-lg tw-border-0 tw-pr-11 tw-font-normal tw-text-iron-50 tw-caret-primary-400 tw-ring-1 tw-ring-inset placeholder:tw-text-iron-500 hover:tw-ring-iron-400 focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-inset focus:tw-ring-primary-300 hover:focus:tw-ring-primary-300 motion-reduce:tw-transition-none ${compact ? "tw-min-h-11 tw-bg-white/[0.025] tw-px-3 tw-py-2.5 tw-text-base tw-ring-iron-500 tw-transition-colors tw-duration-150 sm:tw-text-sm [@media(any-pointer:coarse)]:tw-text-base" : "tw-bg-iron-900 tw-px-4 tw-py-3 tw-text-base tw-shadow-inner tw-ring-iron-500 tw-transition tw-duration-200 tw-ease-out"}`}
        />
        {loading && (
          <div className="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-items-center tw-pr-3.5">
            <CircleLoader />
          </div>
        )}
      </div>
      <p
        id={availabilityId}
        role="status"
        dir="auto"
        className={`tw-m-0 tw-block tw-text-xs tw-font-medium tw-leading-4 ${
          usernameAvailability ? "tw-mt-2" : ""
        } ${unavailable || failed ? "tw-text-error" : "tw-text-emerald-400"}`}
      >
        {usernameAvailability}
      </p>
      {failed && (
        <button
          type="button"
          className="tw-min-h-11 tw-rounded tw-border-0 tw-bg-transparent tw-px-1 tw-text-sm tw-text-primary-300 tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
          onClick={() => {
            inputRef.current?.focus();
            resetCheck(userName);
          }}
        >
          {t(locale, "common.retry")}
        </button>
      )}
    </div>
  );
}
