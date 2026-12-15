"use client";
import { v4 as uuidv4 } from "uuid";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useAuth } from "@/components/auth/Auth";
import {
  beginForgeManual,
  finishForgeManual,
  getDropForgeManualAction,
} from "@/services/api/drop-forge-api";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import {
  useQueryClient,
  type QueryClient,
  type QueryState,
} from "@tanstack/react-query";
import { forgeLaunchKey } from "@/hooks/drop-forge-query-keys";
import { dropForgeStatusInterval } from "@/hooks/drop-forge-status-polling";
import type { ApiDropForgeLaunch } from "@/generated/models/ApiDropForgeLaunch";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
type PendingManual = {
  attempt_id?: string;
  lease?: string | null;
  hash?: string;
  action?: string;
};
type ManualAttempt = {
  id: string;
  key: string;
  lease: string | null;
  action: string | undefined;
  baselineHash: string | undefined;
  configPhase: string | undefined;
};
export type DropForgeManualSubmission = {
  claim: number;
  hash: string;
  action: string | undefined;
  configPhase: string | undefined;
};
export type DropForgeManualRecording = {
  failed: boolean;
  busy: boolean;
  retry: () => void;
  replace: (hash: string, category?: string) => Promise<void>;
};
type CapturedProof = PendingManual & { hash: string };
type ReplacementProof = {
  hash: string;
  category: string | undefined;
  original: CapturedProof;
};
type VolatileProof = {
  key: string;
  pending: CapturedProof;
  notified: boolean;
};
type RegisteredSubmission = {
  key: string;
  hash: string;
  attemptId: string | undefined;
  requiresLaunch: boolean;
  launchUpdates: number | null;
  refreshAttempts: number;
  lastRefreshAt?: number;
};
const MAX_LAUNCH_REFRESH_ATTEMPTS = 3;
const RECOVERY_INTERVAL = 5000;
const inFlightManualRecovery = new Map<string, Promise<void>>();

function submittedProof(
  key: string,
  hash: string,
  saved: CapturedProof,
  launchState: QueryState<ApiDropForgeLaunch | null> | undefined
): RegisteredSubmission {
  return {
    key,
    hash,
    attemptId: saved.attempt_id,
    requiresLaunch: typeof saved.lease === "string",
    launchUpdates:
      launchState?.fetchStatus === "idle" ? launchState.dataUpdateCount : null,
    refreshAttempts: 0,
  };
}

function launchHasCaughtUp(
  state: QueryState<ApiDropForgeLaunch | null>,
  submitted: RegisteredSubmission
): boolean {
  const launch = state.data;
  if (
    launch?.actions.some(
      (action) =>
        action.manual_transaction?.hash === submitted.hash ||
        action.hash === submitted.hash
    )
  )
    return true;
  if (
    submitted.launchUpdates === null ||
    state.isInvalidated ||
    state.dataUpdateCount <= submitted.launchUpdates
  )
    return false;
  // Completed setup can retain its original hash after a manual edit.
  return launch
    ? launch.manual_pending !== true
    : launch === null && !submitted.requiresLaunch;
}

async function refreshRegisteredSubmission(
  client: QueryClient,
  queryKey: ReturnType<typeof forgeLaunchKey>,
  submitted: RegisteredSubmission
): Promise<boolean> {
  const state = client.getQueryState<ApiDropForgeLaunch | null>(queryKey);
  if (!state || launchHasCaughtUp(state, submitted)) return true;
  if (state.fetchStatus !== "idle") return false;
  // Include any request already in flight at registration in the baseline.
  submitted.launchUpdates ??= state.dataUpdateCount;
  const interval = dropForgeStatusInterval(state, RECOVERY_INTERVAL);
  if (
    interval === false ||
    submitted.refreshAttempts >= MAX_LAUNCH_REFRESH_ATTEMPTS
  )
    return false;
  const now = Date.now();
  if (
    submitted.lastRefreshAt !== undefined &&
    now <
      Math.max(
        submitted.lastRefreshAt,
        state.dataUpdatedAt,
        state.errorUpdatedAt
      ) +
        interval
  )
    return false;
  submitted.refreshAttempts += 1;
  submitted.lastRefreshAt = now;
  try {
    await client.invalidateQueries(
      { queryKey, exact: true },
      { throwOnError: true }
    );
  } catch {
    return false;
  }
  const refreshed = client.getQueryState<ApiDropForgeLaunch | null>(queryKey);
  return !refreshed || launchHasCaughtUp(refreshed, submitted);
}

function pendingManual(key: string): PendingManual | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingManual;
  } catch {
    return null;
  }
}
function matchesCapturedProof(
  saved: PendingManual | null | undefined,
  original: CapturedProof
) {
  return (
    saved?.hash === original.hash &&
    saved.attempt_id === original.attempt_id &&
    saved.lease === original.lease
  );
}

function ownsVolatileProof(
  saved: PendingManual | null,
  captured: CapturedProof
) {
  // Storage may contain only the original lease marker if writing the hash failed.
  return (
    saved !== null &&
    captured.attempt_id !== undefined &&
    saved.attempt_id === captured.attempt_id &&
    saved.lease === captured.lease &&
    (saved.hash === undefined || saved.hash === captured.hash)
  );
}

function persistCapturedProof(
  attempt: ManualAttempt,
  hash: string
): VolatileProof | null | undefined {
  const { id, key, lease, action } = attempt;
  const submitted: CapturedProof = {
    attempt_id: id,
    lease,
    ...(action !== undefined ? { action } : {}),
    hash,
  };
  try {
    const saved = pendingManual(key);
    if (saved?.attempt_id !== id || saved.lease !== lease) return undefined;
    localStorage.setItem(key, JSON.stringify(submitted));
    return null;
  } catch {
    return { key, pending: submitted, notified: false };
  }
}

type ManualWriteOptions =
  | string
  | { fingerprint: string; storageSuffix?: string; coordinate?: boolean };

export function useDropForgeManualWrite(
  contract: string,
  claim: number,
  hash: string | undefined,
  error: unknown,
  options: ManualWriteOptions = ""
) {
  const { requestAuth, setToast } = useAuth();
  const locale = useBrowserLocale();
  const attempt = useRef<ManualAttempt | null>(null);
  const [submittedAttempt, setSubmittedAttempt] =
    useState<ManualAttempt | null>(null);
  const volatileProof = useRef<VolatileProof | null>(null);
  const fingerprint =
    typeof options === "string" ? options : options.fingerprint;
  const storageSuffix =
    typeof options === "string" ? "" : options.storageSuffix;
  const coordinate =
    typeof options === "string" || options.coordinate !== false;
  const context = useRef({ fingerprint, hash });
  useEffect(() => {
    context.current = { fingerprint, hash };
  }, [fingerprint, hash]);
  const key = `drop-forge-manual:${contract.toLowerCase()}:${claim}${storageSuffix ? ":" + storageSuffix : ""}`;
  const clearSubmission = useCallback((id: string) => {
    setSubmittedAttempt((submitted) =>
      submitted?.id === id ? null : submitted
    );
  }, []);
  const cancel = useCallback(
    async (current: ManualAttempt) => {
      await finishForgeManual(contract, claim, current.lease);
      if (attempt.current?.id === current.id) attempt.current = null;
      clearSubmission(current.id);
      try {
        if (pendingManual(current.key)?.attempt_id === current.id)
          localStorage.removeItem(current.key);
      } catch {
        // Backend cancellation is acknowledged; stale local data cannot revive
        // this attempt and must not turn cancellation into another submission.
      }
    },
    [contract, claim, clearSubmission]
  );
  const execute = useCallback(
    async (write: () => void, label?: string, configPhase?: string) => {
      if (!coordinate) {
        write();
        return;
      }
      const captured = context.current.fingerprint;
      if (
        !(await requestAuth()).success ||
        context.current.fingerprint !== captured
      )
        return;
      let saved: PendingManual | null;
      try {
        saved = pendingManual(key);
      } catch {
        throw new Error(t(locale, "dropForge.storageError"));
      }
      if (saved?.hash || volatileProof.current)
        throw new Error(t(locale, "dropForge.previousManualError"));
      const granted = await beginForgeManual(contract, claim, label);
      // A null lease explicitly permits the legacy/unmanaged flow. Conflicts on
      // managed launches reject BEGIN rather than returning null.
      const current: ManualAttempt = {
        id: uuidv4(),
        key,
        lease: granted.lease_id,
        action: label,
        configPhase,
        baselineHash: context.current.hash,
      };
      attempt.current = current;
      try {
        localStorage.setItem(
          key,
          JSON.stringify({
            attempt_id: current.id,
            lease: current.lease,
            action: label,
          })
        );
        if (context.current.fingerprint !== captured) {
          await cancel(current);
          return;
        }
        write();
        setSubmittedAttempt(current);
      } catch (error_) {
        await cancel(current).catch(() => undefined);
        throw error_;
      }
    },
    [coordinate, requestAuth, contract, claim, key, cancel, locale]
  );
  useEffect(() => {
    const current = attempt.current;
    if (!hash || current?.key !== key || hash === current.baselineHash) return;
    const captured = persistCapturedProof(current, hash);
    if (captured === undefined) return;
    if (captured) volatileProof.current = captured;
    attempt.current = null;
  }, [hash, key]);
  const recording = useManualProofRecovery(
    contract,
    claim,
    key,
    hash,
    volatileProof,
    clearSubmission
  );
  const rejectWallet = useEffectEvent((isActive: () => boolean) => {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? (error as { code?: unknown }).code
        : undefined;
    const current = attempt.current;
    if (!current || (code !== 4001 && code !== "ACTION_REJECTED")) return;
    void cancel(current).catch((error_: unknown) => {
      if (!isActive()) return;
      setToast({
        type: "error",
        message:
          getToastErrorDetails(error_) ??
          t(locale, "dropForge.manualRecoveryError"),
      });
    });
  });
  useEffect(() => {
    let active = true;
    rejectWallet(() => active);
    return () => {
      active = false;
    };
  }, [error]);
  const submitted: DropForgeManualSubmission | null =
    hash &&
    submittedAttempt?.key === key &&
    hash !== submittedAttempt.baselineHash
      ? {
          claim,
          hash,
          action: getDropForgeManualAction(submittedAttempt.action),
          configPhase: submittedAttempt.configPhase,
        }
      : null;
  return { execute, submitted, recording };
}

function useManualProofRecovery(
  contract: string,
  claim: number,
  key: string,
  hash: string | undefined,
  volatileProof: RefObject<VolatileProof | null>,
  clearSubmission: (id: string) => void
): DropForgeManualRecording | null {
  const { setToast } = useAuth();
  const locale = useBrowserLocale();
  const client = useQueryClient();
  const registeredSubmission = useRef<RegisteredSubmission | null>(null);
  const [recording, setRecording] = useState<
    (DropForgeManualRecording & { key: string; hash: string }) | null
  >(null);
  const manualRecoveryError = useEffectEvent(
    () => new Error(t(locale, "dropForge.manualRecoveryError"))
  );
  const showRecordedNotice = useEffectEvent(() => {
    setToast({
      type: "warning",
      message: t(locale, "dropForge.originalTransactionRecorded"),
    });
  });
  const showStorageError = useEffectEvent((capturedHash: string) => {
    setToast({
      type: "error",
      message: t(locale, "dropForge.hashStorageError", { hash: capturedHash }),
    });
  });

  useEffect(() => {
    const queryKey = forgeLaunchKey(contract, claim);
    let stopped = false;
    let acknowledgedProof: CapturedProof | undefined;
    const isActive = () => !stopped;
    function acknowledge(raw: string | null, held: VolatileProof | null) {
      if (held && volatileProof.current === held) volatileProof.current = null;
      try {
        const ownsStored = held
          ? ownsVolatileProof(pendingManual(key), held.pending)
          : raw !== null && localStorage.getItem(key) === raw;
        if (ownsStored) localStorage.removeItem(key);
      } catch {
        // Proof is already durable in the backend. Local cleanup is best effort.
      }
    }
    function reportStorageFailure(held: VolatileProof | null) {
      if (!held || held.notified || stopped) return;
      held.notified = true;
      showStorageError(held.pending.hash);
    }
    function recordingControls(original: CapturedProof) {
      return {
        retry: () => void recover(),
        replace: (replacementHash: string, category?: string) =>
          recover({ hash: replacementHash, category, original }),
      };
    }

    function shouldRecordReplacement(
      replacement: ReplacementProof,
      saved: PendingManual | null
    ) {
      if (matchesCapturedProof(acknowledgedProof, replacement.original)) {
        showRecordedNotice();
        return false;
      }
      if (!matchesCapturedProof(saved, replacement.original))
        throw manualRecoveryError();
      return true;
    }

    async function registerProof(replacement?: ReplacementProof) {
      const held =
        volatileProof.current?.key === key ? volatileProof.current : null;
      let original: CapturedProof | undefined;
      try {
        const raw = held ? null : localStorage.getItem(key);
        const saved = held?.pending ?? pendingManual(key);
        if (replacement && !shouldRecordReplacement(replacement, saved)) return;
        if (!saved?.hash) return;
        const savedHash = saved.hash;
        original = { ...saved, hash: savedHash };
        const controls = recordingControls(original);
        const submittedHash = replacement?.hash ?? savedHash;
        setRecording((current) => ({
          ...controls,
          key,
          hash: savedHash,
          failed:
            current?.key === key &&
            current.hash === savedHash &&
            current.failed,
          busy: true,
        }));
        await finishForgeManual(
          contract,
          claim,
          saved.lease ?? null,
          submittedHash,
          replacement?.category ?? saved.action
        );
        // The accepted proof can outlive this view. Clear only its saved copy.
        acknowledge(raw, held);
        if (stopped) {
          setRecording((current) =>
            current?.replace === controls.replace ? null : current
          );
          if (original.attempt_id !== undefined)
            clearSubmission(original.attempt_id);
          return;
        }
        acknowledgedProof = original;
        setRecording({
          ...controls,
          key,
          hash: submittedHash,
          failed: false,
          busy: false,
        });
        registeredSubmission.current = submittedProof(
          key,
          submittedHash,
          original,
          client.getQueryState<ApiDropForgeLaunch | null>(queryKey)
        );
      } catch (error) {
        if (original && isActive()) {
          setRecording({
            ...recordingControls(original),
            key,
            hash: original.hash,
            failed: true,
            busy: false,
          });
        }
        reportStorageFailure(held);
        if (replacement) throw error;
      }
    }
    async function refreshLaunch() {
      const submitted = registeredSubmission.current;
      if (submitted?.key !== key) return;
      if (await refreshRegisteredSubmission(client, queryKey, submitted))
        finishRefresh(submitted);
    }
    function finishRefresh(submitted: RegisteredSubmission) {
      if (stopped || registeredSubmission.current !== submitted) return;
      registeredSubmission.current = null;
      setRecording((current) =>
        current?.key === key && current.hash === submitted.hash ? null : current
      );
      if (submitted.attemptId !== undefined)
        clearSubmission(submitted.attemptId);
    }
    async function recoverAndRefresh(replacement?: ReplacementProof) {
      await registerProof(replacement);
      if (isActive()) await refreshLaunch();
    }

    async function recover(replacement?: ReplacementProof): Promise<void> {
      if (!isActive()) {
        if (replacement) throw manualRecoveryError();
        return;
      }
      const recovering = inFlightManualRecovery.get(key);
      if (recovering) {
        if (!replacement) return;
        // A background retry may start while the operator is signing in.
        // Serialize the correction, even if the earlier request fails.
        try {
          await recovering;
        } catch {
          // Only the caller of the earlier recovery receives its error.
        }
        return recover(replacement);
      }
      const recovery = recoverAndRefresh(replacement);
      inFlightManualRecovery.set(key, recovery);
      try {
        await recovery;
      } finally {
        inFlightManualRecovery.delete(key);
      }
    }
    const previousRecovery = inFlightManualRecovery.get(key);
    if (previousRecovery) {
      // Re-read storage once the previous view has recorded or released its proof.
      const resume = () => recover();
      void previousRecovery.then(resume, resume);
    } else {
      void recover();
    }
    const timer = setInterval(() => {
      void recover();
    }, RECOVERY_INTERVAL);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [contract, claim, key, hash, client, volatileProof, clearSubmission]);
  return recording?.key === key ? recording : null;
}
