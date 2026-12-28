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
const unsaved = new Map<string, Hash | "uncertain">();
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

function remember(id: string, hash: Hash | "uncertain") {
  unsaved.set(id, hash);
  try {
    const storage = globalThis.localStorage;
    storage.setItem(key(id), hash);
    return storage.getItem(key(id)) === hash;
  } catch {
    return false;
  }
}

function forget(id: string) {
  unsaved.delete(id);
  try {
    globalThis.localStorage.removeItem(key(id));
  } catch {
    /* already registered */
  }
}

export function canDismissReservation(id: string) {
  if (unsaved.has(id)) return false;
  try {
    return globalThis.localStorage.getItem(key(id)) === null;
  } catch {
    return false;
  }
}

function browserWalletLock(
  name: string,
  mode: LockMode,
  reserved: string,
  run: () => Promise<void>
) {
  const browser: { navigator?: Partial<Pick<Navigator, "locks">> } = globalThis;
  const locks = browser.navigator?.locks;
  if (locks === undefined) {
    // Keep wallet sends and hash recovery available. Explicit release needs
    // confirmation that another tab is not in the middle of a send.
    return mode === "shared" ? run() : Promise.reject(new Error(reserved));
  }
  return locks.request(name, { mode, ifAvailable: true }, async (lock) => {
    if (!lock) throw new Error(reserved);
    await run();
  });
}

export function abandonReservedAirdrop({
  send,
  id,
  lockName,
  reserved,
  current,
}: {
  send: Send;
  id: string;
  lockName: string;
  reserved: string;
  current: () => boolean;
}) {
  return browserWalletLock(lockName, "exclusive", reserved, async () => {
    if (!current() || !canDismissReservation(id)) throw new Error(reserved);
    await send({ operation: Op.AbandonAirdrop, lease_id: id });
  });
}

async function registerAirdrop(send: Send, id: string, hash: Hash) {
  remember(id, hash);
  const result = await send({
    operation: Op.RecordAirdrop,
    lease_id: id,
    hash,
  });
  forget(id);
  return result;
}

// The replacement can arrive before registration succeeds. Match it by
// original hash, never by the currently selected phase or batch.
export function rememberReplacement(original: Hash, replacement: Hash) {
  remember("replacement:" + original.toLowerCase(), replacement);
}

async function recoverBatch(
  send: Send,
  row: Reservation,
  original: Hash,
  snapshot: Response
) {
  let response = snapshot;
  if (!row.hash) response = await registerAirdrop(send, row.id, original);
  else if (saved(row.id)) forget(row.id);
  const replacementKey = "replacement:" + original.toLowerCase();
  const replacement = saved(replacementKey);
  if (!replacement || !isHash(replacement)) return response;
  if (row.replacement_hash !== replacement) {
    response = await send({
      operation: Op.RecoverAirdrop,
      lease_id: row.id,
      hash: replacement,
    });
  }
  forget(replacementKey);
  return response;
}

export async function recoverAirdrops(send: Send, retryMessage: string) {
  const failed = new Set<string>();
  let response = await send({ operation: Op.AirdropStatus });
  for (const row of response.reservations ?? []) {
    if (!row.owned || row.state === State.Confirmed) continue;
    const original = row.hash ?? saved(row.id);
    if (!original || !isHash(original)) continue;
    try {
      response = await recoverBatch(send, row, original, response);
    } catch {
      failed.add(row.id);
    }
  }
  return (response.reservations ?? []).map((row) =>
    failed.has(row.id) && !row.error ? { ...row, error: retryMessage } : row
  );
}

export function sendReservedAirdrop({
  send,
  lockName,
  reserved,
  batch,
  write,
  current,
  refresh,
  unavailable,
  onUnrecorded,
}: {
  send: Send;
  lockName: string;
  reserved: string;
  batch: Batch;
  write: () => Promise<Hash>;
  current: () => boolean;
  refresh: () => void;
  unavailable: string;
  onUnrecorded: (hash: Hash) => void;
}) {
  // Acquire before reserving so release in another tab cannot race the
  // reserve response or the unsigned wallet prompt. Sends can share the lock.
  return browserWalletLock(lockName, "shared", reserved, async () => {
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
    // Persist the recovery marker before the wallet can broadcast. If saving
    // the hash later fails, other tabs can still see the reservation is unsafe
    // to release.
    if (!remember(id, "uncertain")) {
      forget(id);
      await reject();
      throw new Error(unavailable);
    }

    let hash: Hash;
    try {
      hash = await write();
    } catch (error) {
      if (definitelyNotSent(error)) {
        forget(id);
        await reject();
      }
      throw error;
    }
    try {
      await registerAirdrop(send, id, hash);
    } catch {
      onUnrecorded(hash);
    }
  });
}
