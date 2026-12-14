"use client";

import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { BackupSetupDialog } from "@/components/e2ee/backup/BackupSetupDialog";
import { getBackupErrorKey } from "@/components/e2ee/backup/e2eeBackupErrors";
import { RecoveryCodeField } from "@/components/e2ee/backup/RecoveryCodeField";
import Button from "@/components/utils/button/Button";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import { isDesktopApp } from "@/helpers/desktop-shell";
import {
  isBrowserWalletProfile,
  subscribeBrowserWalletProfiles,
} from "@/services/desktop/desktopBrowserWallet";
import { useE2eeBackup } from "@/hooks/e2ee/useE2eeBackup";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-backup-setup";
import "@/i18n/namespaces/e2ee-pq";
import type { PreparedBackup } from "@/lib/e2ee/backup";
import { PQ_MAX_ENROLMENT_DEVICES } from "@/lib/e2ee/pq/records";
import type { E2eeEngine } from "@/lib/e2ee/types";
import { getE2eeErrorCode } from "../e2eeErrors";
import { formatE2eeWallet } from "../e2eeFormat";
import { E2eeDialog } from "../ui/E2eeDialog";
import { useE2eeNow } from "../useE2eeNow";
import { getPqEnrolError } from "./e2eePqErrors";
import { E2eePqDeviceChoices } from "./E2eePqDeviceChoices";
import { canPropose } from "./pqFirstReview";
import { useE2eePqState } from "./useE2eePq";
import { observePqState } from "./observePqState";
import { usePqDeviceChoices } from "./usePqDeviceChoices";

type Step = "why" | "code" | "backup" | "devices" | "sign";

const STEP_NUMBER: Partial<Record<Step, number>> = {
  why: 1,
  code: 2,
  devices: 3,
  sign: 4,
};
const STEP_COUNT = 4;

const TITLES: Record<Exclude<Step, "backup">, MessageKey> = {
  why: "e2ee.pq.enrol.title",
  code: "e2ee.pq.enrol.code.title",
  devices: "e2ee.pq.enrol.devices.title",
  sign: "e2ee.pq.enrol.sign.title",
};

const TEXT_CLASS = "tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300";
const NOTE_CLASS =
  "tw-m-0 tw-rounded-lg tw-bg-amber-500/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-amber-100";
/** After this long without the wallet's answer, the sign step offers Cancel. */
const WALLET_PATIENCE_MS = 60_000;

/** Overwrites and forgets the held recovery secret. */
type UnlockedBackup = { secret: Uint8Array; backupId: string };

function wipeSecret(holder: { current: UnlockedBackup | null }): void {
  holder.current?.secret.fill(0);
  holder.current = null;
}

function ErrorLine({ text }: { readonly text: string | null }) {
  return text ? (
    <p role="alert" className="tw-m-0 tw-text-sm tw-text-rose-300">
      {text}
    </p>
  ) : null;
}

interface StepContent {
  readonly body: ReactNode;
  readonly footer: ReactNode;
}

/**
 * The primary wallet signs a proposal and a request for this device.
 * A request never activates protection. Another signer must confirm later.
 * The recovery secret stays in memory only while the
 * dialog needs it, is never shown, and is wiped when the dialog is done.
 * A wallet that has not answered after a minute can be given up on: the
 * engine then discards its late signature.
 */
export function E2eePqEnrolDialog({
  engine,
  onClose,
}: {
  readonly engine: E2eeEngine;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const formId = useId();
  const tooManyId = useId();
  const now = useE2eeNow();
  const { devices, profileId } = useE2ee();
  const { manager, snapshot } = useE2eeBackup();
  // Turning protection on signs with this device's own wallet: with another
  // one connected, say which one before the recovery code is typed.
  const pq = useE2eePqState(engine);
  const forwarding = useSyncExternalStore(
    subscribeBrowserWalletProfiles,
    () => isDesktopApp() && isBrowserWalletProfile(pq?.firstWallet),
    () => false
  );
  const walletToConnect = pq?.thisDevice.walletToConnect ?? null;
  const thisWallet =
    walletToConnect ??
    devices.find((device) => device.isThisDevice)?.wallet ??
    null;
  const secretRef = useRef<UnlockedBackup | null>(null);
  const closed = useRef(false);
  // Read again after asynchronous work, including a close during unlock.
  const isClosed = () => closed.current;
  const [step, setStep] = useState<Step>("why");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [prepared, setPrepared] = useState<PreparedBackup | null>(null);
  const selection = usePqDeviceChoices(devices, now);
  const [walletSlow, setWalletSlow] = useState(false);
  const flowRef = useRef<AbortController | null>(null);
  const stale = !pq || !canPropose(pq, profileId);

  // The engine publishes a pending request before the wallet call resolves.
  // Close on that notice or on a failed capability refresh.
  const onEngineChange = useEffectEvent(
    (current: ReturnType<E2eeEngine["getPqState"]>) => {
      if (closed.current || canPropose(current, profileId)) return;
      closed.current = true;
      flowRef.current?.abort();
      wipeSecret(secretRef);
      prepared?.secret.fill(0);
      onClose();
    }
  );

  useEffect(() => {
    const holder = secretRef;
    const flow = flowRef;
    closed.current = false;
    const unsubscribe = observePqState(engine, (state) =>
      onEngineChange(state)
    );
    return () => {
      unsubscribe();
      closed.current = true;
      wipeSecret(holder);
      flow.current?.abort();
    };
  }, [engine]);

  useEffect(() => {
    return () => {
      prepared?.secret.fill(0);
    };
  }, [prepared]);

  // A wallet that hasn't answered in a minute: offer Cancel.
  useEffect(() => {
    if (step !== "sign") {
      return;
    }
    const timer = setTimeout(() => setWalletSlow(true), WALLET_PATIENCE_MS);
    return () => {
      clearTimeout(timer);
      setWalletSlow(false);
    };
  }, [step]);

  const phase = snapshot?.phase ?? null;
  const backupOn = phase === "on" || phase === "available";
  const backupOff = phase === "off" && manager !== null;
  const { choices, kept } = selection;
  // 6529.io's device limit counts recent devices only, so there can be more.
  const tooMany = kept.size > PQ_MAX_ENROLMENT_DEVICES;

  const close = () => {
    // The wallet prompt is open: the flow decides what happens next.
    if (step === "sign") {
      return;
    }
    closed.current = true;
    prepared?.secret.fill(0);
    wipeSecret(secretRef);
    onClose();
  };

  const begin = async () => {
    setErrorKey(null);
    if (backupOn) {
      setStep("code");
      return;
    }
    if (!backupOff) {
      return;
    }
    setBusy(true);
    try {
      const backup = await manager.prepareBackup();
      if (isClosed()) {
        backup.secret.fill(0);
        return;
      }
      setPrepared(backup);
      setStep("backup");
    } catch (error) {
      setErrorKey(getBackupErrorKey(error));
    } finally {
      setBusy(false);
    }
  };

  const unlock = async (recoveryCode: string) => {
    if (!manager || busy || closed.current) {
      return;
    }
    setBusy(true);
    setErrorKey(null);
    try {
      const unlocked = await manager.unlockRecoverySecret(recoveryCode);
      if (isClosed()) {
        unlocked.secret.fill(0);
        return;
      }
      wipeSecret(secretRef);
      secretRef.current = unlocked;
      selection.review();
      setCode("");
      setStep("devices");
    } catch (error) {
      setErrorKey(getBackupErrorKey(error));
    } finally {
      setBusy(false);
    }
  };

  // Reopen the active envelope even after setup. A different device can
  // replace the backup between creation, confirmation and wallet signing.
  const takePrepared = () => {
    if (!prepared || closed.current) {
      return;
    }
    prepared.secret.fill(0);
    setPrepared(null);
    setStep("code");
    void unlock(prepared.code);
  };

  const submitCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void unlock(code);
  };

  /** Gives up on the wallet: a late signature is discarded by the engine. */
  const cancelWallet = () => {
    flowRef.current?.abort();
    flowRef.current = null;
    setErrorKey("e2ee.pq.error.walletCancelled");
    setStep("devices");
  };

  const handleEnrolFailure = (error: unknown) => {
    const errorCode = getE2eeErrorCode(error);
    // The service can close first enrolment while the wallet is open.
    if (errorCode === "E2EE_PQ_UNAVAILABLE") {
      closed.current = true;
      wipeSecret(secretRef);
      onClose();
      return;
    }
    const failure = getPqEnrolError(error);
    if (failure.step === "code" || errorCode === "E2EE_PQ_ALREADY_ENROLLED") {
      wipeSecret(secretRef);
    }
    setErrorKey(failure.key);
    setStep(failure.step);
  };

  const enrol = async () => {
    // A second click before the step changes starts nothing.
    if (flowRef.current !== null) {
      return;
    }
    const secret = secretRef.current;
    if (!secret) {
      setStep(backupOn ? "code" : "why");
      return;
    }
    const flow = new AbortController();
    flowRef.current = flow;
    setErrorKey(null);
    setStep("sign");
    // The engine gets its own copy: closing the dialog wipes this one.
    const recoverySecret = new Uint8Array(secret.secret);
    try {
      await engine.enrolPq({
        recoverySecret,
        expectedBackupId: secret.backupId,
        keepDeviceKeys: [...kept],
        confirmedDeviceKeys: selection.confirmedDeviceKeys,
        signal: flow.signal,
      });
      if (!flow.signal.aborted && !isClosed()) {
        wipeSecret(secretRef);
        closed.current = true;
        onClose();
      }
    } catch (error) {
      // Given up on: the cancel already said what happened.
      if (flow.signal.aborted) {
        return;
      }
      handleEnrolFailure(error);
    } finally {
      recoverySecret.fill(0);
      if (flowRef.current === flow) {
        flowRef.current = null;
      }
    }
  };

  if (stale) {
    return null;
  }

  if (step === "backup" && manager && prepared) {
    return (
      <BackupSetupDialog
        manager={manager}
        prepared={prepared}
        replacing={false}
        onClose={close}
        onConfirmed={takePrepared}
      />
    );
  }

  const error = errorKey
    ? t(locale, errorKey, {
        wallet: thisWallet ? formatE2eeWallet(thisWallet) : "",
      })
    : null;
  const contents: Record<Exclude<Step, "backup">, () => StepContent> = {
    why: () => ({
      body: (
        <div className="tw-flex tw-flex-col tw-gap-2">
          <p className={TEXT_CLASS}>{t(locale, "e2ee.pq.enrol.why.protect")}</p>
          <p className={TEXT_CLASS}>{t(locale, "e2ee.pq.enrol.why.approve")}</p>
          {backupOff ? (
            <p className={TEXT_CLASS}>
              {t(locale, "e2ee.pq.enrol.why.backupOff")}
            </p>
          ) : null}
          {!backupOn && !backupOff && phase !== "loading" ? (
            <ErrorLine text={t(locale, "e2ee.pq.enrol.why.backupUnknown")} />
          ) : null}
          {walletToConnect ? (
            <ErrorLine
              text={t(locale, "e2ee.pq.error.otherWallet", {
                wallet: formatE2eeWallet(walletToConnect),
              })}
            />
          ) : null}
          <ErrorLine text={error} />
        </div>
      ),
      footer: (
        <>
          <Button variant="secondary" size="md" onClick={close}>
            {t(locale, "e2ee.backup.setup.notNow")}
          </Button>
          <Button
            variant="action"
            size="md"
            loading={busy}
            disabled={(!backupOn && !backupOff) || walletToConnect !== null}
            onClick={() => void begin()}
          >
            {t(locale, "e2ee.backup.setup.continue")}
          </Button>
        </>
      ),
    }),
    code: () => ({
      body: (
        <form
          id={formId}
          onSubmit={submitCode}
          className="tw-flex tw-flex-col tw-gap-3"
        >
          <p className={TEXT_CLASS}>{t(locale, "e2ee.pq.enrol.code.body")}</p>
          <RecoveryCodeField
            label={t(locale, "e2ee.backup.restore.label")}
            value={code}
            error={error}
            disabled={busy}
            onChange={(value) => {
              setCode(value);
              setErrorKey(null);
            }}
          />
        </form>
      ),
      footer: (
        <>
          <Button
            variant="secondary"
            size="md"
            disabled={busy}
            onClick={() => {
              setErrorKey(null);
              setStep("why");
            }}
          >
            {t(locale, "e2ee.backup.setup.back")}
          </Button>
          <Button
            variant="action"
            size="md"
            type="submit"
            form={formId}
            loading={busy}
            disabled={code.trim() === ""}
          >
            {t(locale, "e2ee.backup.setup.continue")}
          </Button>
        </>
      ),
    }),
    devices: () => ({
      body: (
        <div className="tw-flex tw-flex-col tw-gap-3">
          <fieldset
            disabled={selection.changed}
            aria-describedby={tooMany ? tooManyId : undefined}
            className="tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-gap-3 tw-border-0 tw-p-0"
          >
            <legend className={`${TEXT_CLASS} tw-mb-3 tw-p-0`}>
              {t(locale, "e2ee.pq.enrol.devices.body")}
            </legend>
            <E2eePqDeviceChoices
              devices={choices}
              kept={kept}
              onToggle={selection.toggle}
            />
          </fieldset>
          {forwarding ? null : (
            <p className={TEXT_CLASS}>
              {t(locale, "e2ee.pq.first.beforeWallet")}
            </p>
          )}
          <div role="status" className="tw-flex tw-flex-col tw-gap-3">
            {selection.changed ? (
              <div className="tw-flex tw-flex-col tw-items-start tw-gap-2">
                <p className={NOTE_CLASS}>
                  {t(locale, "e2ee.pq.error.devicesChanged")}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={selection.review}
                >
                  {t(locale, "e2ee.pq.enrol.devices.review")}
                </Button>
              </div>
            ) : null}
            {tooMany ? (
              <p id={tooManyId} className="tw-m-0 tw-text-sm tw-text-amber-200">
                {t(locale, "e2ee.pq.enrol.devices.tooMany")}
              </p>
            ) : null}
          </div>
          <ErrorLine text={error} />
        </div>
      ),
      footer: (
        <>
          <Button variant="secondary" size="md" onClick={close}>
            {t(locale, "e2ee.action.cancel")}
          </Button>
          <Button
            variant="action"
            size="md"
            disabled={selection.changed || tooMany || kept.size === 0}
            onClick={() => void enrol()}
          >
            {t(locale, "e2ee.pq.enrol.devices.confirm")}
          </Button>
        </>
      ),
    }),
    sign: () => ({
      body: (
        <div className="tw-flex tw-flex-col tw-gap-2">
          <output className="tw-block tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, "e2ee.pq.enrol.sign.body")}
          </output>
          {walletSlow ? (
            <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-amber-200">
              {t(locale, "e2ee.pq.enrol.sign.slow")}
            </p>
          ) : null}
        </div>
      ),
      footer: walletSlow ? (
        <Button variant="secondary" size="md" onClick={cancelWallet}>
          {t(locale, "e2ee.action.cancel")}
        </Button>
      ) : null,
    }),
  };
  const shown: Exclude<Step, "backup"> = step === "backup" ? "why" : step;
  const content = contents[shown]();
  const stepNumber = STEP_NUMBER[shown];

  return (
    <E2eeDialog
      open
      onClose={close}
      title={t(locale, TITLES[shown])}
      closeLabel={t(locale, "e2ee.action.close")}
      size="md"
      scrollBody
      hideCloseButton={shown === "sign"}
      footer={content.footer}
    >
      <div className="tw-flex tw-flex-col tw-gap-3">
        {stepNumber === undefined ? null : (
          <p className="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-500">
            {t(locale, "e2ee.backup.setup.step", {
              step: formatInteger(locale, stepNumber),
              total: formatInteger(locale, STEP_COUNT),
            })}
          </p>
        )}
        {content.body}
        {/* The title changes in place as the steps advance. */}
        <output className="tw-sr-only">{t(locale, TITLES[shown])}</output>
      </div>
    </E2eeDialog>
  );
}
