"use client";

import { type FormEvent, useState } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-backup-setup";
import type { E2eeBackupManager, RestoreResult } from "@/lib/e2ee/backup";
import { E2eeDialog } from "../ui/E2eeDialog";
import { getBackupErrorKey } from "./e2eeBackupErrors";
import { RecoveryCodeField } from "./RecoveryCodeField";

interface E2eeRestoreDialogProps {
  readonly manager: E2eeBackupManager;
  readonly onClose: () => void;
  readonly onRestored: (result: RestoreResult) => void;
}

/** Restore past history on this device with the recovery code. */
export function E2eeRestoreDialog({
  manager,
  onClose,
  onRestored,
}: E2eeRestoreDialogProps) {
  const locale = useBrowserLocale();
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);

  const close = () => {
    if (!pending) {
      onClose();
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setErrorKey(null);
    try {
      const result = await manager.restore(code);
      setPending(false);
      onRestored(result);
    } catch (error) {
      setPending(false);
      setErrorKey(getBackupErrorKey(error));
    }
  };

  return (
    <E2eeDialog
      open
      onClose={close}
      size="md"
      title={t(locale, "e2ee.backup.restore.title")}
      description={t(locale, "e2ee.backup.restore.description")}
      closeLabel={t(locale, "e2ee.action.close")}
    >
      <form
        onSubmit={(event) => void submit(event)}
        className="tw-flex tw-flex-col tw-gap-3"
      >
        <RecoveryCodeField
          label={t(locale, "e2ee.backup.restore.label")}
          value={code}
          error={errorKey ? t(locale, errorKey) : null}
          onChange={(value) => {
            setCode(value);
            setErrorKey(null);
          }}
        />
        <div className="tw-mt-2 tw-flex tw-flex-col-reverse tw-gap-3 sm:tw-flex-row sm:tw-justify-end">
          <Button
            variant="secondary"
            size="md"
            onClick={close}
            disabled={pending}
          >
            {t(locale, "e2ee.action.cancel")}
          </Button>
          <Button
            type="submit"
            variant="action"
            size="md"
            loading={pending}
            disabled={code.trim() === ""}
          >
            {t(locale, "e2ee.backup.restore.submit")}
          </Button>
        </div>
      </form>
    </E2eeDialog>
  );
}
