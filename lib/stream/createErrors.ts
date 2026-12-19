import { ecdsaSignatureProblem, recoverTypedDataSigner } from "@6529-collections/stream-sdk";
import { BaseError, ContractFunctionRevertedError, type Address, type Hex, type TypedDataDefinition } from "viem";

/**
 * An error of a create run with a name the page turns into a plain sentence
 * (see TxStatus). Nothing was sent when one of these is thrown.
 */
export class CreateRunError extends Error {
  readonly errorName: string;
  constructor(errorName: string, message: string) {
    super(message);
    this.name = "CreateRunError";
    this.errorName = errorName;
  }
}

/**
 * A create run belongs to the wallet that started it: an acceptance or approval
 * signed by another account would be paid for and useless.
 */
export function assertRunWallet(runWallet: string, account: string): void {
  if (runWallet.toLowerCase() !== account.toLowerCase()) {
    throw new CreateRunError("wrongAccount", `this run belongs to ${runWallet}`);
  }
}

/** Error names that mean the send never reached a contract decision (the wallet or the transport). */
// `historyUnavailable` means the RPC provider has pruned the history a step needs. It is never a contract refusal.
// `replaced` means the wallet replaced the transaction before any block took it; `outcomeUnknown` that the
// page could no longer follow it.
const NOT_A_REFUSAL = new Set([
  "rejected",
  "chain",
  "failed",
  "pendingStart",
  "notSent",
  "historyUnavailable",
  "insufficientFunds",
  "replaced",
  "creationUnknown",
  "creationBusy",
  "retryStorage",
  "batchStale",
  "batchLimit",
  "outcomeUnknown",
]);

/** Whether the contract refused the call (a revert, simulated or mined), as opposed to a rejection or transport failure. */
export function isContractRefusal(error: unknown): boolean {
  if (error instanceof BaseError && error.walk((cause) => cause instanceof ContractFunctionRevertedError)) return true;
  if (error instanceof Error && "errorName" in error && typeof error.errorName === "string") {
    return !NOT_A_REFUSAL.has(error.errorName);
  }
  return false;
}

/**
 * Sends a call that carries a kept signature. A signature the contract refused
 * is dropped, so "Continue" signs a new one; after a wallet rejection or a
 * transport failure it is kept and reused.
 */
export async function sendWithKeptSignature<T>(send: () => Promise<T>, drop: () => void): Promise<T> {
  try {
    return await send();
  } catch (error) {
    if (isContractRefusal(error)) drop();
    throw error;
  }
}

/**
 * A signature is kept only if it recovers to the run's wallet (a contract
 * wallet's or another account's would never verify). Its form must be one the
 * contracts accept from a plain wallet (the SDK's `ecdsaSignatureProblem`: 65
 * bytes with v 27 or 28, or the 64-byte ERC-2098 form, low s in both), and the
 * SDK's `recoverTypedDataSigner` recovers either form.
 */
export async function assertSignedBy(typedData: TypedDataDefinition & { readonly signature: Hex }, account: Address): Promise<void> {
  const { signature, ...message } = typedData;
  if (ecdsaSignatureProblem(signature) !== null) {
    throw new CreateRunError("badSignature", "the wallet returned a signature form the contracts refuse");
  }
  const signer = await recoverTypedDataSigner(message as TypedDataDefinition, signature);
  if (!signer) throw new CreateRunError("badSignature", "the signature recovers to no wallet");
  if (signer.toLowerCase() !== account.toLowerCase()) {
    throw new CreateRunError("wrongSigner", `signed by ${signer}, not ${account}`);
  }
}
