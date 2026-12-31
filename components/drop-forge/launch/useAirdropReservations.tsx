import { ApiDropForgeAirdropReservationStateEnum as State } from "@/generated/models/ApiDropForgeAirdropReservation";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { isHash, WaitForTransactionReceiptTimeoutError, type Hash } from "viem";
import { usePublicClient } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import {
  ApiDropForgeManualRequestOperationEnum as Op,
  type ApiDropForgeManualRequest,
} from "@/generated/models/ApiDropForgeManualRequest";
import { coordinateForgeAirdrop } from "@/services/api/drop-forge-api";
import { forgeLaunchKey } from "@/hooks/drop-forge-query-keys";
import {
  abandonReservedAirdrop,
  findAirdropReservation,
  recoverAirdrops,
  canDismissReservation,
  sendReservedAirdrop,
  type AirdropReservationView,
  type ExecuteAirdrop,
} from "./airdrop-reservation";

interface Reservations {
  rows: AirdropReservationView[];
  chainId: number;
  recover: (id: string, hash?: Hash) => Promise<void>;
  activeReservations?: readonly string[];
}
export const AirdropReservations = createContext<Reservations | null>(null);
const empty: AirdropReservationView[] = [];
const AIRDROP_RECEIPT_WAIT_MS = 120_000;
const AIRDROP_RECEIPT_RECHECK_MS = 30_000;
const AIRDROP_RECEIPT_REVIEW_AFTER_FAILURES = 2;
export function useAirdropReservations({
  chainId,
  contract,
  claim,
  fingerprint,
  enabled,
}: {
  chainId: number;
  contract: string;
  claim: number;
  fingerprint: string;
  enabled: boolean;
}) {
  const { address } = useSeizeConnectContext();
  const { requestAuth, setToast } = useAuth();
  const client = useQueryClient();
  const locale = useBrowserLocale();
  const [activeReservations, setActiveReservations] = useState<string[]>([]);
  const lockName = `drop-forge:airdrop-wallet:${chainId}:${contract.toLowerCase()}:${claim}`;
  const key = useMemo(
    () => ["forge-airdrops", chainId, contract, claim, address] as const,
    [chainId, contract, claim, address]
  );
  const current = useRef<{ key: typeof key; fingerprint: string } | null>(null);
  useLayoutEffect(() => {
    current.current = { key, fingerprint };
    return () => {
      current.current = null;
    };
  }, [key, fingerprint]);
  const send = useCallback(
    (body: ApiDropForgeManualRequest) =>
      coordinateForgeAirdrop(contract, claim, body),
    [contract, claim]
  );
  const { data: rows = empty } = useQuery({
    queryKey: key,
    enabled: enabled && !!address,
    queryFn: () => recoverAirdrops(send, t(locale, "dropForge.airdrop.retry")),
    refetchInterval: (query) =>
      query.state.data?.some((row) => row.state !== State.Confirmed)
        ? 4500
        : 30000,
    retry: false,
  });
  const refresh = useCallback(() => {
    void client.invalidateQueries({ queryKey: key });
    void client.invalidateQueries({
      queryKey: forgeLaunchKey(contract, claim),
    });
  }, [client, key, contract, claim]);
  const recover = useCallback(
    async (id: string, hash?: Hash) => {
      if (!(await requestAuth()).success || current.current?.key !== key)
        throw new Error(t(locale, "dropForge.airdrop.refresh"));
      try {
        if (hash)
          await send({ operation: Op.RecoverAirdrop, lease_id: id, hash });
        else {
          await abandonReservedAirdrop({
            send,
            id,
            lockName,
            reserved: t(locale, "dropForge.airdrop.reserved"),
            current: () => current.current?.key === key,
          });
        }
      } finally {
        refresh();
      }
    },
    [requestAuth, key, send, refresh, locale, lockName]
  );
  const execute = useCallback<ExecuteAirdrop>(
    async (batch, write) => {
      const valid = () =>
        current.current?.key === key &&
        current.current.fingerprint === fingerprint;
      const unavailable = t(locale, "dropForge.airdrop.refresh");
      if (!(await requestAuth()).success || !valid())
        throw new Error(unavailable);
      let activeReservation: string | undefined;
      try {
        await sendReservedAirdrop({
          send,
          lockName,
          reserved: t(locale, "dropForge.airdrop.reserved"),
          batch,
          write,
          current: valid,
          onReserved: (id) => {
            activeReservation = id;
            setActiveReservations((active) => [...active, id]);
          },
          refresh,
          unavailable,
          onUnrecorded: (hash) =>
            setToast({
              type: "error",
              message: t(locale, "dropForge.airdrop.unsaved", { hash }),
            }),
        });
      } finally {
        if (activeReservation)
          setActiveReservations((active) =>
            active.filter((id) => id !== activeReservation)
          );
        refresh();
      }
    },
    [requestAuth, key, fingerprint, locale, send, refresh, setToast, lockName]
  );
  const value = useMemo(
    () => ({ rows, chainId, recover, activeReservations }),
    [rows, chainId, recover, activeReservations]
  );
  return { value, execute, refresh };
}

function Recovery({
  row,
  recover,
  hasSentHash,
}: Readonly<{
  row: AirdropReservationView;
  recover: Reservations["recover"];
  hasSentHash: boolean;
}>) {
  const locale = useBrowserLocale();
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const mayDismiss = !hasSentHash && canDismissReservation(row.id);
  const hash = value.trim();
  async function submit(transaction?: Hash) {
    setPending(true);
    setError("");
    try {
      await recover(row.id, transaction);
      setValue("");
      setConfirming(false);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : t(locale, "dropForge.airdrop.retry")
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
      <input
        aria-label={t(locale, "dropForge.airdrop.hash")}
        placeholder={t(locale, "dropForge.airdrop.hash")}
        className="tw-min-w-0 tw-rounded-md tw-border tw-border-iron-500 tw-bg-iron-950 tw-p-2 tw-font-mono tw-text-sm tw-text-iron-100"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <button
        type="button"
        className="tw-rounded-md tw-border-0 tw-bg-primary-500 tw-px-3 tw-py-2 tw-text-sm tw-font-semibold tw-text-white disabled:tw-opacity-60"
        disabled={!isHash(hash) || pending}
        onClick={() => {
          if (isHash(hash)) void submit(hash);
        }}
      >
        {t(
          locale,
          row.hash
            ? "dropForge.airdrop.replacement"
            : "dropForge.airdrop.recover"
        )}
      </button>
      {mayDismiss && !hash && (
        <button
          type="button"
          className="tw-rounded-md tw-border tw-border-iron-600 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-100"
          disabled={pending}
          onClick={() => setConfirming(!confirming)}
        >
          {t(
            locale,
            confirming ? "dropForge.airdrop.keep" : "dropForge.airdrop.dismiss"
          )}
        </button>
      )}
      {mayDismiss && !hash && confirming && (
        <div className="tw-flex tw-w-full tw-flex-wrap tw-items-center tw-gap-2 tw-text-sm tw-text-amber-200">
          {t(locale, "dropForge.airdrop.confirmDismiss")}
          <button
            type="button"
            disabled={pending}
            className="tw-rounded-md tw-border tw-border-amber-500 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-amber-200"
            onClick={() => void submit()}
          >
            {t(locale, "dropForge.airdrop.release")}
          </button>
        </div>
      )}
      {error && (
        <span
          role="alert"
          className="tw-break-words tw-text-sm tw-text-rose-300"
        >
          {error}
        </span>
      )}
    </div>
  );
}

function useAirdropReceiptStatus(
  chainId: number | undefined,
  hash: Hash | undefined
) {
  const client = usePublicClient({ chainId });
  const { data, error, errorUpdateCount } = useQuery({
    queryKey: ["forge-airdrop-receipt", chainId, hash],
    // The raw receipt retains reverted status. Wagmi's receipt waiter throws.
    queryFn:
      client && hash
        ? () =>
            client.waitForTransactionReceipt({
              hash,
              confirmations: 1,
              checkReplacement: false,
              timeout: AIRDROP_RECEIPT_WAIT_MS,
            })
        : skipToken,
    retry: false,
    refetchInterval: (query) =>
      query.state.status === "error" ? AIRDROP_RECEIPT_RECHECK_MS : false,
    // App-wide refreshes should leave a known receipt to backend verification.
    staleTime: "static",
  });
  if (
    error &&
    (!(error instanceof WaitForTransactionReceiptTimeoutError) ||
      errorUpdateCount >= AIRDROP_RECEIPT_REVIEW_AFTER_FAILURES)
  )
    return "unavailable" as const;
  return data?.status;
}

function pendingAirdropStatus(
  row: AirdropReservationView,
  hash: Hash | undefined,
  receiptStatus: ReturnType<typeof useAirdropReceiptStatus>
): "needsReview" | "mined" | "reverted" | "submitted" | "reserved" {
  if (row.error || receiptStatus === "unavailable") return "needsReview";
  if (receiptStatus === "success") return "mined";
  if (receiptStatus === "reverted") return "reverted";
  return hash ? "submitted" : "reserved";
}

function AirdropRecoveryControl({
  row,
  recover,
  hasSentHash,
}: Readonly<{
  row: AirdropReservationView;
  recover: Reservations["recover"];
  hasSentHash: boolean;
}>) {
  const locale = useBrowserLocale();
  const fields = (
    <Recovery row={row} recover={recover} hasSentHash={hasSentHash} />
  );
  if (!hasSentHash) return fields;
  return (
    <details className="tw-text-sm tw-text-iron-300">
      <summary className="tw-cursor-pointer tw-py-2">
        {t(locale, "dropForge.transactionRecovery")}
      </summary>
      {fields}
    </details>
  );
}

export function useAirdropRow(action: string, wallets?: string[]) {
  const context = useContext(AirdropReservations);
  const locale = useBrowserLocale();
  const row = context && findAirdropReservation(context.rows, action, wallets);
  const displayHash = row?.replacement_hash ?? row?.hash ?? row?.localHash;
  const hash = displayHash && isHash(displayHash) ? displayHash : undefined;
  const receiptStatus = useAirdropReceiptStatus(
    context?.chainId,
    row?.state === State.Confirmed || row?.error ? undefined : hash
  );
  if (!context || !row) return undefined;
  const status = {
    chainId: context.chainId,
    hash: displayHash,
  };
  if (row.state === State.Confirmed)
    return {
      status: {
        ...status,
        key: row.hash
          ? ("transactionVerified" as const)
          : ("completedManually" as const),
      },
      pending: false,
    };
  if (!hash && context.activeReservations?.includes(row.id))
    return {
      status: { ...status, key: "reserved" as const },
      pending: true,
    };
  return {
    pending: true,
    status: {
      ...status,
      key: pendingAirdropStatus(row, hash, receiptStatus),
      detail:
        row.error ??
        (hash ? undefined : t(locale, "dropForge.airdrop.reserved")),
    },
    recovery: row.owned ? (
      <AirdropRecoveryControl
        key={row.id}
        row={row}
        recover={context.recover}
        hasSentHash={!!hash}
      />
    ) : null,
  };
}
