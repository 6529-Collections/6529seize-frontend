"use client";

import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";
import {
  BackupProgressBar,
  BackupSetupDialog,
} from "@/components/e2ee/backup/BackupSetupDialog";
import { getBackupErrorKey } from "@/components/e2ee/backup/e2eeBackupErrors";
import { RecoveryCodeField } from "@/components/e2ee/backup/RecoveryCodeField";
import Button from "@/components/utils/button/Button";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import { useE2eeBackup } from "@/hooks/e2ee/useE2eeBackup";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-backup-setup";
import "@/i18n/namespaces/e2ee-pq";
import type { PreparedBackup } from "@/lib/e2ee/backup";
import { PQ_MAX_ENROLMENT_DEVICES } from "@/lib/e2ee/pq/records";
import type {
  E2eeDeviceInfo,
  E2eeEngine,
  E2eePqProgress,
} from "@/lib/e2ee/types";
import { getE2eeErrorCode } from "../e2eeErrors";
import { formatE2eeDate, formatE2eeWallet, tCount } from "../e2eeFormat";
import { E2eeDialog } from "../ui/E2eeDialog";
import { useE2eeNow } from "../useE2eeNow";
import { getPqEnrolError } from "./e2eePqErrors";
import { formatPqPlatform } from "./e2eePqFormat";
import { useE2eePqState } from "./useE2eePq";
import { usePqDeviceChoices } from "./usePqDeviceChoices";

type Step =
  | "why"
  | "code"
  | "backup"
  | "devices"
  | "sign"
  | "progress"
  | "done";

const STEP_NUMBER: Partial<Record<Step, number>> = {
  why: 1,
  code: 2,
  devices: 3,
  sign: 4,
  progress: 4,
};
const STEP_COUNT = 4;

const TITLES: Record<Exclude<Step, "backup">, MessageKey> = {
  why: "e2ee.pq.enrol.title",
  code: "e2ee.pq.enrol.code.title",
  devices: "e2ee.pq.enrol.devices.title",
  sign: "e2ee.pq.enrol.sign.title",
  progress: "e2ee.pq.enrol.progress.title",
  done: "e2ee.pq.enrol.done.title",
};

const TEXT_CLASS = "tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300";
const NOTE_CLASS =
  "tw-m-0 tw-rounded-lg tw-bg-amber-500/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-amber-100";
/** After this long without the wallet's answer, the sign step offers Cancel. */
const WALLET_PATIENCE_MS = 60_000;

interface Outcome {
  /** Devices revoked at the end: unchecked ones and expired ones. */
  readonly revoked: number;
  /** Kept devices whose approval 6529.io refused. */
  readonly refused: number;
  /** Enrolled, but the call failed after that (re-authorizing, revoking). */
  readonly partial: boolean;
  /** Enrolled, but 6529.io refused this device's own approval. */
  readonly selfRefused: boolean;
}

const NO_OUTCOME: Outcome = {
  revoked: 0,
  refused: 0,
  partial: false,
  selfRefused: false,
};

/** Overwrites and forgets the held recovery secret. */
type UnlockedBackup = { secret: Uint8Array; backupId: string };

function wipeSecret(holder: { current: UnlockedBackup | null }): void {
  holder.current?.secret.fill(0);
  holder.current = null;
}

function DeviceChoices({
  devices,
  kept,
  onToggle,
}: {
  readonly devices: readonly E2eeDeviceInfo[];
  readonly kept: ReadonlySet<string>;
  readonly onToggle: (deviceKey: string, keep: boolean) => void;
}) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  return (
    <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-2 tw-p-0">
      {devices.map((device) => (
        <li key={device.deviceKey}>
          <label className="tw-flex tw-cursor-pointer tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900 tw-p-3 has-[:disabled]:tw-cursor-default">
            <input
              type="checkbox"
              checked={kept.has(device.deviceKey)}
              disabled={device.isThisDevice}
              onChange={(event) =>
                onToggle(device.deviceKey, event.target.checked)
              }
              className="tw-mt-1 tw-size-4 tw-shrink-0 tw-accent-primary-500"
            />
            <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5">
              <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
                <span className="tw-break-words tw-text-sm tw-font-semibold tw-text-iron-50">
                  {device.label}
                </span>
                {device.isThisDevice ? (
                  <span className="tw-rounded-full tw-bg-primary-500/15 tw-px-2 tw-py-0.5 tw-text-xs tw-font-medium tw-text-primary-300">
                    {t(locale, "e2ee.devices.thisDevice")}
                  </span>
                ) : null}
              </span>
              <span className="tw-text-xs tw-text-iron-400">
                {formatPqPlatform(locale, device.platform)}
                <span aria-hidden="true"> · </span>
                {t(locale, "e2ee.devices.created", {
                  date: formatE2eeDate(locale, device.createdAt, zone),
                })}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function ErrorLine({ text }: { readonly text: string | null }) {
  return text ? (
    <p role="alert" className="tw-m-0 tw-text-sm tw-text-rose-300">
      {text}
    </p>
  ) : null;
}

function DoneBody({
  locale,
  outcome,
}: {
  readonly locale: SupportedLocale;
  readonly outcome: Outcome;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <p className={TEXT_CLASS}>{t(locale, "e2ee.pq.enrol.done.body")}</p>
      <p className={TEXT_CLASS}>{t(locale, "e2ee.pq.enrol.done.keepCode")}</p>
      {outcome.revoked > 0 ? (
        <p className={TEXT_CLASS}>
          {tCount(
            locale,
            {
              one: "e2ee.pq.enrol.done.revoked.one",
              other: "e2ee.pq.enrol.done.revoked.other",
            },
            outcome.revoked
          )}
        </p>
      ) : null}
      {outcome.refused > 0 ? (
        <p className={NOTE_CLASS}>
          {tCount(
            locale,
            {
              one: "e2ee.pq.enrol.done.refused.one",
              other: "e2ee.pq.enrol.done.refused.other",
            },
            outcome.refused
          )}
        </p>
      ) : null}
      {outcome.selfRefused ? (
        <p className={NOTE_CLASS}>
          {t(locale, "e2ee.pq.enrol.done.selfRefused")}
        </p>
      ) : null}
      {outcome.partial ? (
        <p className={NOTE_CLASS}>{t(locale, "e2ee.pq.enrol.done.partial")}</p>
      ) : null}
    </div>
  );
}

function ProgressBody({
  locale,
  progress,
}: {
  readonly locale: SupportedLocale;
  readonly progress: E2eePqProgress | null;
}) {
  const label = progress
    ? t(locale, "e2ee.pq.reauthorizing", {
        done: formatInteger(locale, progress.done),
        total: formatInteger(locale, progress.total),
      })
    : t(locale, "e2ee.pq.enrol.progress.title");
  return (
    <div className="tw-flex tw-flex-col tw-gap-3">
      <BackupProgressBar
        locale={locale}
        percent={
          progress && progress.total > 0 ? progress.done / progress.total : null
        }
        label={label}
      />
      <p className={TEXT_CLASS}>{t(locale, "e2ee.pq.enrol.progress.body")}</p>
    </div>
  );
}

/** Catch changes between the initial render and subscribing, too. */
function observePqState(
  engine: E2eeEngine,
  listener: (state: ReturnType<E2eeEngine["getPqState"]>) => void
) {
  const check = () => listener(engine.getPqState());
  const stop = engine.subscribe(check);
  check();
  return stop;
}

function isStaleOptIn(
  pq: ReturnType<typeof useE2eePqState>,
  acceptedId: string | null,
  errorKey: MessageKey | null,
  step: Step
): boolean {
  if (acceptedId !== null && pq?.enrolmentId === acceptedId) {
    return false;
  }
  if (pq?.enrolmentEnabled !== true || pq.thisDevice.keyConflict) {
    return true;
  }
  // Allow the signing response to explain a mismatch without offering retry.
  if (errorKey === "e2ee.pq.error.badResponse") {
    return false;
  }
  return pq.enrolled && (step !== "sign" || pq.enrolmentId !== null);
}

interface StepContent {
  readonly body: ReactNode;
  readonly footer: ReactNode;
}

/**
 * Turning on post-quantum protection (D258(b), contract F2): why, the
 * recovery code (or encrypted backup set up first, which makes one), the
 * device list to confirm, one wallet signature, then the re-authorization
 * of the kept devices. The recovery secret stays in memory only while the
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
  const { devices } = useE2ee();
  const { manager, snapshot } = useE2eeBackup();
  // Turning protection on signs with this device's own wallet: with another
  // one connected, say which one before the recovery code is typed.
  const pq = useE2eePqState(engine);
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
  const [progress, setProgress] = useState<E2eePqProgress | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(NO_OUTCOME);
  const [walletSlow, setWalletSlow] = useState(false);
  const flowRef = useRef<AbortController | null>(null);
  const [acceptedId, setAcceptedId] = useState<string | null>(null);
  const stale = isStaleOptIn(pq, acceptedId, errorKey, step);

  // End a stale attempt when the engine publishes a new snapshot. During
  // signing the server may publish our own enrolment before onStored.
  const onEngineChange = useEffectEvent(
    (current: ReturnType<E2eeEngine["getPqState"]>) => {
      if (
        closed.current ||
        !isStaleOptIn(current, acceptedId, errorKey, step)
      ) {
        return;
      }
      if (
        flowRef.current &&
        current.enrolled &&
        current.enrolmentEnabled &&
        !current.thisDevice.keyConflict
      ) {
        return;
      }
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
  const { choices, kept, revoking } = selection;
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

  const handleEnrolFailure = (error: unknown, storedId: string | null) => {
    const errorCode = getE2eeErrorCode(error);
    // An in-flight read may have seen another enrolment while signing.
    if (
      errorCode === "E2EE_PQ_UNAVAILABLE" ||
      (storedId === null &&
        errorCode !== "E2EE_PQ_BAD_RESPONSE" &&
        engine.getPqState().enrolled)
    ) {
      closed.current = true;
      wipeSecret(secretRef);
      onClose();
      return;
    }
    // Another device's enrolment is never our partial success.
    if (storedId !== null && engine.getPqState().enrolmentId === storedId) {
      wipeSecret(secretRef);
      const selfRefused = errorCode === "E2EE_PQ_SELF_REFUSED";
      setOutcome({ ...NO_OUTCOME, partial: !selfRefused, selfRefused });
      setStep("done");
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
    setProgress(null);
    setStep("sign");
    // The engine gets its own copy: closing the dialog wipes this one.
    const recoverySecret = new Uint8Array(secret.secret);
    let storedId: string | null = null;
    try {
      const result = await engine.enrolPq({
        recoverySecret,
        expectedBackupId: secret.backupId,
        onStored: (id) => {
          storedId = id;
          setAcceptedId(id);
        },
        keepDeviceKeys: [...kept],
        confirmedDeviceKeys: selection.confirmedDeviceKeys,
        signal: flow.signal,
        onProgress: (next) => {
          if (!flow.signal.aborted) {
            setProgress(next);
            setStep("progress");
          }
        },
      });
      if (flow.signal.aborted) {
        return;
      }
      wipeSecret(secretRef);
      setOutcome({
        ...NO_OUTCOME,
        revoked: result.revoked,
        refused: result.refused,
      });
      setStep("done");
    } catch (error) {
      // Given up on: the cancel already said what happened.
      if (flow.signal.aborted) {
        return;
      }
      handleEnrolFailure(error, storedId);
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
            <DeviceChoices
              devices={choices}
              kept={kept}
              onToggle={selection.toggle}
            />
          </fieldset>
          {/* Mounted throughout, so the cap and the count are announced. */}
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
            {revoking > 0 ? (
              <p className="tw-m-0 tw-text-sm tw-text-amber-200">
                {tCount(
                  locale,
                  {
                    one: "e2ee.pq.enrol.devices.revoking.one",
                    other: "e2ee.pq.enrol.devices.revoking.other",
                  },
                  revoking
                )}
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
            disabled={selection.changed || tooMany || pq?.enrolled === true}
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
    progress: () => ({
      body: <ProgressBody locale={locale} progress={progress} />,
      footer: (
        <Button variant="secondary" size="md" onClick={close}>
          {t(locale, "e2ee.action.close")}
        </Button>
      ),
    }),
    done: () => ({
      body: <DoneBody locale={locale} outcome={outcome} />,
      footer: (
        <Button variant="action" size="md" onClick={close}>
          {t(locale, "e2ee.pq.enrol.done.action")}
        </Button>
      ),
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
