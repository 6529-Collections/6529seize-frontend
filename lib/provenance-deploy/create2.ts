import {
  concat,
  encodeAbiParameters,
  getContractAddress,
  isHex,
  keccak256,
  stringToBytes,
  type Address,
  type Hex,
} from "viem";

/**
 * The deterministic deployment proxy the contract's `script/Deploy.s.sol` deploys through. It takes
 * a 32-byte salt followed by the init code, and creates the contract with CREATE2, so the address
 * depends only on the proxy, the salt and the init code.
 */
export const CREATE2_DEPLOYER: Address =
  "0x4e59b44847b379578588920cA78FbF26c0B4956C";

/**
 * keccak256 of the proxy's runtime code, `CREATE2_DEPLOYER_CODEHASH` in `script/Deploy.s.sol`. The
 * wizard stops on a chain where the proxy's code hashes to anything else.
 */
export const CREATE2_DEPLOYER_CODEHASH: Hex =
  "0x2fa86add0aed31f33a762c9d88e807c475bd51d0f52bd0955754b2608f7e4989";

/** The init code: the creation code followed by the owner as one 32-byte constructor word. */
export function initCode(creationCode: Hex, owner: Address): Hex {
  return concat([
    creationCode,
    encodeAbiParameters([{ type: "address" }], [owner]),
  ]);
}

export function initCodeHash(creationCode: Hex, owner: Address): Hex {
  return keccak256(initCode(creationCode, owner));
}

/** The registry's address for a salt and init code hash, as `Deploy.s.sol`'s `predict` gives it. */
export function predictAddress(salt: Hex, codeHash: Hex): Address {
  return getContractAddress({
    opcode: "CREATE2",
    from: CREATE2_DEPLOYER,
    salt,
    bytecodeHash: codeHash,
  });
}

/** The transaction data the deployer sends to the proxy: the salt, then the init code. */
export function deploymentData(
  salt: Hex,
  creationCode: Hex,
  owner: Address
): Hex {
  return concat([salt, initCode(creationCode, owner)]);
}

/** The salt for a phrase: keccak256 of its UTF-8 bytes, the form the Museum's registry used. */
export function saltFromPhrase(phrase: string): Hex {
  return keccak256(stringToBytes(phrase));
}

export function isSalt(value: string): value is Hex {
  return isHex(value, { strict: true }) && value.length === 66;
}

/**
 * A registry name as the salt phrase uses it: accents dropped, lower case, every run of characters
 * other than a to z and 0 to 9 turned into one hyphen, no hyphen at either end, at most 64
 * characters. Empty when nothing is left.
 */
export function nameSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .slice(0, 64)
    .replaceAll(/^-+|-+$/gu, "");
}

/**
 * The default salt phrase: the registry's name, the network and the release tag, joined by dots.
 * The Museum's Sepolia registry used `6529networkmuseum.sepolia.v1.0.0-beta.3`. Naming the network
 * gives each network its own address, so a practice run on a test network never shares an address
 * with a registry on another chain.
 */
export function saltPhrase(name: string, network: string, tag: string): string {
  return `${nameSlug(name)}.${network}.${tag}`;
}
