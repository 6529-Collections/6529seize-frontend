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
import { useQueryClient, type QueryState } from "@tanstack/react-query";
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
type ReplacementProof = { hash: string; category?: string | undefined };
type VolatileProof = {
  key: string;
  pending: PendingManual & { hash: string };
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

function pendingManual(key: string): PendingManual | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingManual;
  } catch {
    return null;
  }
}
export function useDropForgeManualWrite(
  contract: string,
  claim: number,
  hash: string | undefined,
  error: unknown,
  options:
    | string
    | {
        fingerprint: string;
        storageSuffix?: string;
        coordinate?: boolean;
      } = ""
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
    const submitted: PendingManual & { hash: string } = {
      attempt_id: current.id,
      lease: current.lease,
      ...(current.action !== undefined ? { action: current.action } : {}),
      hash,
    };
    try {
      const saved = pendingManual(key);
      if (saved?.attempt_id !== current.id || saved.lease !== current.lease)
        return;
      localStorage.setItem(key, JSON.stringify(submitted));
    } catch {
      volatileProof.current = { key, pending: submitted, notified: false };
    }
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
) {
  const { setToast } = useAuth();
  const locale = useBrowserLocale();
  const client = useQueryClient();
  const registeredSubmission = useRef<RegisteredSubmission | null>(null);
  const [recording, setRecording] = useState<{
    key: string;
    hash: string;
    failed: boolean;
    busy: boolean;
  } | null>(null);
  const recoverProof = useRef<
    ((replacement?: ReplacementProof) => Promise<void>) | null
  >(null);
  const retry = useCallback(() => void recoverProof.current?.(), []);
  const replace = useCallback(
    async (replacementHash: string, category?: string) => {
      if (!recoverProof.current)
        throw new Error(t(locale, "dropForge.manualRecoveryError"));
      await recoverProof.current({ hash: replacementHash, category });
    },
    [locale]
  );
  useEffect(() => {
    const queryKey = forgeLaunchKey(contract, claim);
    let stopped = false;
    let recovering: Promise<void> | undefined;
    const isActive = () => !stopped;
    function acknowledge(raw: string | null, held: VolatileProof | null) {
      if (stopped) return;
      if (held && volatileProof.current === held) volatileProof.current = null;
      try {
        const ownsStored = held
          ? pendingManual(key)?.attempt_id === held.pending.attempt_id
          : raw !== null && localStorage.getItem(key) === raw;
        if (ownsStored) localStorage.removeItem(key);
      } catch {
        // Proof is already durable in the backend. Local cleanup is best effort.
      }
    }
    function reportStorageFailure(held: VolatileProof | null) {
      if (!held || held.notified || stopped) return;
      held.notified = true;
      setToast({
        type: "error",
        message: t(locale, "dropForge.hashStorageError", {
          hash: held.pending.hash,
        }),
      });
    }
    async function registerProof(replacement?: ReplacementProof) {
      const held =
        volatileProof.current?.key === key ? volatileProof.current : null;
      let recordingHash: string | undefined;
      try {
        const raw = held ? null : localStorage.getItem(key);
        const saved = held?.pending ?? pendingManual(key);
        if (!saved?.hash) {
          if (replacement)
            throw new Error(t(locale, "dropForge.manualRecoveryError"));
          return;
        }
        const savedHash = saved.hash;
        recordingHash = savedHash;
        const submittedHash = replacement?.hash ?? savedHash;
        setRecording((current) => ({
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
        if (stopped) return;
        setRecording({ key, hash: submittedHash, failed: false, busy: false });
        const launchState = client.getQueryState(queryKey);
        registeredSubmission.current = {
          key,
          hash: submittedHash,
          attemptId: saved.attempt_id,
          requiresLaunch: typeof saved.lease === "string",
          launchUpdates:
            launchState?.fetchStatus === "idle"
              ? launchState.dataUpdateCount
              : null,
          refreshAttempts: 0,
        };
        acknowledge(raw, held);
      } catch (error) {
        if (recordingHash && isActive()) {
          setRecording({ key, hash: recordingHash, failed: true, busy: false });
        }
        reportStorageFailure(held);
        if (replacement) throw error;
      }
    }
    async function refreshLaunch() {
      const submitted = registeredSubmission.current;
      if (submitted?.key !== key) return;
      const state = client.getQueryState<ApiDropForgeLaunch | null>(queryKey);
      if (!state || launchHasCaughtUp(state, submitted)) {
        finishRefresh(submitted);
        return;
      }
      if (state.fetchStatus !== "idle") return;
      // Include any request already in flight at registration in the baseline.
      submitted.launchUpdates ??= state.dataUpdateCount;
      const interval = dropForgeStatusInterval(state, RECOVERY_INTERVAL);
      if (
        interval === false ||
        submitted.refreshAttempts >= MAX_LAUNCH_REFRESH_ATTEMPTS
      )
        return;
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
        return;
      submitted.refreshAttempts += 1;
      submitted.lastRefreshAt = now;
      try {
        await client.invalidateQueries(
          { queryKey, exact: true },
          { throwOnError: true }
        );
      } catch {
        return;
      }
      const refreshed = client.getQueryState<ApiDropForgeLaunch | null>(
        queryKey
      );
      if (!refreshed || launchHasCaughtUp(refreshed, submitted))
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
    async function recover(replacement?: ReplacementProof) {
      if (replacement) {
        // The retry may have started while the operator was signing in.
        // Wait for it to finish before looking up the current wallet hold.
        while (recovering) {
          try {
            await recovering;
          } catch {
            // Only the caller of the previous recovery receives its error.
          }
        }
      }
      if (!isActive()) {
        if (replacement)
          throw new Error(t(locale, "dropForge.manualRecoveryError"));
        return;
      }
      if (recovering) return;
      recovering = registerProof(replacement).then(async () => {
        if (isActive()) await refreshLaunch();
      });
      try {
        await recovering;
      } finally {
        recovering = undefined;
      }
    }
    recoverProof.current = recover;
    void recover();
    const timer = setInterval(() => {
      void recover();
    }, RECOVERY_INTERVAL);
    return () => {
      stopped = true;
      recoverProof.current = null;
      clearInterval(timer);
    };
  }, [
    contract,
    claim,
    key,
    hash,
    client,
    locale,
    setToast,
    volatileProof,
    clearSubmission,
  ]);
  return recording?.key === key
    ? { failed: recording.failed, busy: recording.busy, retry, replace }
    : null;
}
