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
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isHash, type Hash } from "viem";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import type { ApiDropForgeManualRequest } from "@/generated/models/ApiDropForgeManualRequest";
import type { ApiDropForgeAirdropReservation as Reservation } from "@/generated/models/ApiDropForgeAirdropReservation";
import { coordinateForgeAirdrop } from "@/services/api/drop-forge-api";
import { forgeLaunchKey } from "@/hooks/drop-forge-query-keys";
import {
  findAirdropReservation,
  recoverAirdrops,
  registerAirdrop,
  sendReservedAirdrop,
  type ExecuteAirdrop,
} from "./airdrop-reservation";

interface Reservations {
  rows: Reservation[];
  chainId: number;
  recover: (id: string, hash: Hash) => Promise<void>;
}
export const AirdropReservations = createContext<Reservations | null>(null);
const empty: Reservation[] = [];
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
    async (id: string, hash: Hash) => {
      if (!(await requestAuth()).success || current.current?.key !== key)
        return;
      try {
        await registerAirdrop(send, id, hash);
      } finally {
        refresh();
      }
    },
    [requestAuth, key, send, refresh]
  );
  const execute = useCallback<ExecuteAirdrop>(
    async (batch, write) => {
      const valid = () =>
        current.current?.key === key &&
        current.current.fingerprint === fingerprint;
      const unavailable = t(locale, "dropForge.airdrop.refresh");
      if (!(await requestAuth()).success || !valid())
        throw new Error(unavailable);
      try {
        await sendReservedAirdrop({
          send,
          batch,
          write,
          current: valid,
          refresh,
          unavailable,
          onUnrecorded: (hash) =>
            setToast({
              type: "error",
              message: t(locale, "dropForge.airdrop.unsaved", { hash }),
            }),
        });
      } finally {
        refresh();
      }
    },
    [requestAuth, key, fingerprint, locale, send, refresh, setToast]
  );
  const value = useMemo(
    () => ({ rows, chainId, recover }),
    [rows, chainId, recover]
  );
  return { value, execute };
}

function Recovery({
  row,
  recover,
}: Readonly<{ row: Reservation; recover: Reservations["recover"] }>) {
  const locale = useBrowserLocale();
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const hash = value.trim();
  async function submit() {
    if (!isHash(hash)) return;
    setPending(true);
    try {
      await recover(row.id, hash);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
      <input
        aria-label={t(locale, "dropForge.airdrop.hash")}
        placeholder={t(locale, "dropForge.airdrop.hash")}
        className="tw-min-w-0 tw-rounded-md tw-border tw-border-iron-700 tw-bg-iron-950 tw-p-2 tw-font-mono tw-text-sm tw-text-iron-100"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <button
        type="button"
        className="tw-rounded-md tw-border-0 tw-bg-primary-500 tw-px-3 tw-py-2 tw-text-sm tw-font-semibold tw-text-white disabled:tw-opacity-60"
        disabled={!isHash(hash) || pending}
        onClick={() => void submit()}
      >
        {t(locale, "dropForge.airdrop.recover")}
      </button>
      {failed && (
        <span role="alert">{t(locale, "dropForge.airdrop.retry")}</span>
      )}
    </div>
  );
}

export function useAirdropRow(action: string, wallets?: string[]) {
  const context = useContext(AirdropReservations);
  const locale = useBrowserLocale();
  if (!context) return undefined;
  const row = findAirdropReservation(context.rows, action, wallets);
  if (!row) return undefined;
  const status = { chainId: context.chainId, hash: row.hash };
  if (row.state === State.Confirmed)
    return {
      status: {
        ...status,
        key: row.hash
          ? ("transactionVerified" as const)
          : ("completedManually" as const),
      },
    };
  if (row.hash && !row.error)
    return { status: { ...status, key: "submitted" as const } };
  return {
    status: {
      ...status,
      key: row.error ? ("needsReview" as const) : ("reserved" as const),
      detail: row.error ?? t(locale, "dropForge.airdrop.reserved"),
    },
    recovery:
      row.owned && !row.hash ? (
        <Recovery key={row.id} row={row} recover={context.recover} />
      ) : null,
  };
}
