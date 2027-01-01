import { ApiDropForgeAirdropReservationStateEnum as State } from "@/generated/models/ApiDropForgeAirdropReservation";
import { isHash, type Hash } from "viem";
import type { ApiDropForgeAirdropBatch as Batch } from "@/generated/models/ApiDropForgeAirdropBatch";
import type { ApiDropForgeAirdropReservation as Reservation } from "@/generated/models/ApiDropForgeAirdropReservation";
import {
  ApiDropForgeManualRequestOperationEnum as Op,
  type ApiDropForgeManualRequest as Request,
} from "@/generated/models/ApiDropForgeManualRequest";
import type { ApiDropForgeManualResponse as Response } from "@/generated/models/ApiDropForgeManualResponse";
import {
  getStructuredApiErrorCode,
  getStructuredApiErrorStatus,
} from "@/services/api/common-api";

type Send = (body: Request) => Promise<Response>;
export type AirdropReservationView = Reservation & { localHash?: Hash };
export type ExecuteAirdrop = (
  batch: Batch,
  write: () => Promise<Hash>
) => Promise<void>;

export function findAirdropReservation(
  rows: AirdropReservationView[],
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
const releaseEvidenceLocks = new Map<string, () => void>();

function key(id: string) {
  return `drop-forge:airdrop:${id}`;
}

function pendingPromptKey(id: string) {
  return `drop-forge:airdrop-prompt:${id}`;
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

function rememberPendingPrompt(id: string) {
  try {
    const storage = globalThis.localStorage;
    storage.setItem(pendingPromptKey(id), "open");
    return (
      storage.getItem(pendingPromptKey(id)) === "open" &&
      remember(id, "uncertain")
    );
  } catch {
    return false;
  }
}

// Remove the release option before trying to write a hash. Removing the
// smaller marker works even if the storage quota cannot accommodate a hash.
function revokePromptRelease(id: string) {
  try {
    const storage = globalThis.localStorage;
    storage.removeItem(pendingPromptKey(id));
    return storage.getItem(pendingPromptKey(id)) === null;
  } catch {
    return false;
  }
}

function releaseEvidenceLock(id: string) {
  releaseEvidenceLocks.get(id)?.();
  releaseEvidenceLocks.delete(id);
}

function forget(id: string) {
  unsaved.delete(id);
  revokePromptRelease(id);
  try {
    globalThis.localStorage.removeItem(key(id));
  } catch {
    /* already registered or released */
  }
  releaseEvidenceLock(id);
}

export function canDismissReservation(id: string) {
  if (unsaved.has(id)) return false;
  try {
    const storage = globalThis.localStorage;
    const evidence = storage.getItem(key(id));
    const prompt = storage.getItem(pendingPromptKey(id));
    return evidence === null || (evidence === "uncertain" && prompt === "open");
  } catch {
    return false;
  }
}

async function browserWalletLock(
  name: string,
  mode: LockMode,
  reserved: string,
  run: () => Promise<void>
): Promise<void> {
  const browser: { navigator?: Partial<Pick<Navigator, "locks">> } = globalThis;
  const locks = browser.navigator?.locks;
  if (locks === undefined) {
    // Keep wallet sends and hash recovery available. Explicit release needs
    // confirmation that another tab is not in the middle of a send.
    if (mode === "exclusive") throw new Error(reserved);
    return run();
  }
  await locks.request(name, { mode, ifAvailable: true }, async (lock) => {
    if (!lock) throw new Error(reserved);
    await run();
  });
}

function evidenceLockName(id: string) {
  return `drop-forge:airdrop-evidence:${id}`;
}

// Acquire before asking the wallet. If browser storage and registration fail
// later, retain the lock for this batch until its evidence is recorded.
function acquireEvidenceLock(id: string, reserved: string) {
  const acquired = Promise.withResolvers<void>();
  void browserWalletLock(evidenceLockName(id), "shared", reserved, () => {
    const done = Promise.withResolvers<void>();
    releaseEvidenceLocks.set(id, done.resolve);
    acquired.resolve();
    return done.promise;
  }).catch(acquired.reject);
  return acquired.promise;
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
  return browserWalletLock(lockName, "exclusive", reserved, () =>
    browserWalletLock(evidenceLockName(id), "exclusive", reserved, async () => {
      if (!current() || !canDismissReservation(id)) throw new Error(reserved);
      await send({ operation: Op.AbandonAirdrop, lease_id: id });
      forget(id);
    })
  );
}

async function registerAirdrop(send: Send, id: string, hash: Hash) {
  const result = await send({
    operation: Op.RecordAirdrop,
    lease_id: id,
    hash,
  });
  forget(id);
  return result;
}

function isWaitingForTransaction(error: unknown) {
  const status = getStructuredApiErrorStatus(error);
  return (
    (status === 409 &&
      getStructuredApiErrorCode(error) === "AIRDROP_TRANSACTION_NOT_VISIBLE") ||
    // Older API deployments report the same condition as a specific 400.
    (status === 400 &&
      error instanceof Error &&
      error.message ===
        "Manual transaction is not yet available; retain its hash and retry")
  );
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
    if (!row.owned) continue;
    if (row.state === State.Confirmed) {
      if (saved(row.id)) forget(row.id);
      continue;
    }
    const original = row.hash ?? saved(row.id);
    if (!original || !isHash(original)) continue;
    try {
      response = await recoverBatch(send, row, original, response);
    } catch (error) {
      if (!isWaitingForTransaction(error)) failed.add(row.id);
    }
  }
  return (response.reservations ?? []).map((row): AirdropReservationView => {
    const localHash = row.owned && !row.hash ? saved(row.id) : undefined;
    return {
      ...row,
      ...(localHash && isHash(localHash) ? { localHash } : {}),
      ...(failed.has(row.id) && !row.error ? { error: retryMessage } : {}),
    };
  });
}

export function sendReservedAirdrop({
  send,
  lockName,
  reserved,
  batch,
  write,
  current,
  onReserved,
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
  onReserved: (id: string) => void;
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
    onReserved(id);
    refresh();
    const rejectUnsent = async () => {
      try {
        await send({ operation: Op.RejectAirdrop, lease_id: id });
      } catch {
        // The send never happened. Keep the original error and let the owner
        // explicitly release the reservation if it still exists on the server.
      } finally {
        forget(id);
      }
    };
    try {
      await acquireEvidenceLock(id, reserved);
    } catch (error) {
      await rejectUnsent();
      throw error;
    }
    // A reloaded tab may offer explicit release only while the prompt has no
    // outcome. The backend still checks the owner's wallet before releasing.
    if (!current() || !rememberPendingPrompt(id)) {
      await rejectUnsent();
      throw new Error(unavailable);
    }

    let hash: Hash;
    try {
      hash = await write();
    } catch (error) {
      if (definitelyNotSent(error)) {
        await rejectUnsent();
      } else if (revokePromptRelease(id)) {
        releaseEvidenceLock(id);
      }
      throw error;
    }

    revokePromptRelease(id);
    const hashSaved = remember(id, hash);
    try {
      await registerAirdrop(send, id, hash);
    } catch (error) {
      if (hashSaved) releaseEvidenceLock(id);
      if (!hashSaved || !isWaitingForTransaction(error)) onUnrecorded(hash);
    }
  });
}
