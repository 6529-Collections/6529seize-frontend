import {
  AbiDecodingDataSizeTooSmallError,
  AbiDecodingZeroDataError,
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  isAddressEqual,
  keccak256,
  parseAbi,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { REGISTRY_RELEASE } from "./build";
import { CREATE2_DEPLOYER, CREATE2_DEPLOYER_CODEHASH } from "./create2";

const SAFE_ABI = parseAbi([
  "function getOwners() view returns (address[])",
  "function getThreshold() view returns (uint256)",
  "function VERSION() view returns (string)",
]);

export const REGISTRY_READ_ABI = parseAbi([
  "function owner() view returns (address)",
  "function pendingOwner() view returns (address)",
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
]);

const ERC165_ID: Hex = "0x01ffc9a7";

/**
 * The code an EIP-7702 delegation leaves on an account: 0xef0100 and the delegate's address. One
 * key still signs for such an account, whatever code it delegates to.
 */
const EIP7702_DESIGNATOR = "0xef0100";

/**
 * The largest gas limit the wizard sends. The release's deployment used 37,015,619 gas on Sepolia
 * under the Glamsterdam rules and 5,226,726 on Anvil under Osaka (the contract's docs/gas.md); an
 * estimate far above both means the endpoint is wrong, and the wizard stops.
 */
export const MAX_DEPLOY_GAS = 60_000_000n;
const INVALID_ID: Hex = "0xffffffff";

/** Thrown when an endpoint or a wallet serves another chain than the one chosen. */
export class WrongChainError extends Error {
  constructor(
    readonly expected: number,
    readonly actual: number
  ) {
    super(`Chain ${actual} answered where chain ${expected} was expected`);
    this.name = "WrongChainError";
  }
}

/**
 * True when a read failed because the contract has no such function or reverted, the answer a
 * plain wallet or a contract that is not a Safe gives. A transport failure is not one of these, so
 * the caller rethrows it instead of reading it as "not a Safe".
 */
export function isMissingFunction(error: unknown): boolean {
  if (!(error instanceof BaseError)) return false;
  return (
    error.walk(
      (e) =>
        e instanceof ContractFunctionRevertedError ||
        e instanceof ContractFunctionZeroDataError ||
        e instanceof AbiDecodingZeroDataError ||
        e instanceof AbiDecodingDataSizeTooSmallError
    ) !== null
  );
}

async function codeHashAt(
  client: PublicClient,
  address: Address,
  blockNumber?: bigint
): Promise<Hex | null> {
  const code = await client.getCode({
    address,
    ...(blockNumber === undefined ? {} : { blockNumber }),
  });
  return code === undefined || code === "0x" ? null : keccak256(code);
}

export interface NetworkCheck {
  readonly chainId: number;
  readonly blockNumber: bigint;
  readonly deployerCodeHash: Hex | null;
  /** The CREATE2 deployer has its canonical code on this chain. */
  readonly deployerReady: boolean;
}

/** Checks the endpoint's chain and the CREATE2 deployer's code. Throws WrongChainError. */
export async function checkNetwork(
  client: PublicClient,
  expectedChainId: number
): Promise<NetworkCheck> {
  const chainId = await client.getChainId();
  if (chainId !== expectedChainId)
    throw new WrongChainError(expectedChainId, chainId);
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
  const deployerCodeHash = await codeHashAt(
    client,
    CREATE2_DEPLOYER,
    blockNumber
  );
  return {
    chainId,
    blockNumber,
    deployerCodeHash,
    deployerReady:
      deployerCodeHash?.toLowerCase() ===
      CREATE2_DEPLOYER_CODEHASH.toLowerCase(),
  };
}

export type OwnerCheck =
  | { readonly kind: "wallet"; readonly address: Address }
  | {
      readonly kind: "safe";
      readonly address: Address;
      readonly owners: readonly Address[];
      readonly threshold: number;
      readonly version: string | null;
    }
  | { readonly kind: "contract"; readonly address: Address };

/**
 * What the chosen owner is on this chain: a plain wallet (no code, or an EIP-7702 delegation), a
 * Safe (its `getOwners` and `getThreshold` answer), or some other contract.
 */
export async function inspectOwner(
  client: PublicClient,
  owner: Address
): Promise<OwnerCheck> {
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
  const code = await client.getCode({ address: owner, blockNumber });
  if (
    code === undefined ||
    code === "0x" ||
    code.toLowerCase().startsWith(EIP7702_DESIGNATOR)
  )
    return { kind: "wallet", address: owner };
  try {
    const [owners, threshold] = await Promise.all([
      client.readContract({
        address: owner,
        abi: SAFE_ABI,
        functionName: "getOwners",
        blockNumber,
      }),
      client.readContract({
        address: owner,
        abi: SAFE_ABI,
        functionName: "getThreshold",
        blockNumber,
      }),
    ]);
    if (owners.length === 0 || threshold === 0n)
      return { kind: "contract", address: owner };
    const version = await client
      .readContract({
        address: owner,
        abi: SAFE_ABI,
        functionName: "VERSION",
        blockNumber,
      })
      .catch((error: unknown) => {
        if (isMissingFunction(error)) return null;
        throw error;
      });
    return {
      kind: "safe",
      address: owner,
      owners,
      threshold: Number(threshold),
      version,
    };
  } catch (error) {
    if (isMissingFunction(error)) return { kind: "contract", address: owner };
    throw error;
  }
}

export type TargetState =
  | { readonly kind: "empty" }
  /** A registry of this release, owned by the chosen owner: nothing to send. */
  | { readonly kind: "deployed" }
  /** Other code, or this release with another owner: this address cannot be used. */
  | {
      readonly kind: "taken";
      readonly codeHash: Hex;
      readonly owner: Address | null;
    };

/** What is at the predicted address now. */
export async function inspectTarget(
  client: PublicClient,
  address: Address,
  owner: Address
): Promise<TargetState> {
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
  const codeHash = await codeHashAt(client, address, blockNumber);
  if (codeHash === null) return { kind: "empty" };
  if (
    codeHash.toLowerCase() !== REGISTRY_RELEASE.runtimeCodeHash.toLowerCase()
  ) {
    return { kind: "taken", codeHash, owner: null };
  }
  const current = await client.readContract({
    address,
    abi: REGISTRY_READ_ABI,
    functionName: "owner",
    blockNumber,
  });
  return isAddressEqual(current, owner)
    ? { kind: "deployed" }
    : { kind: "taken", codeHash, owner: current };
}

/** The reads a deployment check makes: the code, and three view functions, at one block. */
export interface RegistryReads {
  code(blockNumber: bigint): Promise<Hex | undefined>;
  call(
    functionName: "owner" | "pendingOwner" | "supportsInterface",
    args: readonly Hex[],
    blockNumber: bigint
  ): Promise<unknown>;
}

/** The reads through an RPC endpoint's client. */
function clientReads(client: PublicClient, address: Address): RegistryReads {
  return {
    code: async (blockNumber) => client.getCode({ address, blockNumber }),
    call: async (functionName, args, blockNumber) =>
      client.readContract({
        address,
        abi: REGISTRY_READ_ABI,
        functionName,
        blockNumber,
        ...(args.length === 0 ? {} : { args }),
      } as never),
  };
}

export interface DeploymentCheck {
  readonly blockNumber: bigint;
  readonly codeHash: Hex | null;
  readonly codeMatches: boolean;
  readonly owner: Address | null;
  readonly ownerMatches: boolean;
  readonly pendingOwner: Address | null;
  readonly noPendingOwner: boolean;
  /** ERC-165 true for its own ID and the registry's, false for 0xffffffff. */
  readonly interfacesMatch: boolean;
  readonly ok: boolean;
}

/**
 * Reads a deployed registry at one block, as step 6 of the contract's deploying guide does: its
 * code hash is the release's, `owner()` is the chosen owner, no ownership transfer is pending, and
 * ERC-165 answers as the release's interface says.
 */
export async function checkDeployment(
  client: PublicClient,
  address: Address,
  owner: Address,
  blockNumber: bigint
): Promise<DeploymentCheck> {
  return checkDeploymentWith(clientReads(client, address), owner, blockNumber);
}

/** The same check through any reader, such as a wallet's provider. */
export async function checkDeploymentWith(
  reads: RegistryReads,
  owner: Address,
  blockNumber: bigint
): Promise<DeploymentCheck> {
  const code = await reads.code(blockNumber);
  const codeHash = code === undefined || code === "0x" ? null : keccak256(code);
  const codeMatches =
    codeHash?.toLowerCase() === REGISTRY_RELEASE.runtimeCodeHash.toLowerCase();
  if (!codeMatches) {
    return {
      blockNumber,
      codeHash,
      codeMatches,
      owner: null,
      ownerMatches: false,
      pendingOwner: null,
      noPendingOwner: false,
      interfacesMatch: false,
      ok: false,
    };
  }
  const [current, pending, erc165, registry, invalid] = await Promise.all([
    reads.call("owner", [], blockNumber) as Promise<Address>,
    reads.call("pendingOwner", [], blockNumber) as Promise<Address>,
    reads.call(
      "supportsInterface",
      [ERC165_ID],
      blockNumber
    ) as Promise<boolean>,
    reads.call(
      "supportsInterface",
      [REGISTRY_RELEASE.interfaceId],
      blockNumber
    ) as Promise<boolean>,
    reads.call(
      "supportsInterface",
      [INVALID_ID],
      blockNumber
    ) as Promise<boolean>,
  ]);
  const ownerMatches = isAddressEqual(current, owner);
  const noPendingOwner = isAddressEqual(pending, zeroAddress);
  const interfacesMatch = erc165 && registry && !invalid;
  return {
    blockNumber,
    codeHash,
    codeMatches,
    owner: current,
    ownerMatches,
    pendingOwner: pending,
    noPendingOwner,
    interfacesMatch,
    // The code matched above, so the registry passes when the reads do.
    ok: ownerMatches && noPendingOwner && interfacesMatch,
  };
}

/** True when two reads of the same registry at the same block agree on every field. */
export function checksAgree(a: DeploymentCheck, b: DeploymentCheck): boolean {
  const same = (x: string | null, y: string | null) =>
    (x ?? "").toLowerCase() === (y ?? "").toLowerCase();
  return (
    a.blockNumber === b.blockNumber &&
    same(a.codeHash, b.codeHash) &&
    same(a.owner, b.owner) &&
    same(a.pendingOwner, b.pendingOwner) &&
    a.interfacesMatch === b.interfacesMatch &&
    a.ok === b.ok
  );
}

export interface CostEstimate {
  readonly gas: bigint;
  /** The estimate plus 10%, the margin the contract's guide uses with `--gas-estimate-multiplier 110`. */
  readonly gasLimit: bigint;
  readonly maxFeePerGas: bigint;
  /** gasLimit × maxFeePerGas: what the wallet must hold for the network to accept the transaction. */
  readonly maxCost: bigint;
  readonly balance: bigint;
  readonly enough: boolean;
}

/** The EIP-1559 maximum fee per gas, or the legacy gas price on a chain without EIP-1559. */
async function maxFeePerGas(client: PublicClient): Promise<bigint> {
  try {
    return (await client.estimateFeesPerGas()).maxFeePerGas;
  } catch {
    return client.getGasPrice();
  }
}

export async function estimateDeployment(
  client: PublicClient,
  from: Address,
  data: Hex
): Promise<CostEstimate> {
  const [gas, fees, balance] = await Promise.all([
    client.estimateGas({ account: from, to: CREATE2_DEPLOYER, data }),
    maxFeePerGas(client),
    client.getBalance({ address: from }),
  ]);
  const gasLimit = (gas * 110n + 99n) / 100n;
  const maxCost = gasLimit * fees;
  return {
    gas,
    gasLimit,
    maxFeePerGas: fees,
    maxCost,
    balance,
    enough: balance >= maxCost,
  };
}
