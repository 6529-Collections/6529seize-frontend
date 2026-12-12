"use client";

import { type FormEvent, useId, useState } from "react";
import { RecoveryCodeField } from "@/components/e2ee/backup/RecoveryCodeField";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-backup-setup";
import "@/i18n/namespaces/e2ee-pq";
import { parseRecoveryCode } from "@/lib/e2ee/backup/recovery-code";
import type { E2eeEngine } from "@/lib/e2ee/types";
import { getPqErrorKey } from "./e2eePqErrors";

/**
 * "Use your recovery code instead": the root key of the code this profile
 * turned on post-quantum protection with approves this device (contract
 * F5). The secret lives only for the call and is wiped after it.
 */
function RecoveryApproval({
  engine,
  onCancel,
}: {
  readonly engine: E2eeEngine;
  readonly onCancel: () => void;
}) {
  const locale = useBrowserLocale();
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) {
      return;
    }
    setPending(true);
    setErrorKey(null);
    let secret: Uint8Array | null = null;
    try {
      secret = await parseRecoveryCode(code);
      if (secret) {
        await engine.approveThisDeviceWithRecoveryCode(secret);
        setCode("");
      } else {
        setErrorKey("e2ee.backup.error.codeFormat");
      }
    } catch (error) {
      setErrorKey(getPqErrorKey(error));
    } finally {
      secret?.fill(0);
      setPending(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="tw-flex tw-w-full tw-flex-col tw-gap-2 tw-text-left"
    >
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "e2ee.pq.waiting.recoveryHint")}
      </p>
      <RecoveryCodeField
        label={t(locale, "e2ee.backup.restore.label")}
        value={code}
        error={errorKey ? t(locale, errorKey) : null}
        disabled={pending}
        onChange={(value) => {
          setCode(value);
          setErrorKey(null);
        }}
      />
      <output
        aria-live="polite"
        className="tw-block tw-text-xs tw-text-iron-400"
      >
        {pending ? t(locale, "e2ee.pq.waiting.approving") : null}
      </output>
      <div className="tw-flex tw-flex-wrap tw-justify-end tw-gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={onCancel}
        >
          {t(locale, "e2ee.action.cancel")}
        </Button>
        <Button
          type="submit"
          variant="action"
          size="sm"
          loading={pending}
          disabled={code.trim() === ""}
        >
          {t(locale, "e2ee.pq.waiting.approve")}
        </Button>
      </div>
    </form>
  );
}

/**
 * The code waits for the user: this browser can't make the approval key in
 * the background (no signing worker, v1.3 section 11.8), so the page does
 * it on request and pauses while it runs.
 */
function PrepareCode({ engine }: { readonly engine: E2eeEngine }) {
  const locale = useBrowserLocale();
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const prepare = async () => {
    if (pending) {
      return;
    }
    setPending(true);
    setErrorKey(null);
    try {
      await engine.finishPqSigning();
    } catch (error) {
      setErrorKey(getPqErrorKey(error));
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="tw-flex tw-flex-col tw-items-center tw-gap-2">
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "e2ee.pq.waiting.prepareWaits")}
      </p>
      {errorKey ? (
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-rose-300">
          {t(locale, errorKey)}
        </p>
      ) : null}
      <Button
        variant="action"
        size="sm"
        loading={pending}
        onClick={() => void prepare()}
      >
        {t(locale, "e2ee.pq.waiting.prepare")}
      </Button>
    </div>
  );
}

/** The code itself, the button that prepares it, or that it is on its way. */
function ApprovalCode({
  engine,
  approvalCode,
  codeWaits,
  labelId,
}: {
  readonly engine: E2eeEngine;
  readonly approvalCode: string | null;
  readonly codeWaits: boolean;
  readonly labelId: string;
}) {
  const locale = useBrowserLocale();
  if (approvalCode) {
    return (
      <output
        aria-labelledby={labelId}
        className="tw-block tw-select-all tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-4 tw-py-3 tw-font-mono tw-text-2xl tw-font-semibold tw-tracking-widest tw-text-iron-50 sm:tw-text-3xl"
      >
        {approvalCode}
      </output>
    );
  }
  if (codeWaits) {
    return <PrepareCode engine={engine} />;
  }
  return (
    <output className="tw-block tw-text-sm tw-text-iron-400">
      {t(locale, "e2ee.pq.waiting.preparing")}
    </output>
  );
}

/**
 * This device's approval code, large and grouped (XXXX-XXXX-XXXX), with
 * where to type it, and the recovery code as the other way in. While the
 * code waits for the user (`codeWaits`), a button prepares it.
 */
export function E2eePqThisDeviceApproval({
  engine,
  approvalCode,
  keyConflict,
  codeWaits = false,
}: {
  readonly engine: E2eeEngine;
  readonly approvalCode: string | null;
  readonly keyConflict: boolean;
  readonly codeWaits?: boolean;
}) {
  const locale = useBrowserLocale();
  const labelId = useId();
  const [recovering, setRecovering] = useState(false);
  return (
    <div className="tw-flex tw-w-full tw-flex-col tw-items-center tw-gap-3">
      {keyConflict ? null : (
        <>
          <p className="tw-m-0 tw-text-sm tw-text-iron-200">
            {t(locale, "e2ee.pq.waiting.instruction")}
          </p>
          <p id={labelId} className="tw-sr-only">
            {t(locale, "e2ee.pq.waiting.codeLabel")}
          </p>
          <ApprovalCode
            engine={engine}
            approvalCode={approvalCode}
            codeWaits={codeWaits}
            labelId={labelId}
          />
        </>
      )}
      {recovering ? (
        <RecoveryApproval
          engine={engine}
          onCancel={() => setRecovering(false)}
        />
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setRecovering(true)}>
          {t(locale, "e2ee.pq.waiting.useRecovery")}
        </Button>
      )}
    </div>
  );
}
