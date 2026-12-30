import "server-only";

import {
  accessManagerAbi,
  accountsAbi,
  assetAllowlistAbi,
  claimRouterAbi,
  consolidationAdapterAbi,
  contentStoreAbi,
  economicsResolverAbi,
  eip712CurationVerifierAbi,
  englishAuctionAbi,
  governedVaultAbi,
  independentEditionAuctionAbi,
  independentStream6529Abi,
  independentStreamDeployerAbi,
  independentStreamEditions6529Abi,
  independentStreamRegistryAbi,
  packageRegistryAbi,
  revenueEscrowAbi,
  saleStarterAbi,
  sepoliaOpenGateAbi,
  splitLedgerAbi,
  statementLogAbi,
  stream6529Abi,
  streamDirectory6529Abi,
  streamEditions6529Abi,
  streamTermsAbi,
  streamWorkFacts6529Abi,
  uniformEditionAuctionAbi,
  workDeliveryAbi,
  workRulesAbi,
} from "@6529-collections/stream-sdk/abis";
import {
  decodeFunctionData,
  isAddress,
  toFunctionSelector,
  zeroAddress,
  type Abi,
  type AbiFunction,
  type AbiParameter,
  type Hex,
} from "viem";

/**
 * What an eth_call may run on a 6529 Stream contract. The relay already keeps
 * calls to the instances' own contracts and Independent tokens (the ones their
 * registry lists, and the ones their deployers made that register would list);
 * these rules check the calldata itself:
 *
 * - The selector must be a function of the target's own ABI (the SDK's
 *   generated ABIs, one per deployment record name).
 * - A view or pure function may be read. A function that writes may only be
 *   simulated if it is one the pages send (STREAM_WRITES). Inside a multicall
 *   only the calls of a create run may be simulated (BATCHED_WRITES): the
 *   pages send those as one Multicall3 transaction.
 * - Token transfers, forwards and execute are refused on every contract.
 * - Every address argument that names a contract the function calls (`token`,
 *   `asset`, `source` and the like) must be a Stream target; an asset or
 *   currency may also be zero, meaning ETH. An address argument whose name is
 *   in neither list below is treated as a contract. Several Stream reads call
 *   the address they are given (the renderer and work-rule reads call `token`,
 *   SplitLedger reads call `asset.balanceOf`), so a contract someone deploys
 *   could otherwise answer through them. Account arguments (an owner, a
 *   wallet, a recipient) are storage keys or payment targets and stay free.
 *
 * Residual: a simulated page write can still deliver to a contract the caller
 * names, with its compute capped by gas and its volume by the per-client rate
 * limit. Those writes drop the receiver's data (a failed ETH send reverts with
 * ClaimFailed or ETHTransferFailed and the address alone); the ones that
 * return it (claimDelivery, and the edition auctions' claimBid) deliver only
 * to the call's own from. A listed token's tokenURI or uri runs the artist's
 * renderer, whose return and revert data come back, within the gas cap
 * (core/StreamBase.sol:284-298, core/EditionsBase.sol:239-242). Addresses inside
 * `bytes` arguments are not checked: the deploy config, whose addresses the
 * token constructors only store (IndependentStream6529.sol:75-93,
 * IndependentStreamEditions6529.sol:47-58, core/StreamBase.sol:72-79,
 * core/EditionsBase.sol:58-63, IndependentStreamMembership.sol:37-43), and a
 * walletProof's ERC-1271 signer, which SignatureVerifier.sol:114-123 calls
 * within the gas cap and reads only as a yes or no, so none of its revert
 * data comes back. These lines are at 6529-stream 83b9ac91 (r13's source).
 * From 75eb6977 (r12's) the cited code moved lines in StreamBase.sol,
 * EditionsBase.sol and IndependentStream6529.sol and makes no new call. In
 * the whole source change between the two commits, no function began to call
 * an address it takes as an account argument: the install check reads the
 * code of a module or a minter without calling it (core/Installable.sol:17-20).
 */

/** Each deployment record name's ABI; names without an ABI (renderer, dependency registry, entropy module, governance configurator) take no calls. */
const ABI_BY_RECORD_NAME: Readonly<Record<string, Abi>> = {
  accessManager: accessManagerAbi,
  accounts: accountsAbi,
  assetAllowlist: assetAllowlistAbi,
  claimRouter: claimRouterAbi,
  consolidationAdapter: consolidationAdapterAbi,
  contentStore: contentStoreAbi,
  curationVerifier: eip712CurationVerifierAbi,
  economics: economicsResolverAbi,
  editionAuction: uniformEditionAuctionAbi,
  englishAuction: englishAuctionAbi,
  feeVault: governedVaultAbi,
  independentEditionAuction: independentEditionAuctionAbi,
  independentRegistry: independentStreamRegistryAbi,
  independent721Deployer: independentStreamDeployerAbi,
  independentEditionsDeployer: independentStreamDeployerAbi,
  museumVault: governedVaultAbi,
  openGate: sepoliaOpenGateAbi,
  packageRegistry: packageRegistryAbi,
  revenueEscrow: revenueEscrowAbi,
  saleStarter: saleStarterAbi,
  splitLedger: splitLedgerAbi,
  statementLog: statementLogAbi,
  stream: stream6529Abi,
  streamDirectory: streamDirectory6529Abi,
  streamEditions: streamEditions6529Abi,
  streamTerms: streamTermsAbi,
  workDelivery: workDeliveryAbi,
  workFacts: streamWorkFacts6529Abi,
  workRules: workRulesAbi,
};

/** The ABIs of an Independent token (a 1/1 contract or an editions contract). */
export const LISTED_TOKEN_ABIS: readonly Abi[] = [independentStream6529Abi, independentStreamEditions6529Abi];

/**
 * The writes the pages simulate before sending, by ABI, each with the file
 * that sends it. "SDK" names an action of @6529-collections/stream-sdk that a
 * page calls. Add a write only with the page that sends it.
 */
export const STREAM_WRITES: ReadonlyMap<Abi, ReadonlySet<string>> = new Map<Abi, ReadonlySet<string>>([
  // lib/stream/accountChange.ts
  [accountsAbi, new Set(["cancelChange", "executeChange", "stageChange"])],
  // lib/stream/batch.ts (CuratedRun, CuratedPackageRun, IndependentRun); SDK storeFile (RecordEditor and others)
  [contentStoreAbi, new Set(["registerManifest", "writeChunk"])],
  [
    englishAuctionAbi,
    new Set([
      // components/stream-sepolia/OneOfOnePanel.tsx; SDK placeBid, claimDelivery, settleOrRefund,
      // sendRescuedToMuseum, withdrawBid
      "bid",
      "claimDelivery",
      "restart",
      "sendRescuedToMuseum",
      "settle",
      "settleOrRefund",
      "withdrawBid",
      // components/stream-sepolia/RefundBanner.tsx
      "claim",
      // lib/stream/independentBatch.ts, startShelf.ts
      "start",
    ]),
  ],
  // EditionPanel.tsx, EditionRaiseAction.tsx, EditionBidComposer.tsx, MyActivity.tsx (claimBid),
  // RefundBanner.tsx (claim), curatedBatch.ts, independentBatch.ts, curatedCreate.ts and startShelf.ts (open)
  [uniformEditionAuctionAbi, new Set(["abandon", "bid", "claim", "claimBid", "open", "raise", "settle"])],
  [independentEditionAuctionAbi, new Set(["abandon", "bid", "claim", "claimBid", "open", "raise", "settle"])],
  // lib/stream/create.ts
  [independentStreamDeployerAbi, new Set(["deploy"])],
  [independentStreamRegistryAbi, new Set(["approveItem", "register"])],
  // lib/stream/curatedCreate.ts (createCollection, acceptPackage); curatedBatch.ts (registerPackage,
  // acceptPackage); MyActivity.tsx (revokeMove)
  [sepoliaOpenGateAbi, new Set(["createCollection"])],
  [packageRegistryAbi, new Set(["acceptPackage", "registerPackage", "revokeMove"])],
  // lib/stream/curatedBatch.ts, curatedCreate.ts, curatedShelf.ts, startShelf.ts
  [saleStarterAbi, new Set(["start"])],
  // MyActivity.tsx, WorkMoney.tsx (release); lib/stream/release.ts (releaseWithAuthorization, revokeNonce)
  [splitLedgerAbi, new Set(["release", "releaseWithAuthorization", "revokeNonce"])],
  // curatedBatch.ts, independentBatch.ts, curatedCreate.ts, startShelf.ts, PublishRecord.tsx
  [streamWorkFacts6529Abi, new Set(["markOnChainComplete", "open"])],
  // lib/stream/record.ts (RecordEditor)
  [workRulesAbi, new Set(["finalize", "setRecord"])],
  // lib/stream/artLink.ts (the create runs' last step, LinkArt.tsx): a work's art on IPFS, linked by its artist
  [workDeliveryAbi, new Set(["addLocator"])],
]);

/**
 * The page writes that may also be simulated inside a Multicall3 aggregate3
 * call: the calls of a create run, which lib/stream/batch.ts sends as one
 * transaction (curatedBatch.ts and independentBatch.ts build them). Each is in
 * STREAM_WRITES too, and takes the same address checks as at the top level.
 * None depends on its sender, and none hands a token or ETH to an address the
 * caller names: a start mints into the auction itself. A write that delivers
 * to the caller (DELIVERS_TO_CALLER) is never here, since inside a multicall
 * the caller is Multicall3. The whole multicall still runs within one call's
 * gas cap. Add a write only with the batch that sends it.
 */
export const BATCHED_WRITES: ReadonlyMap<Abi, ReadonlySet<string>> = new Map<Abi, ReadonlySet<string>>([
  [contentStoreAbi, new Set(["registerManifest", "writeChunk"])],
  [englishAuctionAbi, new Set(["start"])],
  [uniformEditionAuctionAbi, new Set(["open"])],
  [independentEditionAuctionAbi, new Set(["open"])],
  [packageRegistryAbi, new Set(["acceptPackage", "registerPackage"])],
  [saleStarterAbi, new Set(["start"])],
  [streamWorkFacts6529Abi, new Set(["markOnChainComplete", "open"])],
]);

/**
 * Refused on every contract, at the top level and inside a multicall, whatever
 * the lists above say: token transfers run the receiver's code, and forwards
 * and execute call an address the caller names.
 */
const REFUSED_FUNCTIONS: ReadonlySet<string> = new Set([
  "safeTransferFrom",
  "safeBatchTransferFrom",
  "transferFrom",
  "execute",
]);

function isRefusedEverywhere(name: string): boolean {
  return REFUSED_FUNCTIONS.has(name) || name.startsWith("forward");
}

/**
 * Page writes that hand a token to an address and pass its receiver's revert
 * data back, by the argument that names that address. The address must be the
 * call's own `from`, so a caller cannot simulate delivery to a contract of its
 * choosing and read the answer. The pages always claim to the connected wallet.
 * Sources, 6529-stream at 83b9ac91 (the r13 source commit):
 * - EnglishAuction.claimDelivery calls the token's safeTransferFrom to `to`
 *   (src/sales/EnglishAuction.sol:427-447; 424-438 at 75eb6977, r12's). From
 *   r13 it then reads the token's ownerOf and reverts with
 *   InvalidRecipient(to) if the work came back. That read goes to the token,
 *   not to `to`.
 * - The edition auctions' claimBid mints the won copies to `to`
 *   (src/sales/UniformEditionAuction.sol:507-521 and 1010, 500-514 and 1003
 *   at 75eb6977; shared by IndependentEditionAuction) through ERC-1155 _mint
 *   (core/EditionsBase.sol:106),
 *   whose receiver check rethrows the receiver's revert data (OpenZeppelin
 *   v5.7.0 ERC1155Utils.checkOnERC1155Received, lines 39-45).
 */
const DELIVERS_TO_CALLER: ReadonlyMap<Abi, ReadonlyMap<string, string>> = new Map([
  [englishAuctionAbi as Abi, new Map([["claimDelivery", "to"]])],
  [uniformEditionAuctionAbi as Abi, new Map([["claimBid", "to"]])],
  [independentEditionAuctionAbi as Abi, new Map([["claimBid", "to"]])],
]);

/**
 * Arguments of particular functions that are storage keys, whatever their
 * name: the function reads its own storage under the address and never calls
 * it. IndependentStreamRegistry.listingOf(token) reads `_listings[token]`, or
 * the previous registry's listing (Registry.sol:530-535 at 83b9ac91), so a work page can
 * learn that an address is not a listed Stream work.
 */
const KEY_ARGUMENTS: ReadonlyMap<Abi, ReadonlyMap<string, ReadonlySet<string>>> = new Map([
  [independentStreamRegistryAbi as Abi, new Map([["listingOf", new Set(["token"])]])],
]);

/** Contract arguments that may be the zero address: an asset or currency of zero is ETH. */
const ZERO_MEANS_ETH: ReadonlySet<string> = new Set(["asset", "currency"]);

/**
 * Address arguments that name an account: a storage key, a signer, or where
 * ETH or a token is paid. Every other address argument names a contract the
 * function may call, and must be a Stream target or zero. `deployer` is not
 * here: IndependentStreamRegistry.register calls `j.deployer.deployed(token)`
 * (6529-stream src/independent/IndependentStreamRegistry.sol:302 at 83b9ac91,
 * the same line at 75eb6977).
 * `minter` is a storage key (Registry.sol:551-556 saleContractOf,
 * core/Modules.sol:109-111 minterOf) and `partner` is only hashed
 * (Registry.sol:334-342 listingSubject).
 */
export const ACCOUNT_PARAMETERS: ReadonlySet<string> = new Set([
  "account",
  "accounts",
  "buyer",
  "caller",
  "callerConfirmation",
  "feeRecipient",
  "from",
  "minter",
  "operator",
  "owner",
  "partner",
  "payout",
  "receiver",
  "recipient",
  "replacement",
  "root",
  "royaltyReceiver",
  "seller",
  "settler",
  "signer",
  "subject",
  "to",
  "wallet",
]);

const selectorMaps = new Map<Abi, ReadonlyMap<string, AbiFunction>>();

function functionsOf(abi: Abi): ReadonlyMap<string, AbiFunction> {
  let map = selectorMaps.get(abi);
  if (!map) {
    const next = new Map<string, AbiFunction>();
    for (const item of abi) {
      if (item.type === "function") next.set(toFunctionSelector(item).toLowerCase(), item);
    }
    map = next;
    selectorMaps.set(abi, map);
  }
  return map;
}

/** The ABIs that may run at an address, from the instances' record names. */
export function abisForRecordName(name: string): Abi | undefined {
  return ABI_BY_RECORD_NAME[name];
}

interface DecodedCall {
  readonly abi: Abi;
  readonly item: AbiFunction;
  readonly args: readonly unknown[];
}

function decodeAgainst(abis: readonly Abi[], data: string): DecodedCall | null {
  if (data.length < 10) return null;
  const selector = data.slice(0, 10).toLowerCase();
  for (const abi of abis) {
    const item = functionsOf(abi).get(selector);
    if (!item) continue;
    try {
      const decoded = decodeFunctionData({ abi: [item], data: data as Hex });
      // A function without inputs decodes with no args at run time.
      const args = (decoded.args as readonly unknown[] | undefined) ?? [];
      return { abi, item, args };
    } catch {
      return null;
    }
  }
  return null;
}

/** Every address a decoded argument holds, with the name of the parameter it sits in. */
function addressesIn(parameter: AbiParameter, value: unknown, out: { name: string; address: unknown }[]): void {
  const array = /^(.*)\[\d*\]$/.exec(parameter.type);
  if (array) {
    const element = { ...parameter, type: array[1] ?? "" } as AbiParameter;
    if (Array.isArray(value)) for (const item of value) addressesIn(element, item, out);
    else out.push({ name: "", address: value });
    return;
  }
  if (parameter.type === "address") {
    out.push({ name: parameter.name ?? "", address: value });
    return;
  }
  if (parameter.type === "tuple" && "components" in parameter) {
    const components = parameter.components;
    components.forEach((component, index) => {
      addressesIn(component, tupleField(value, index, component.name ?? ""), out);
    });
  }
}

/** A tuple's field, by position when viem decoded it as an array, else by name. */
function tupleField(value: unknown, index: number, name: string): unknown {
  if (Array.isArray(value)) return (value as readonly unknown[])[index];
  if (typeof value === "object" && value !== null) return (value as Record<string, unknown>)[name];
  return undefined;
}

type IsStreamTarget = (address: unknown) => Promise<boolean>;

/**
 * Why this calldata may not run on a target with these ABIs, or null when it
 * may. `inMulticall` allows reads and a create run's calls only; `from` is the
 * call's own sender.
 */
export async function refuseCalldata(
  abis: readonly Abi[],
  data: string | undefined,
  inMulticall: boolean,
  isStreamTarget: IsStreamTarget,
  from?: string
): Promise<string | null> {
  if (abis.length === 0) return "That 6529 Stream contract takes no calls through the relay.";
  if (typeof data !== "string") return "A call must name a function.";
  const decoded = decodeAgainst(abis, data);
  if (!decoded) return "The call is not a function of its 6529 Stream contract.";
  if (isRefusedEverywhere(decoded.item.name)) return `The relay does not run ${decoded.item.name}.`;
  return refuseWrite(decoded, inMulticall, from) ?? (await refuseAddresses(decoded, isStreamTarget));
}

/** Why a write may not be simulated, or null when it may (or the call only reads). */
function refuseWrite({ abi, item, args }: DecodedCall, inMulticall: boolean, from: string | undefined): string | null {
  const reads = item.stateMutability === "view" || item.stateMutability === "pure";
  if (reads) return null;
  if (!STREAM_WRITES.get(abi)?.has(item.name)) return `The relay does not simulate ${item.name}.`;
  if (inMulticall) {
    return BATCHED_WRITES.get(abi)?.has(item.name) ? null : `The relay does not simulate ${item.name} inside a multicall.`;
  }
  const receiver = DELIVERS_TO_CALLER.get(abi)?.get(item.name);
  if (receiver === undefined) return null;
  const to = args[item.inputs.findIndex((input) => input.name === receiver)];
  if (typeof from !== "string" || typeof to !== "string" || to.toLowerCase() !== from.toLowerCase()) {
    return `The relay simulates ${item.name} only to the call's own from.`;
  }
  return null;
}

/** Why an address argument may not go through, or null when every one may. */
async function refuseAddresses({ abi, item, args }: DecodedCall, isStreamTarget: IsStreamTarget): Promise<string | null> {
  const found: { name: string; address: unknown }[] = [];
  item.inputs.forEach((input, index) => addressesIn(input, args[index], found));
  const keys = KEY_ARGUMENTS.get(abi)?.get(item.name);
  for (const { name, address } of found) {
    if (ACCOUNT_PARAMETERS.has(name) || keys?.has(name)) continue;
    if (typeof address !== "string" || !isAddress(address, { strict: false })) {
      return `The call's ${name || "address"} argument is not an address.`;
    }
    if (address.toLowerCase() === zeroAddress && ZERO_MEANS_ETH.has(name)) continue;
    if (!(await isStreamTarget(address))) {
      return `The call's ${name || "address"} argument must be a 6529 Stream contract.`;
    }
  }
  return null;
}
