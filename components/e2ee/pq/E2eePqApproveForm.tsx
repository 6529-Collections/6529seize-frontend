"use client";

import { type FormEvent, useId, useState } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";
import { normalizeRecoveryCode } from "@/lib/e2ee/backup/recovery-code";
import type { E2eeEngine, E2eePqPendingDevice } from "@/lib/e2ee/types";
import { getPqErrorKey } from "./e2eePqErrors";

/** 12 Crockford base32 characters once typed dashes and spaces are gone. */
const APPROVAL_CODE = /^[0-9A-HJKMNP-TV-Z]{12}$/u;

const isApprovalCode = (input: string): boolean =>
  APPROVAL_CODE.test(normalizeRecoveryCode(input));

type Result =
  | { readonly kind: "error"; readonly key: MessageKey }
  | { readonly kind: "done"; readonly label: string };

/**
 * Approves a new device of this profile with the code it shows (contract
 * 2.4): the engine signs for the one pending device whose code matches, so
 * a code typed in one device's row may approve another; the result names
 * the device that was approved. Signing takes a few seconds.
 */
export function E2eePqApproveForm({
  engine,
  pending,
  label,
  onApproved,
}: {
  readonly engine: E2eeEngine;
  /**
   * The own devices a code may approve now (pending and unbound), to name
   * the one approved.
   */
  readonly pending: readonly E2eePqPendingDevice[];
  /** The field's label ("Code shown on …"). */
  readonly label: string;
  /**
   * The approved device's name, for a parent that outlives this form (an
   * approved device leaves the pending list, and its row with it).
   */
  readonly onApproved?: ((label: string) => void) | undefined;
}) {
  const locale = useBrowserLocale();
  const inputId = useId();
  const messageId = useId();
  const [code, setCode] = useState("");
  const [approving, setApproving] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (approving) {
      return;
    }
    if (!isApprovalCode(code)) {
      setResult({ kind: "error", key: "e2ee.pq.error.codeFormat" });
      return;
    }
    // Named from the list as it is now: an approved device leaves it.
    const labels = new Map(
      pending.map((device) => [device.deviceKey, device.label])
    );
    setApproving(true);
    setResult(null);
    try {
      const approved = await engine.approveOwnDevice(code);
      const approvedLabel = labels.get(approved.toLowerCase()) ?? approved;
      setCode("");
      setResult({ kind: "done", label: approvedLabel });
      onApproved?.(approvedLabel);
    } catch (error) {
      setResult({ kind: "error", key: getPqErrorKey(error) });
    } finally {
      setApproving(false);
    }
  };

  const error = result?.kind === "error" ? t(locale, result.key) : null;
  let status: string | null = null;
  if (approving) {
    status = t(locale, "e2ee.pq.approve.approving");
  } else if (result?.kind === "done" && !onApproved) {
    status = t(locale, "e2ee.pq.approve.done", { label: result.label });
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="tw-flex tw-flex-col tw-gap-2"
    >
      <label
        htmlFor={inputId}
        className="tw-text-xs tw-font-semibold tw-text-iron-200"
      >
        {label}
      </label>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <input
          id={inputId}
          value={code}
          maxLength={20}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          readOnly={approving}
          aria-invalid={error !== null}
          aria-describedby={error ? messageId : undefined}
          onChange={(event) => {
            setCode(event.target.value);
            setResult(null);
          }}
          className="tw-w-44 tw-min-w-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-1.5 tw-font-mono tw-text-sm tw-uppercase tw-tracking-wider tw-text-iron-100 focus:tw-border-primary-400 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-400 disabled:tw-opacity-60"
        />
        <Button
          type="submit"
          variant="secondary"
          size="xs"
          loading={approving}
          disabled={code.trim() === ""}
        >
          {t(locale, "e2ee.pq.approve.submit")}
        </Button>
      </div>
      {error ? (
        <p
          id={messageId}
          role="alert"
          className="tw-m-0 tw-text-xs tw-text-rose-200"
        >
          {error}
        </p>
      ) : null}
      <output aria-live="polite" className="tw-block tw-text-xs">
        {status}
      </output>
    </form>
  );
}
