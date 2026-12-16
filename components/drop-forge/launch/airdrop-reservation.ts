import { ApiDropForgeAirdropReservationStateEnum as State } from "@/generated/models/ApiDropForgeAirdropReservation";
import { isHash, type Hash } from "viem";
import type { ApiDropForgeAirdropBatch as Batch } from "@/generated/models/ApiDropForgeAirdropBatch";
import type { ApiDropForgeAirdropReservation as Reservation } from "@/generated/models/ApiDropForgeAirdropReservation";
import {
  ApiDropForgeManualRequestOperationEnum as Op,
  type ApiDropForgeManualRequest as Request,
} from "@/generated/models/ApiDropForgeManualRequest";
import type { ApiDropForgeManualResponse as Response } from "@/generated/models/ApiDropForgeManualResponse";

type Send = (body: Request) => Promise<Response>;
export type ExecuteAirdrop = (
  batch: Batch,
  write: () => Promise<Hash>
) => Promise<void>;

export function findAirdropReservation(
  rows: Reservation[],
  action: string,
  wallets?: string[]
) {
  const members = new Set(wallets?.map((wallet) => wallet.toLowerCase()));
  const matches = rows.filter((row) =>
    row.batches.some(
      (b) =>
        b.action === action &&
        (!members.size ||
          b.recipients.some((r) => members.has(r.wallet.toLowerCase())))
    )
  );
  return matches.find((row) => row.state !== State.Confirmed) ?? matches[0];
}

// A generic write error can also mean the wallet sent the transaction
// and lost the response. Only release for a known failure before submission.
const beforeSubmission = new Set([
  "UserRejectedRequestError",
  "ChainMismatchError",
  "ConnectorChainMismatchError",
  "ChainNotConfiguredError",
  "ClientChainNotConfiguredError",
  "ConnectorNotConnectedError",
  "ConnectorNotFoundError",
  "ConnectorAccountNotFoundError",
  "ConnectorUnavailableReconnectingError",
  "ProviderNotFoundError",
  "SwitchChainError",
  "SwitchChainNotSupportedError",
  "EstimateGasExecutionError",
  "ContractFunctionRevertedError",
]);

function definitelyNotSent(error: unknown): boolean {
  let current = error;
  let rejected = false;
  for (
    let depth = 0;
    depth < 8 && current !== null && typeof current === "object";
    depth++
  ) {
    if (
      ("hash" in current && Boolean(current.hash)) ||
      ("transactionHash" in current && Boolean(current.transactionHash))
    )
      return false;
    if (
      ("code" in current && current.code === 4001) ||
      ("name" in current &&
        typeof current.name === "string" &&
        beforeSubmission.has(current.name))
    )
      rejected = true;
    current = "cause" in current ? current.cause : null;
  }
  return rejected && (current === null || typeof current !== "object");
}

// A separate key per reservation keeps concurrent operators and tabs independent.
// Retain a volatile copy if browser storage is unavailable.
const unsaved = new Map<string, Hash>();
function key(id: string) {
  return `drop-forge:airdrop:${id}`;
}
function saved(id: string) {
  try {
    return unsaved.get(id) ?? globalThis.localStorage.getItem(key(id));
  } catch {
    return unsaved.get(id);
  }
}

export async function registerAirdrop(send: Send, id: string, hash: Hash) {
  unsaved.set(id, hash);
  try {
    globalThis.localStorage.setItem(key(id), hash);
  } catch {
    /* keep in memory */
  }
  const result = await send({
    operation: Op.RecordAirdrop,
    lease_id: id,
    hash,
  });
  unsaved.delete(id);
  try {
    globalThis.localStorage.removeItem(key(id));
  } catch {
    /* already registered */
  }
  return result;
}

export async function recoverAirdrops(send: Send, retryMessage: string) {
  const failed = new Set<string>();
  let response = await send({ operation: Op.AirdropStatus });
  for (const row of response.reservations ?? []) {
    if (!row.owned || row.hash) continue;
    const hash = saved(row.id);
    if (!hash || !isHash(hash)) continue;
    try {
      response = await registerAirdrop(send, row.id, hash);
    } catch {
      failed.add(row.id);
    }
  }
  return (response.reservations ?? []).map((row) =>
    failed.has(row.id) && !row.hash && !row.error
      ? { ...row, error: retryMessage }
      : row
  );
}

export async function sendReservedAirdrop({
  send,
  batch,
  write,
  current,
  refresh,
  unavailable,
  onUnrecorded,
}: {
  send: Send;
  batch: Batch;
  write: () => Promise<Hash>;
  current: () => boolean;
  refresh: () => void;
  unavailable: string;
  onUnrecorded: (hash: Hash) => void;
}) {
  const { lease_id: id } = await send({
    operation: Op.ReserveAirdrop,
    batches: [batch],
  });
  if (!id) throw new Error(unavailable);
  refresh();
  const reject = () => send({ operation: Op.RejectAirdrop, lease_id: id });
  if (!current()) {
    await reject();
    throw new Error(unavailable);
  }
  let hash: Hash;
  try {
    hash = await write();
  } catch (error) {
    if (definitelyNotSent(error)) await reject();
    throw error;
  }
  try {
    await registerAirdrop(send, id, hash);
  } catch {
    onUnrecorded(hash);
  }
}
