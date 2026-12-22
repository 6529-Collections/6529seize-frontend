import "client-only";
import "@/i18n/namespaces/provenance-wizard";
import {
  isAddress,
  isAddressEqual,
  keccak256,
  WaitForTransactionReceiptTimeoutError,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { t, type MessageKey } from "@/i18n/messages";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import type { Eip1193Provider } from "@/lib/provenance-core/governance";
import { isUserRejection } from "@/lib/provenance-governance/wallet";
import { REGISTRY_RELEASE } from "@/lib/provenance-deploy/build";
import {
  checkDeployment,
  checkDeploymentWith,
  checkNetwork,
  checksAgree,
  inspectOwner,
  inspectTarget,
  MAX_DEPLOY_GAS,
  WrongChainError,
  type CostEstimate,
  type NetworkCheck,
  type OwnerCheck,
  type TargetState,
} from "@/lib/provenance-deploy/checks";
import {
  CREATE2_DEPLOYER,
  deploymentData,
  initCodeHash,
  isSalt,
  nameSlug,
  predictAddress,
  saltFromPhrase,
  saltPhrase,
} from "@/lib/provenance-deploy/create2";
import {
  sendDeployment,
  switchWalletChain,
  walletChainId,
  walletReads,
} from "@/lib/provenance-deploy/wallet";
import type { LoadedCode } from "./BuildStep";
import { RECEIPT_TIMEOUT_MINUTES, type SendState } from "./DeployStep";
import { ownerAcceptable, type ChosenNetwork } from "./model";
import { errorText, type Async } from "./parts";
import type { ResultValue } from "./ResultStep";

const RECEIPT_TIMEOUT_MS = RECEIPT_TIMEOUT_MINUTES * 60_000;

/** Why a check failed, in words for the visitor; a wrong chain names both chains. */
function failure(
  locale: SupportedLocale,
  error: unknown,
  key: MessageKey
): string {
  if (error instanceof WrongChainError)
    return t(locale, "provenance.wizard.network.wrongChain", {
      actual: error.actual,
      expected: error.expected,
    });
  return t(locale, key, { reason: errorText(error) });
}

/** Runs a check and turns its outcome into an `Async` value for the page. */
export async function settle<T>(
  work: () => Promise<T>,
  key: MessageKey,
  readLocale: () => SupportedLocale = () => DEFAULT_LOCALE
): Promise<Async<T>> {
  try {
    return { status: "done", value: await work() };
  } catch (error) {
    return { status: "error", message: failure(readLocale(), error, key) };
  }
}

/** The message for a typed owner address, or null when it can be checked on chain. */
export function ownerInputError(
  text: string,
  locale: SupportedLocale = DEFAULT_LOCALE
): string | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!/^0x[0-9a-fA-F]{40}$/u.test(trimmed))
    return t(locale, "provenance.wizard.owner.invalid");
  // Strict mode refuses a mixed-case address whose EIP-55 checksum is wrong.
  if (!isAddress(trimmed, { strict: true }))
    return t(locale, "provenance.wizard.owner.checksum");
  if (isAddressEqual(trimmed, zeroAddress))
    return t(locale, "provenance.wizard.owner.zero");
  return null;
}

export interface Derived {
  readonly slug: string;
  readonly phrase: string | null;
  readonly salt: Hex | null;
  readonly initHash: Hex | null;
  readonly predicted: Address | null;
  readonly codeMatches: boolean;
  readonly data: Hex | null;
}

function saltFor(ownSalt: string | null, phrase: string | null): Hex | null {
  if (ownSalt !== null) {
    const trimmed = ownSalt.trim();
    return isSalt(trimmed) ? trimmed : null;
  }
  return phrase === null ? null : saltFromPhrase(phrase);
}

/** The salt, init code hash, address and transaction data that follow from the inputs. */
export function derive(input: {
  readonly nameText: string;
  readonly ownSalt: string | null;
  readonly network: ChosenNetwork | null;
  readonly code: Async<LoadedCode>;
  readonly owner: Address | null;
}): Derived {
  const slug = nameSlug(input.nameText);
  const phrase =
    input.ownSalt === null && input.network !== null && slug !== ""
      ? saltPhrase(input.nameText, input.network.slug, REGISTRY_RELEASE.tag)
      : null;
  const salt = saltFor(input.ownSalt, phrase);
  const loaded = input.code.status === "done" ? input.code.value : null;
  const owner = input.owner;
  const ready = loaded !== null && owner !== null;
  const initHash = ready ? initCodeHash(loaded.code, owner) : null;
  const predicted =
    salt !== null && initHash !== null ? predictAddress(salt, initHash) : null;
  return {
    slug,
    phrase,
    salt,
    initHash,
    predicted,
    codeMatches:
      loaded !== null &&
      loaded.hash.toLowerCase() ===
        REGISTRY_RELEASE.creationCodeHash.toLowerCase(),
    data:
      ready && salt !== null ? deploymentData(salt, loaded.code, owner) : null,
  };
}

export interface Gates {
  readonly networkOk: boolean;
  readonly walletOk: boolean;
  readonly ownerOk: boolean;
  readonly addressOk: boolean;
  readonly alreadyDeployed: boolean;
  readonly buildOk: boolean;
  readonly deployed: boolean;
  readonly agree: boolean;
  readonly resultOk: boolean;
}

interface GateInput {
  readonly network: ChosenNetwork | null;
  readonly networkCheck: Async<NetworkCheck>;
  readonly practiced: boolean;
  readonly wallet: Address | undefined;
  readonly walletChain: Async<number>;
  readonly ownerCheck: Async<OwnerCheck>;
  readonly contractAck: boolean;
  readonly target: Async<TargetState>;
  readonly codeMatches: boolean;
  readonly secondAck: boolean;
  readonly send: SendState;
  readonly result: Async<ResultValue>;
}

function valueOf<T>(state: Async<T>): T | null {
  return state.status === "done" ? state.value : null;
}

/** Steps 1 to 3: each opens when the one before it is done. */
function earlyGates(input: GateInput) {
  const testnet = input.network?.testnet ?? false;
  const network = valueOf(input.networkCheck);
  const networkOk =
    network !== null && network.deployerReady && (testnet || input.practiced);
  const walletOnChain =
    input.wallet !== undefined &&
    valueOf(input.walletChain) === input.network?.chainId;
  const walletOk = networkOk && walletOnChain;
  const owner = valueOf(input.ownerCheck);
  const ownerOk =
    walletOk &&
    owner !== null &&
    ownerAcceptable(owner, testnet, input.contractAck);
  return { testnet, networkOk, walletOk, ownerOk };
}

export function gates(input: GateInput): Gates {
  const early = earlyGates(input);
  const targetKind = valueOf(input.target)?.kind ?? null;
  const addressOk =
    early.ownerOk && targetKind !== null && targetKind !== "taken";
  const alreadyDeployed = targetKind === "deployed";
  const buildOk =
    addressOk && input.codeMatches && (early.testnet || input.secondAck);
  const sent =
    input.send.phase === "mined" ||
    input.send.phase === "timeout" ||
    input.send.phase === "lost";
  const reading = valueOf(input.result);
  const viaWallet = reading?.wallet ?? null;
  const agree =
    reading !== null &&
    viaWallet !== null &&
    checksAgree(reading.rpc, viaWallet);
  return {
    networkOk: early.networkOk,
    walletOk: early.walletOk,
    ownerOk: early.ownerOk,
    addressOk,
    alreadyDeployed,
    buildOk,
    deployed: buildOk && (alreadyDeployed || sent),
    agree,
    resultOk: reading !== null && agree && reading.rpc.ok,
  };
}

interface DeployInput {
  readonly client: PublicClient;
  readonly provider: Eip1193Provider;
  readonly network: ChosenNetwork;
  readonly wallet: Address;
  readonly owner: Address;
  readonly salt: Hex;
  readonly predicted: Address;
  readonly code: LoadedCode;
  readonly cost: CostEstimate & { readonly from: Address };
  readonly contractAck: boolean;
  /** Off a test network: the practice run and the second person's recompute, both confirmed. */
  readonly confirmed: boolean;
}

function changed(locale: SupportedLocale, reason: MessageKey): SendState {
  return {
    phase: "failed",
    message: t(locale, "provenance.wizard.deploy.changed", {
      reason: t(locale, reason),
    }),
  };
}

/**
 * Every check runs again on the newest block just before the wallet is asked, and the transaction
 * data is rebuilt from the checked values. A change made after the steps above, such as another
 * account in the wallet or a contract at the address, stops the send. Returns the reason to stop,
 * or null when the send may go ahead.
 */
async function recheck(
  input: DeployInput,
  locale: SupportedLocale
): Promise<SendState | null> {
  const { client, network, owner, predicted, salt, code } = input;
  if (!network.testnet && !input.confirmed)
    return changed(locale, "provenance.wizard.deploy.changedConfirmations");
  if (input.cost.gasLimit > MAX_DEPLOY_GAS)
    return changed(locale, "provenance.wizard.deploy.changedGas");
  const net = await checkNetwork(client, network.chainId);
  if (!net.deployerReady)
    return {
      phase: "failed",
      message: t(locale, "provenance.wizard.network.noDeployer", {
        network: network.name,
        address: CREATE2_DEPLOYER,
      }),
    };
  if (
    keccak256(code.code).toLowerCase() !==
    REGISTRY_RELEASE.creationCodeHash.toLowerCase()
  )
    return {
      phase: "failed",
      message: t(locale, "provenance.wizard.build.mismatch", {
        tag: REGISTRY_RELEASE.tag,
      }),
    };
  const ownerNow = await inspectOwner(client, owner);
  if (!ownerAcceptable(ownerNow, network.testnet, input.contractAck))
    return changed(locale, "provenance.wizard.deploy.changedOwner");
  const targetNow = await inspectTarget(client, predicted, owner);
  if (targetNow.kind !== "empty")
    return changed(locale, "provenance.wizard.deploy.changedTarget");
  if (!isAddressEqual(input.cost.from, input.wallet))
    return changed(locale, "provenance.wizard.deploy.changedAccount");
  if (predictAddress(salt, initCodeHash(code.code, owner)) !== predicted)
    return changed(locale, "provenance.wizard.deploy.changedTarget");
  return null;
}

async function awaitReceipt(
  client: PublicClient,
  hash: Hex
): Promise<SendState> {
  try {
    const receipt = await client.waitForTransactionReceipt({
      hash,
      timeout: RECEIPT_TIMEOUT_MS,
      pollingInterval: 4_000,
    });
    if (receipt.status !== "success") return { phase: "reverted", hash };
    return {
      phase: "mined",
      hash,
      block: receipt.blockNumber,
      gasUsed: receipt.gasUsed,
    };
  } catch (error) {
    if (error instanceof WaitForTransactionReceiptTimeoutError)
      return { phase: "timeout", hash };
    return { phase: "lost", hash, reason: errorText(error) };
  }
}

/**
 * Checks everything again, asks the wallet to send the deployment and waits for the network to
 * include it. `report` receives each phase as it starts; the result is the last one.
 */
export async function deployRegistry(
  input: DeployInput,
  report: (state: SendState) => void,
  locale: SupportedLocale = DEFAULT_LOCALE
): Promise<SendState> {
  try {
    report({ phase: "checking" });
    const stop = await recheck(input, locale);
    if (stop !== null) return stop;
    await switchWalletChain(
      input.provider,
      input.network.chainId,
      input.network.preset
    );
    report({ phase: "confirming" });
    const hash = await sendDeployment(input.provider, {
      chainId: input.network.chainId,
      from: input.wallet,
      data: deploymentData(input.salt, input.code.code, input.owner),
      gasLimit: input.cost.gasLimit,
    });
    report({ phase: "sent", hash });
    return await awaitReceipt(input.client, hash);
  } catch (error) {
    return {
      phase: "failed",
      message: isUserRejection(error)
        ? t(locale, "provenance.wizard.deploy.rejected")
        : failure(locale, error, "provenance.wizard.deploy.error"),
    };
  }
}

/** The same reads through the wallet, or null when the wallet is elsewhere or cannot read them. */
async function readThroughWallet(
  provider: Eip1193Provider | null,
  chainId: number,
  registry: Address,
  owner: Address,
  blockNumber: bigint
): Promise<ResultValue["wallet"]> {
  if (provider === null) return null;
  try {
    if ((await walletChainId(provider)) !== chainId) return null;
    return await checkDeploymentWith(
      walletReads(provider, registry),
      owner,
      blockNumber
    );
  } catch {
    return null;
  }
}

/** Reads the registry at one block, through the endpoint and through the wallet. */
export async function readResult(input: {
  readonly client: PublicClient;
  readonly provider: Eip1193Provider | null;
  readonly chainId: number;
  readonly registry: Address;
  readonly owner: Address;
  readonly blockNumber: bigint | undefined;
}): Promise<ResultValue> {
  const block =
    input.blockNumber ?? (await input.client.getBlockNumber({ cacheTime: 0 }));
  const rpc = await checkDeployment(
    input.client,
    input.registry,
    input.owner,
    block
  );
  const wallet = await readThroughWallet(
    input.provider,
    input.chainId,
    input.registry,
    input.owner,
    block
  );
  return { rpc, wallet };
}

export function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" })
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
