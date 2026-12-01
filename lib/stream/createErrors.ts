import { BaseError, ContractFunctionRevertedError, recoverTypedDataAddress, type Address, type Hex } from "viem";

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
// historyUnavailable: the RPC provider has pruned the history a step needs, the same for every step.
const NOT_A_REFUSAL = new Set(["rejected", "chain", "failed", "notSent", "historyUnavailable"]);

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

/** secp256k1 order / 2: the contract refuses a signature whose s is above it. */
const HALF_ORDER = 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0n;

/**
 * Whether a signature has the form the contracts accept (`SignatureVerifier`):
 * 65 bytes, v 27 or 28, low s. viem also recovers v 0/1 and high s, which the
 * contracts refuse, so a copy rewritten that way must not count.
 */
export function isContractSignature(signature: Hex): boolean {
  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) return false;
  const s: bigint = BigInt(`0x${signature.slice(66, 130)}`);
  const v: number = Number.parseInt(signature.slice(130, 132), 16);
  return (v === 27 || v === 28) && s <= HALF_ORDER;
}

/** A signature is kept only if it recovers to the run's wallet (a contract wallet's or another account's would never verify). */
export async function assertSignedBy(
  typedData: Parameters<typeof recoverTypedDataAddress>[0],
  account: Address
): Promise<void> {
  if (typeof typedData.signature === "string" && !isContractSignature(typedData.signature)) {
    throw new CreateRunError("badSignature", "the wallet returned a signature form the contracts refuse");
  }
  const signer = await recoverTypedDataAddress(typedData);
  if (signer.toLowerCase() !== account.toLowerCase()) {
    throw new CreateRunError("wrongSigner", `signed by ${signer}, not ${account}`);
  }
}
